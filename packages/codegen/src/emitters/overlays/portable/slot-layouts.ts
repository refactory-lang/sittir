import type { PortableBuildTable, PortableSlotStep, PortableSlotLayouts } from '@semmetree/model/portable-table';
import { AbstractAssembledCompound, AssembledList, isMultiple, separatorCandidateTexts, storageNodeOf, valueParseKindsOf, type AssembledNode } from '../../../compiler/model/node-map.ts';
import type { SitePreference } from '../../../compiler/model/site-preferences.ts';
import { expandToConcreteParseKinds } from '../../shared.ts';
import type { NodeMap } from '../../../compiler/types.ts';
import { NEWLINE_ARMS } from '../../../dsl/whitespace.ts';

const PLACED_ABOVE: Readonly<Record<string, Pick<PortableSlotLayouts, 'frontOnly' | 'bracketsJoinLines'>>> = {
	python: { frontOnly: false, bracketsJoinLines: true },
	typescript: { frontOnly: false, bracketsJoinLines: false },
	go: { frontOnly: true, bracketsJoinLines: false }
};

const STANDING_ROOTS: ReadonlySet<string> = new Set(['statement', 'declaration']);
const LINE_ARMS: ReadonlySet<string> = new Set(['newline', 'blankline', 'double_blankline']);
const INDENTATION: ReadonlySet<string> = new Set(['_indent', '_dedent']);
const LINE_SYMBOLS: ReadonlySet<string> = new Set([...INDENTATION, '_newline']);

type Enclosed = 'bracket' | 'ownBrackets';
type Layout = 'lines' | Enclosed | 'other';
type Found = Layout | 'bare';

interface Delimiters {
	readonly opens: RegExp;
	readonly closes: RegExp;
}

