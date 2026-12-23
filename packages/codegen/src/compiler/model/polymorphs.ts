import type { NodeMap } from '../types.ts';
import { AssembledList, isAuthoredCompound, storageNodeOf, type AssembledNode, type AssembledAlias, type AssembledNonterminal } from './node-map.ts';
import { classifyFactoryShape, classifyFromEmission } from './shared.ts';
import { coOptionalBranchOfNode, exclusiveArmsOfNode, constructorTargetKind, formArgumentsOf, listSpreadTarget } from './factories.ts';
import type { KindEnumEntry } from './kind-discriminant.ts';
import { emittedElementsSeats, flattenSeatsOf, tokenFormOf, tupleSeatOf, type FlattenSeat, type FlattenedSeat, type SubFactory } from './sub-factories.ts';
import { declaredFormsOf, defaultSoleSlotOf, type BuilderForm } from './refine-forms.ts';
import { armRoutesOf, type AliasWire, type FlattenedVariantParent } from './ir-surface.ts';

export type CoerceEmitted = (node: AssembledNode) => boolean;

export interface PolymorphWireSet {
	readonly parentKey: string;
	readonly node: AssembledNode;
	readonly subs: readonly SubFactory[];
	readonly aliases: readonly AliasWire[];
	readonly flattens?: readonly FlattenedSeat[];
	readonly elements?: readonly FlattenSeat[];
	readonly tuples?: readonly FlattenSeat[];
	readonly forwarded?: ForwardedSeats;
	readonly branched?: true;
	readonly forms?: readonly BuilderForm[];
	readonly defaultSlot?: AssembledNonterminal;
}

export interface ForwardedSeats {
	readonly list: AssembledList | AssembledAlias<AssembledList>;
	readonly elements: readonly FlattenSeat[];
}

export interface PolymorphWires {
	readonly order: readonly string[];
	readonly byKind: ReadonlyMap<string, PolymorphWireSet>;
	readonly kindEntries: readonly KindEnumEntry[];
	readonly isEmitted: (kind: string) => boolean;
	readonly coerceEmitted: CoerceEmitted;
	readonly keyByKind: ReadonlyMap<string, string>;
	readonly bundledKinds: ReadonlySet<string>;
	readonly nodeMap: NodeMap;
	readonly flattened: ReadonlyMap<string, FlattenedVariantParent>;
}