const BRACKETS: Delimiters = { opens: /[([{<]$/, closes: /^[)\]}>]/ };
const QUOTES: Delimiters = { opens: /["'`]$/, closes: /^$/ };

function enclosed(layout: unknown, slot: string, delimiters: Delimiters, open: boolean): boolean | undefined {
	if (Array.isArray(layout)) {
		let within = open;
		for (const part of layout) {
			const text = (part as { readonly STRING?: string } | null)?.STRING;
			if (text !== undefined && delimiters.opens.test(text)) within = true;
			else if (text !== undefined && delimiters.closes.test(text)) within = open;
			const found = enclosed(part, slot, delimiters, within);
			if (found !== undefined) return found;
		}
		return undefined;
	}
	if (typeof layout !== 'object' || layout === null) return undefined;
	if ((layout as { readonly slot?: string }).slot === slot) return open;
	for (const value of Object.values(layout)) {
		const found = enclosed(value, slot, delimiters, open);
		if (found !== undefined) return found;
	}
	return undefined;
}

const indents = (layout: unknown): boolean =>
	typeof layout === 'object' && layout !== null && (INDENTATION.has((layout as { readonly SYMBOL?: string }).SYMBOL ?? '') || Object.values(layout).some(indents));

type Template = { readonly SEQ?: readonly Template[]; readonly CHOICE?: unknown; readonly SYMBOL?: string; readonly slot?: string };

function nothingBut(layout: unknown, slot: string): boolean {
	if (layout === undefined) return true;
	const template = layout as Template;
	const [part, ...others] = (template.SEQ ?? [template]).filter((each) => each.SYMBOL === undefined || !LINE_SYMBOLS.has(each.SYMBOL));
	return others.length === 0 && part !== undefined && (part.slot === slot || part.CHOICE !== undefined);
}

const only = (found: readonly Layout[]): Layout => (new Set(found).size === 1 ? found[0]! : 'other');

const isEnclosed = (layout: Layout): layout is Enclosed => layout === 'bracket' || layout === 'ownBrackets';

const classified = (found: ReadonlySet<Found>): Layout | undefined => {
	const listed = [...found].filter((each) => each !== 'bare');
	if (listed.length === 0) return undefined;
	const layout = listed.every(isEnclosed) ? (listed.includes('ownBrackets') ? 'ownBrackets' : 'bracket') : only(listed);
	return isEnclosed(layout) && found.has('bare') ? 'other' : layout;
};

const suffixesOf = (path: string): readonly string[] => path.split('.').map((_, at, steps) => steps.slice(at).join('.'));

export function slotLayoutsOf(grammar: string, table: PortableBuildTable, nodeMap: NodeMap, sites: readonly SitePreference[]): PortableSlotLayouts | undefined {
	const rules = PLACED_ABOVE[grammar];
	if (rules === undefined) return undefined;
	const nodes = [...nodeMap.nodes.values()];
	const byId = new Map(nodes.flatMap((node) => (node.kindId === undefined ? [] : [[node.kindId, node] as const])));
	const lineSites = new Set(
		sites.flatMap(({ kind, slot, defaultArm, spacing }) =>
			LINE_ARMS.has(defaultArm) && (spacing?.at === 'separator' || (spacing?.at === 'seam' && spacing.side === 'after')) ? [`${kind} ${slot}`] : []
		)
	);
	const slotsOf = (node: AssembledNode) => {
		const stored = storageNodeOf(node);
		return 'slots' in stored ? stored.slots : [];
	};
	const layoutOfNode = (node: AssembledNode): unknown => {
		const stored = storageNodeOf(node);
		return stored instanceof AbstractAssembledCompound ? stored.templateLayout : undefined;
	};
	const encloses = (node: AssembledNode, slot: string, delimiters: Delimiters): boolean => enclosed(layoutOfNode(node), slot, delimiters, false) === true;
	const heldIn = (node: AssembledNode, key: string) => slotsOf(node).find((candidate) => candidate.name === key || candidate.propertyName === key);
	const valuesOf = (slot: ReturnType<typeof slotsOf>[number]): readonly (AssembledNode | undefined)[] => expandToConcreteParseKinds(valueParseKindsOf(slot), nodeMap).map((each) => nodeMap.nodes.get(each));
	const heldBy = (holders: readonly (AssembledNode | undefined)[], key: string) =>
		holders.flatMap((node) => {
			const slot = node === undefined ? undefined : heldIn(node, key);
			return slot === undefined ? [] : [[node!, slot] as const];
		});
	const bringsItsBrackets = (node: AssembledNode | undefined): boolean => {
		const slots = node === undefined ? [] : slotsOf(node);
		return slots.length > 0 && slots.every((slot) => encloses(node!, slot.name, BRACKETS));
	};
	const bracketedAlong = (kind: number, steps: readonly PortableSlotStep[]): Enclosed | undefined => {
		let holders: readonly (AssembledNode | undefined)[] = [byId.get(kind)];
		for (const step of steps) {
			const held = heldBy(holders, step.key);
			if (held.length > 0 && held.every(([node, slot]) => encloses(node, slot.name, BRACKETS))) return 'bracket';
			holders = step.kinds?.map((each) => byId.get(each)) ?? held.flatMap(([, slot]) => valuesOf(slot));
		}
		return holders.length > 0 && holders.every(bringsItsBrackets) ? 'ownBrackets' : undefined;
	};
	const startsItsLine = (kind: number, steps: readonly PortableSlotStep[]): boolean => {
		let holders: readonly (AssembledNode | undefined)[] = [byId.get(kind)];
		let onLines = false;
		for (const step of steps) {
			const held = heldBy(holders, step.key);
			if (onLines) onLines = (step.many !== true || step.anchor === 'first') && held.every(([node, slot]) => nothingBut(layoutOfNode(node), slot.name));
			else onLines = held.some(([node]) => layoutAt(node.kindId!, step.key) === 'lines');
			holders = step.kinds?.map((each) => byId.get(each)) ?? held.flatMap(([, slot]) => valuesOf(slot));
		}
		return onLines;
	};
	const holdsBody = (kind: string): boolean => {
		const node = nodeMap.nodes.get(kind);
		return (
			node !== undefined &&
			slotsOf(node).some((slot) =>
				expandToConcreteParseKinds(valueParseKindsOf(slot), nodeMap).some((each) => {
					const body = nodeMap.nodes.get(each);
					return body !== undefined && indents(layoutOfNode(body));
				})
			)
		);
	};
	const layoutAt = (kind: number, key: string): Layout | undefined => {
		const node = byId.get(kind);
		const slot = node === undefined ? undefined : heldIn(node, key);
		if (node === undefined || slot === undefined || !isMultiple(slot) || encloses(node, slot.name, QUOTES)) return undefined;
		const stored = storageNodeOf(node);
		const items = expandToConcreteParseKinds(valueParseKindsOf(slot), nodeMap);
		const onLines =
			lineSites.has(`${node.display.name} ${slot.name}`) ||
			indents(layoutOfNode(node)) ||
			(items.length > 0 && items.every(holdsBody)) ||
			(stored instanceof AssembledList && separatorCandidateTexts(stored, nodeMap).some(({ text }) => (NEWLINE_ARMS as readonly string[]).includes(text)));
		return onLines ? 'lines' : encloses(node, slot.name, BRACKETS) ? 'bracket' : 'other';
	};
	const onLines = new Set<number>();
	const lineKindsOf = (): readonly number[] => {
		const held = nodes.flatMap((node) =>
			node.kindId === undefined
				? []
				: slotsOf(node).flatMap((slot) => (layoutAt(node.kindId!, slot.name) === 'lines' ? expandToConcreteParseKinds(valueParseKindsOf(slot), nodeMap).flatMap((each) => nodeMap.nodes.get(each)?.kindId ?? []) : []))
		);
		const items = new Set([...onLines, ...held]);
		const roots = new Map<number, Set<string>>();
		for (const [path, { arms }] of Object.entries(table.paths))
			for (const { kind } of arms) (roots.get(kind) ?? roots.set(kind, new Set()).get(kind)!).add(path.split('.')[0]!);
		return [...roots].flatMap(([kind, under]) => (items.has(kind) && [...under].every((root) => STANDING_ROOTS.has(root)) ? [kind] : [])).sort((a, b) => a - b);
	};
	const uses = new Map<string, Map<string, Set<Found>>>();
	const skipped: (readonly [name: string, path: string, bracketed: Enclosed | undefined, single: boolean])[] = [];
	const used = (name: string, path: string, here: Found): void => {
		const paths = uses.get(name) ?? uses.set(name, new Map()).get(name)!;
		(paths.get(path) ?? paths.set(path, new Set()).get(path)!).add(here);
	};
	for (const [path, { arms }] of Object.entries(table.paths))
		for (const arm of arms)
			for (const route of arm.slots) {
				const step = route.steps[0]?.key;
				const places = [...(step === undefined ? [] : [[arm.kind, step] as const]), ...route.seats.map((seat) => seat.at)];
				const found = places.flatMap(([kind, key]) => layoutAt(kind, key) ?? []);
				const bracketed = found.includes('bracket') ? 'bracket' : bracketedAlong(arm.kind, route.steps);
				const alone = route.multiple !== true && startsItsLine(arm.kind, route.steps);
				if (!alone && found.length === 0 && (route.list !== true || bracketed !== undefined)) {
					skipped.push([route.name, path, bracketed, route.multiple !== true && route.list !== true]);
					continue;
				}
				const layout = alone || found.includes('lines') ? 'lines' : (bracketed ?? (found.length === 0 ? 'bare' : 'other'));
				if (layout === 'lines') for (const seat of route.seats) for (const kind of seat.kinds) onLines.add(kind);
				used(route.name, path, layout);
			}
	const named = new Set([...uses.keys(), ...skipped.flatMap(([name, , bracketed, single]) => (rules.bracketsJoinLines && single && bracketed !== undefined ? [name] : []))]);
	for (const [name, path, bracketed] of skipped) if (named.has(name)) used(name, path, bracketed ?? 'other');
	const everywhereBy: Record<'lines' | Enclosed, string[]> = { lines: [], bracket: [], ownBrackets: [] };
	const byPath: Record<string, Readonly<Record<'lines' | Enclosed, readonly string[]>>> = {};
	for (const [name, routed] of [...uses].sort(([a], [b]) => a.localeCompare(b))) {
		const paths = [...routed].flatMap(([path, found]) => {
			const layout = classified(found);
			return layout === undefined ? [] : [[path, layout] as const];
		});
		if (paths.length === 0) continue;
		const everywhere = only(paths.map(([, layout]) => layout));
		if (everywhere !== 'other') {
			everywhereBy[everywhere].push(name);
			continue;
		}
		const labelled = (wanted: Layout): readonly string[] =>
			[...new Set(paths.flatMap(([path]) => suffixesOf(path)))]
				.filter((label) => paths.filter(([path]) => suffixesOf(path).includes(label)).every(([, layout]) => layout === wanted))
				.sort();
		const held = { lines: labelled('lines'), bracket: labelled('bracket'), ownBrackets: labelled('ownBrackets') };
		if (Object.values(held).some((labels) => labels.length > 0)) byPath[name] = held;
	}
	return { ...everywhereBy, byPath, lineKinds: lineKindsOf(), ...rules };
}