export function collectPolymorphWires(nodeMap: NodeMap, options: { silent?: boolean } = {}): PolymorphWires {
	const routes = armRoutesOf(nodeMap);
	const { kindEntries, isEmitted, keyByKind, bundledKinds, flattened } = routes;
	const coerceEmitted: CoerceEmitted = (node) =>
		node.fromFunctionName !== undefined && classifyFromEmission(node.kind, node, { nodeMap, kindEntries }) === 'emit';
	const note = options.silent ? () => {} : (message: string) => console.log(message);
	const warn = options.silent ? () => {} : (message: string) => console.warn(message);

	const order: string[] = [];
	const byKind = new Map<string, PolymorphWireSet>();
	const seen = new Set<string>();
	const visiting = new Set<string>();

	function forwardedSeatsOf(node: AssembledNode): ForwardedSeats | undefined {
		const nodeStorage = storageNodeOf(node);
		if (!isAuthoredCompound(nodeStorage)) return undefined;
		const target = listSpreadTarget(node as Parameters<typeof listSpreadTarget>[0], nodeMap, kindEntries);
		if (target === null) return undefined;
		const list = nodeMap.nodes.get(constructorTargetKind(target, nodeMap));
		if (list === undefined || !(storageNodeOf(list) instanceof AssembledList)) return undefined;
		const seats = emittedElementsSeats(list, nodeMap, kindEntries);
		return seats.length === 0 ? undefined : { list: list as ForwardedSeats['list'], elements: seats };
	}

	function visit(node: AssembledNode): void {
		if (seen.has(node.kind) || visiting.has(node.kind)) return;
		const route = routes.byKind.get(node.kind);
		if (route === undefined) {
			seen.add(node.kind);
			return;
		}
		const parentKey = route.parentKey;
		visiting.add(node.kind);
		for (const sub of route.candidates) {
			if (sub.arm.via === 'node') visit(sub.arm.child);
		}
		visiting.delete(node.kind);
		for (const d of route.diagnostics) {
			if (d.reason === 'shared-key') note(`[codegen] ${node.kind}: sub-factory ${d.name} seated, not merged (${d.reason}: ${(d.keys ?? []).join(', ')}): ${d.claimants.join(', ')}`);
			else warn(`[codegen] ${node.kind}: sub-factory ${d.name} skipped (${d.reason}): ${d.claimants.join(', ')}`);
		}
		for (const sub of route.mismatched) {
			if (sub.arm.via !== 'node') continue;
			warn(`[codegen] ${node.kind}: sub-factory ${sub.name} skipped (context-mismatch): ${sub.arm.child.kind}.${sub.arm.path.join('.')}`);
		}
		const subs = route.subs;
		const aliases = route.aliases;
		const flattens = flattenSeatsOf(node, nodeMap).filter((seat) => isEmitted(seat.group.kind));
		const elements = emittedElementsSeats(node, nodeMap, kindEntries);
		const forwarded = forwardedSeatsOf(node);
		const branched = coOptionalBranchOfNode(node) !== undefined || exclusiveArmsOfNode(node) !== undefined;
		const claimed = new Set(subs.map((sub) => sub.slot));
		const tuples = classifyFactoryShape(node, nodeMap) === 'forwarded' ? [] : tupleSeatOf(node, nodeMap).filter((e) => isEmitted(e.group.kind) && !claimed.has(e.slot));
		const forms = declaredFormsOf(node, nodeMap);
		const defaultSlot = defaultSoleSlotOf(node, nodeMap);
		visiting.add(node.kind);
		for (const form of [...forms, ...subs.flatMap((sub) => tokenFormOf(node, sub, nodeMap) ?? [])]) {
			const given = formArgumentsOf(node, form.residual, nodeMap, kindEntries);
			if (given.shape === 'forwarded') visit(given.target);
		}
		for (const s of [...flattens, ...elements, ...tuples, ...(forwarded?.elements ?? [])]) visit(s.group);
		if (forwarded !== undefined) visit(forwarded.list);
		for (const alias of aliases) visit(alias.child);
		visiting.delete(node.kind);
		if (subs.length > 0 || aliases.length > 0 || flattens.length > 0 || elements.length > 0 || tuples.length > 0 || forwarded !== undefined || branched || forms.length > 0) {
			order.push(node.kind);
			byKind.set(node.kind, {
				parentKey,
				node,
				subs,
				aliases,
				...(flattens.length > 0 ? { flattens } : {}),
				...(elements.length > 0 ? { elements } : {}),
				...(tuples.length > 0 ? { tuples } : {}),
				...(forwarded === undefined ? {} : { forwarded }),
				...(branched ? { branched: true as const } : {}),
				...(forms.length > 0 ? { forms } : {}),
				...(defaultSlot === undefined ? {} : { defaultSlot })
			});
		}
		seen.add(node.kind);
	}

	for (const node of nodeMap.nodes.values()) visit(node);
	return { order, byKind, kindEntries, isEmitted, coerceEmitted, keyByKind, bundledKinds, nodeMap, flattened };
}

export function emittedArmPath(kind: string, path: readonly string[], wires: PolymorphWires): string[] {
	const set = wires.byKind.get(kind);
	const head = path[0];
	if (set === undefined || head === undefined) return [...path];
	const sub = set.subs.find((candidate) => candidate.name === head);
	if (sub === undefined) return [...path];
	const under = nestingArmOf(sub, set.subs, wires);
	const spelled = under === undefined ? [sub.name] : [under.host, ...under.keys];
	const rest = path.slice(1);
	if (rest.length === 0) return spelled;
	const next = sub.arm.via === 'node' ? sub.arm.child.kind : undefined;
	return next === undefined ? [...spelled, ...rest] : [...spelled, ...emittedArmPath(next, rest, wires)];
}

export function nestingArmOf(sub: SubFactory, subs: readonly SubFactory[], wires: PolymorphWires): { host: string; keys: readonly string[] } | undefined {
	if (sub.arm.via !== 'node' || sub.arm.path.length === 0) return undefined;
	const child = sub.arm.child;
	const host = subs.find((d) => d.arm.via === 'node' && d.arm.path.length === 0 && d.arm.child === child);
	if (host === undefined) return undefined;
	const key = sub.arm.path[sub.arm.path.length - 1]!;
	const inner = wires.byKind.get(child.kind)?.subs.find((candidate) => candidate.name === key);
	if (inner !== undefined && inner.arm.via === 'node' && inner.arm.path.length > 0) {
		return { host: host.name, keys: emittedArmPath(child.kind, sub.arm.path, wires) };
	}
	const collides = subs.some(
		(other) =>
			other !== sub &&
			other.arm.via === 'node' &&
			other.arm.path.length > 0 &&
			other.arm.child === child &&
			other.arm.path[other.arm.path.length - 1] === key
	);
	return { host: host.name, keys: [collides ? sub.name : key] };
}
