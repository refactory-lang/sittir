import { isBlankVariantName } from '@semmetree/model/variant';
import type { PortableMountCall } from '@semmetree/model/portable-table';
import type { NodeMap } from '../types.ts';
import { EmitHaltedError } from '../../types/diagnostics.ts';
import type { GrammarDiagnostic } from '@semmetree/model/diagnostics';
import {
	storageNodeOf,
	AbstractAssembledCompound,
	AssembledList,
	AssembledSupertype,
	isNodeRef,
	isMultiple,
	sourceKindOfRef,
	storageKindOfRef,
	type AssembledNode,
	type AssembledNonterminal,
	type NodeBackedRef,
	type NodeOrTerminal,
	type TextValueStorage,
	isTextStorage
} from './node-map.ts';
import { forwardedTargetKind, isSlotBearingCompound, isTextLeaf, classifyFactoryEmission, classifyFactoryShape, resolveDirectFactorySlot } from './shared.ts';
import { lowerCamelCase } from './casing.ts';
import type { KindEnumEntry } from './kind-discriminant.ts';
import { valueStorageOf } from './field-storage.ts';
import { exportedIrKeyOf } from './surface.ts';
import { declaredFormsOf, type BuilderForm } from './refine-forms.ts';
import type { Seat } from '@semmetree/model/node-model-members';

export interface ValueArm {
	readonly via: 'value';
	readonly storage: TextValueStorage;
	readonly variantOf?: string;
}

export interface NodeArm {
	readonly via: 'node';
	readonly child: AssembledNode;
	readonly path: readonly string[];
	readonly leaf?: AssembledNode;
	readonly variantOf?: string;
}

export interface SubFactory {
	readonly name: string;
	readonly slot: AssembledNonterminal;
	readonly residual: readonly AssembledNonterminal[];
	readonly arm: ValueArm | NodeArm;
	readonly depth: number;
	readonly merges: boolean;
}

export interface SubFactoryDiagnostic {
	readonly parent: string;
	readonly name: string;
	readonly reason: 'ambiguous' | 'shared-key';
	readonly claimants: readonly string[];
	readonly keys?: readonly string[];
}

export interface SubFactorySet {
	readonly entries: readonly SubFactory[];
	readonly diagnostics: readonly SubFactoryDiagnostic[];
}

type IsEmittedPredicate = (kind: string) => boolean;

interface SubFactoryOptions {
	readonly isEmitted?: IsEmittedPredicate;
}

const DEFAULT_IS_EMITTED: IsEmittedPredicate = () => true;

const EMPTY: SubFactorySet = { entries: [], diagnostics: [] };

function textStorageOf(value: NodeOrTerminal, nodeMap: NodeMap): TextValueStorage | undefined {
	const storage = valueStorageOf(value, nodeMap);
	return storage !== undefined && isTextStorage(storage) ? storage : undefined;
}

type LabelledValue = NodeOrTerminal & { readonly variant: string; readonly variantOf?: string };

function labelledOf(value: NodeOrTerminal): LabelledValue | undefined {
	const { variant, variantOf } = value;
	return variant === undefined || isBlankVariantName(variant) ? undefined : { ...value, variant, ...(variantOf === undefined ? {} : { variantOf }) };
}

function kindOfValue(value: NodeOrTerminal): string | undefined {
	return isNodeRef(value) ? storageKindOfRef(value.node) : value.resolvedKind;
}

function isInlinedMember(value: LabelledValue, nodeMap: NodeMap): boolean {
	if (!isNodeRef(value)) return false;
	const owner = nodeMap.nodes.get(value.variantOf ?? '');
	const ownerStorage = storageNodeOf(owner);
	if (!(ownerStorage instanceof AssembledSupertype)) return false;
	const kind = kindOfValue(value);
	return ownerStorage.subtypes.some((member) => kindOfValue(member) === kind);
}

function seatsInlinedLabel(slot: AssembledNonterminal, value: LabelledValue, nodeMap: NodeMap): boolean {
	return slot.isUnnamed || value.variantOf === undefined || nodeMap.nodes.has(value.variantOf);
}

function armValuesOf(slot: AssembledNonterminal, nodeMap: NodeMap): readonly LabelledValue[] {
	if (slot.storageInfo?.kind === 'boolean') return [];
	const out: LabelledValue[] = [];
	for (const value of slot.values) {
		const source = isNodeRef(value) ? storageNodeOf(nodeMap.nodes.get(sourceKindOfRef(value))) : undefined;
		const held = isNodeRef(value) ? storageNodeOf(nodeMap.nodes.get(storageKindOfRef(value.node))) : undefined;
		const variants =
			source instanceof AssembledSupertype && source.variantSubtypes !== undefined && held instanceof AssembledSupertype ? held.subtypes.filter(isNodeRef) : undefined;
		const labelled = labelledOf(value);
		const mounts = labelled !== undefined ? !isInlinedMember(labelled, nodeMap) && seatsInlinedLabel(slot, labelled, nodeMap) : variants !== undefined && slot.isUnnamed;
		if (!mounts) continue;
		if (variants === undefined) {
			if (labelled !== undefined) out.push(labelled);
			continue;
		}
		for (const ref of variants) {
			const arm = labelledOf(ref);
			if (arm !== undefined) out.push({ ...arm, multiplicity: value.multiplicity });
		}
	}
	return out;
}

const DIRECT = 0;
const NESTED = 1;

export function claimantOf(entry: SubFactory): string {
	if (entry.arm.via === 'value') return `'${entry.arm.storage.text}'`;
	return [entry.arm.child.kind, ...entry.arm.path].join('.');
}

export function variantArmsOf(node: AssembledSupertype): readonly { readonly name: string; readonly ref: NodeBackedRef }[] {
	return (node.variantSubtypes ?? []).filter((ref) => !isBlankVariantName(ref.variant)).map((ref) => ({ name: lowerCamelCase(ref.variant!), ref }));
}

function isCallableArm(child: AssembledNode, isEmitted: IsEmittedPredicate): boolean {
	const childStorage = storageNodeOf(child);
	if (childStorage instanceof AssembledSupertype) return childStorage.variantSubtypes !== undefined;
	return child.rawFactoryName !== undefined && isEmitted(child.kind) && (isSlotBearingCompound(child) || isTextLeaf(child));
}

interface InnerArm {
	readonly name: string;
	readonly depth: number;
	readonly leaf?: AssembledNode;
}

function innerArmsOf(child: AssembledNode, nodeMap: NodeMap, isEmitted: IsEmittedPredicate, visiting: ReadonlySet<string>): readonly InnerArm[] {
	const childStorage = storageNodeOf(child);
	if (childStorage instanceof AssembledSupertype) {
		return variantArmsOf(childStorage).flatMap(({ name, ref }) => {
			const leaf = nodeMap.nodes.get(storageKindOfRef(ref.node));
			return leaf === undefined ? [] : [{ name, depth: DIRECT, leaf }];
		});
	}
	return subFactoriesInternal(child, nodeMap, isEmitted, visiting).entries.map((inner) => ({ name: inner.name, depth: inner.depth, ...leafOf(inner) }));
}

function nestedArmsOf(
	host: SubFactory,
	nodeMap: NodeMap,
	isEmitted: IsEmittedPredicate,
	visiting: ReadonlySet<string>
): SubFactory[] {
	if (host.arm.via !== 'node' || visiting.has(host.arm.child.kind)) return [];
	const child = host.arm.child;
	return innerArmsOf(child, nodeMap, isEmitted, visiting).map((inner) => ({
		name: `${host.name}$${inner.name}`,
		slot: host.slot,
		residual: host.residual,
		arm: { via: 'node', child, path: [inner.name], ...(inner.leaf === undefined ? {} : { leaf: inner.leaf }) },
		depth: inner.depth + NESTED,
		merges: false
	}));
}

function leafOf(inner: SubFactory): { leaf?: AssembledNode } {
	if (inner.arm.via !== 'node') return {};
	return { leaf: inner.arm.leaf ?? inner.arm.child };
}

function derive(
	node: AssembledNode,
	nodeMap: NodeMap,
	isEmitted: IsEmittedPredicate,
	visiting: ReadonlySet<string>
): SubFactorySet {
	const nodeStorage = storageNodeOf(node);
	if (!isSlotBearingCompound(nodeStorage) || nodeStorage instanceof AssembledList) return EMPTY;
	if (node.rawFactoryName === undefined) return EMPTY;
	const nextVisiting = new Set([...visiting, node.kind]);
	const direct: SubFactory[] = [];
	const declared = declaredFormsOf(node, nodeMap).flatMap((form) => form.pins);
	const pinned = (slot: AssembledNonterminal, text: string): boolean => declared.some((pin) => pin.slot === slot && pin.storage.text === text);
	for (const slot of nodeStorage.slots) {
		if (isMultiple(slot)) continue;
		const sitsBeside = nodeStorage.sittingBeside(slot);
		const residual = nodeStorage.configSlots.filter((f) => f !== slot && sitsBeside(f));
		for (const value of armValuesOf(slot, nodeMap)) {
			const name = lowerCamelCase(value.variant);
			const storage = textStorageOf(value, nodeMap);
			const variantOf = value.variantOf === undefined ? {} : { variantOf: value.variantOf };
			if (storage !== undefined) {
				if (!pinned(slot, storage.text)) direct.push({ name, slot, residual, arm: { via: 'value', storage, ...variantOf }, depth: DIRECT, merges: false });
				continue;
			}
			const child = isNodeRef(value) ? nodeMap.nodes.get(storageKindOfRef(value.node)) : undefined;
			if (child !== undefined && isCallableArm(child, isEmitted)) {
				const arm: NodeArm = { via: 'node', child, path: [], ...variantOf };
				direct.push({ name, slot, residual, arm, depth: DIRECT, merges: false });
			}
		}
	}
	for (const slot of nodeStorage.slots) {
		if (isMultiple(slot)) continue;
		const group = forwardedGroupOf(slot, nodeMap);
		if (group === undefined || !isCallableArm(group, isEmitted)) continue;
		const sitsBeside = nodeStorage.sittingBeside(slot);
		const residual = nodeStorage.configSlots.filter((f) => f !== slot && sitsBeside(f));
		direct.push({ name: slot.propertyName, slot, residual, arm: { via: 'node', child: group, path: [], variantOf: node.kind }, depth: DIRECT, merges: false });
	}
	const nested = direct.flatMap((host) => nestedArmsOf(host, nodeMap, isEmitted, nextVisiting));
	return settle(node, direct, nested, nodeMap, isEmitted, nextVisiting);
}

function forwardedGroupOf(slot: AssembledNonterminal, nodeMap: NodeMap): AssembledNode | undefined {
	if (slot.values.length !== 1) return undefined;
	const value = slot.values[0]!;
	if (!isNodeRef(value) || value.variant !== undefined) return undefined;
	const group = nodeMap.nodes.get(storageKindOfRef(value.node));
	if (!isHoistedAt(value, group) || group === undefined || classifyFactoryShape(group, nodeMap) !== 'forwarded') return undefined;
	return forwardsToSpreadTarget(group, nodeMap, true) ? undefined : group;
}

function settle(
	node: AssembledNode,
	direct: readonly SubFactory[],
	nested: readonly SubFactory[],
	nodeMap: NodeMap,
	isEmitted: IsEmittedPredicate,
	nextVisiting: ReadonlySet<string>
): SubFactorySet {
	const byName = new Map<string, SubFactory[]>();
	for (const entry of direct) byName.set(entry.name, [...(byName.get(entry.name) ?? []), entry]);
	const entries: SubFactory[] = [];
	const diagnostics: SubFactoryDiagnostic[] = [];
	const hosts = new Set<AssembledNode>();
	for (const [name, list] of byName) {
		if (list.length > 1) {
			diagnostics.push({ parent: node.kind, name, reason: 'ambiguous', claimants: list.map(claimantOf) });
			continue;
		}
		const entry = list[0]!;
		const shared = sharedKeysOf(entry, nodeMap, { isEmitted }, nextVisiting);
		if (entry.arm.via === 'node') hosts.add(entry.arm.child);
		if (shared === undefined) {
			entries.push(entry);
			continue;
		}
		entries.push({ ...entry, merges: shared.length === 0 });
		if (shared.length > 0) {
			diagnostics.push({ parent: node.kind, name, reason: 'shared-key', claimants: [claimantOf(entry)], keys: shared });
		}
	}
	for (const entry of nested) if (entry.arm.via === 'node' && hosts.has(entry.arm.child)) entries.push(entry);
	return { entries, diagnostics };
}

const cache = new WeakMap<NodeMap, WeakMap<IsEmittedPredicate, Map<string, SubFactorySet>>>();

const inProgress = new WeakMap<NodeMap, WeakMap<IsEmittedPredicate, Set<string>>>();

function subFactoriesInternal(
	node: AssembledNode,
	nodeMap: NodeMap,
	isEmitted: IsEmittedPredicate,
	visiting: ReadonlySet<string>
): SubFactorySet {
	let perMap = cache.get(nodeMap);
	if (perMap === undefined) {
		perMap = new WeakMap();
		cache.set(nodeMap, perMap);
	}
	let perPredicate = perMap.get(isEmitted);
	if (perPredicate === undefined) {
		perPredicate = new Map();
		perMap.set(isEmitted, perPredicate);
	}
	if (visiting.size === 0) {
		const cached = perPredicate.get(node.kind);
		if (cached !== undefined) return cached;
	}

	let inProgressPerMap = inProgress.get(nodeMap);
	if (inProgressPerMap === undefined) {
		inProgressPerMap = new WeakMap();
		inProgress.set(nodeMap, inProgressPerMap);
	}
	let inProgressKinds = inProgressPerMap.get(isEmitted);
	if (inProgressKinds === undefined) {
		inProgressKinds = new Set();
		inProgressPerMap.set(isEmitted, inProgressKinds);
	}
	if (inProgressKinds.has(node.kind)) return EMPTY;

	inProgressKinds.add(node.kind);
	const result = derive(node, nodeMap, isEmitted, visiting);
	inProgressKinds.delete(node.kind);

	if (visiting.size === 0) perPredicate.set(node.kind, result);
	return result;
}

function isHoistedAt(value: NodeBackedRef, group: AssembledNode | undefined, owner?: AssembledNode): boolean {
	return group?.seated === true || value.flattened === true || isDelimiterOf(group, owner);
}

function isDelimiterOf(group: AssembledNode | undefined, owner: AssembledNode | undefined): boolean {
	const groupStorage = storageNodeOf(group);
	return groupStorage instanceof AbstractAssembledCompound && groupStorage.delimiterOf !== undefined && groupStorage.delimiterOf === owner?.kind;
}

export interface FlattenKey {
	readonly key: string;
	readonly field: string;
}

export interface FlattenSeat {
	readonly slot: AssembledNonterminal;
	readonly group: AssembledNode;
	readonly directKey?: string;
}

export interface FlattenedSeat extends FlattenSeat {
	readonly keys: readonly FlattenKey[];
	readonly always: boolean;
}

export function prefixedKey(seat: string, field: string): string {
	return `${seat}${field.charAt(0).toUpperCase()}${field.slice(1)}`;
}

function seatKeySpellsSeat(grammar: string, owner: string, group: string, seat: string): GrammarDiagnostic {
	return {
		scope: 'grammar',
		code: 'seat-key-spells-seat',
		severity: 'error',
		grammar,
		ownerKind: owner,
		slotName: seat,
		message: `kind '${owner}': seats '${group}' in '${seat}', and the group has a field '${seat}', so a flattened key would spell the seat. Name the seat apart from its group's fields`,
		canProceed: false
	};
}

export function flattenSeatsOf(node: AssembledNode, nodeMap: NodeMap): readonly FlattenedSeat[] {
	const nodeStorage = storageNodeOf(node);
	if (!isSlotBearingCompound(nodeStorage) || nodeStorage instanceof AssembledList) return [];
	if (node.rawFactoryName === undefined) return [];
	const found: (FlattenSeat & { readonly fields: readonly string[] })[] = [];
	for (const slot of nodeStorage.slots) {
		if (isMultiple(slot) || slot.values.length !== 1) continue;
		const value = slot.values[0]!;
		if (!isNodeRef(value)) continue;
		if (value.variant !== undefined) continue;
		const group = nodeMap.nodes.get(storageKindOfRef(value.node));
		const groupStorage = storageNodeOf(group);
		if (group === undefined || !(groupStorage instanceof AbstractAssembledCompound) || !isHoistedAt(value, group, node)) continue;
		if (group.rawFactoryName === undefined) continue;
		const shape = classifyFactoryShape(group, nodeMap);
		const direct = shape === 'direct' ? resolveDirectFactorySlot(group, nodeMap) : undefined;
		const fields = isDelimiterOf(group, node)
			? groupStorage.configSlots.map((slot) => slot.propertyName)
			: shape === 'config'
				? configKeysOf(group)
				: direct === undefined
					? undefined
					: [direct.propertyName];
		if (fields === undefined) continue;
		found.push(direct === undefined ? { slot, group, fields } : { slot, group, directKey: direct.propertyName, fields });
	}
	const seats = found.map(({ fields, ...seat }) => {
		if (nodeMap.unbound !== true && fields.includes(seat.slot.propertyName)) {
			throw new EmitHaltedError([seatKeySpellsSeat(nodeMap.name, node.kind, seat.group.kind, seat.slot.propertyName)]);
		}
		const taken = new Set([
			...nodeStorage.slots.map((other) => other.propertyName),
			...found.filter((other) => other.slot !== seat.slot).flatMap((other) => other.fields)
		]);
		return {
			...seat,
			keys: fields.map((field) => ({ key: taken.has(field) ? prefixedKey(seat.slot.propertyName, field) : field, field })),
			always: isDelimiterOf(seat.group, node)
		};
	});
	const claimed = new Map<string, FlattenedSeat>();
	for (const seat of seats) {
		for (const { key, field } of seat.keys) {
			const holder = claimed.get(key);
			if (holder !== undefined || nodeStorage.slots.some((slot) => slot.propertyName === key)) {
				throw new Error(
					`flattenSeatsOf: '${node.kind}' seats '${seat.group.kind}' in '${seat.slot.propertyName}', and the group's key '${field}' collides with ${holder === undefined ? 'another slot of the parent' : `a key of '${holder.group.kind}'`} even as '${key}'`
				);
			}
			claimed.set(key, seat);
		}
	}
	return seats;
}

export function emittedElementsSeats(
	node: AssembledNode,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): readonly FlattenSeat[] {
	return elementsSeatOf(node, nodeMap).filter(
		(seat) => classifyFactoryEmission(seat.group.kind, seat.group, { nodeMap, kindEntries }) === 'emit'
	);
}

export function elementsSeatOf(node: AssembledNode, nodeMap: NodeMap): readonly FlattenSeat[] {
	const nodeStorage = storageNodeOf(node);
	if (!isSlotBearingCompound(nodeStorage)) return [];
	if (node.rawFactoryName === undefined) return [];
	const seats: FlattenSeat[] = [];
	for (const slot of nodeStorage.slots) {
		if (!isMultiple(slot) || slot.values.length === 0) continue;
		const groups = new Set<AssembledNode>();
		for (const value of slot.values) {
			if (!isNodeRef(value)) continue;
			const child = nodeMap.nodes.get(storageKindOfRef(value.node));
			if (child === undefined || !(storageNodeOf(child) instanceof AbstractAssembledCompound) || !child.seated) continue;
			if (child.rawFactoryName === undefined || classifyFactoryShape(child, nodeMap) !== 'config') continue;
			groups.add(child);
		}
		if (groups.size === 1 || keyedApart([...groups])) for (const group of groups) seats.push({ slot, group });
	}
	return seats;
}

function keyedApart(groups: readonly AssembledNode[]): boolean {
	const keys = groups.map((group) => new Set(configKeysOf(group)));
	return keys.every((own, at) => keys.every((other, to) => at === to || [...own].some((key) => !other.has(key))));
}

export function tupleSeatOf(node: AssembledNode, nodeMap: NodeMap): readonly FlattenSeat[] {
	const nodeStorage = storageNodeOf(node);
	if (!isSlotBearingCompound(nodeStorage) || nodeStorage instanceof AssembledList) return [];
	if (node.rawFactoryName === undefined) return [];
	const parentShape = classifyFactoryShape(node, nodeMap);
	if (parentShape !== 'config' && parentShape !== 'forwarded') return [];
	const seats: FlattenSeat[] = [];
	for (const slot of nodeStorage.slots) {
		if (isMultiple(slot) || slot.values.length !== 1) continue;
		const value = slot.values[0]!;
		if (!isNodeRef(value)) continue;
		const group = nodeMap.nodes.get(storageKindOfRef(value.node));
		if (group === undefined || !group.seated) continue;
		if (group.rawFactoryName === undefined) continue;
		if (parentShape === 'forwarded' && exportedIrKeyOf(group) !== undefined) continue;
		const shape = classifyFactoryShape(group, nodeMap);
		if (shape !== 'spread' && shape !== 'elements' && !(shape === 'forwarded' && forwardsToSpreadTarget(group, nodeMap, true))) continue;
		seats.push({ slot, group });
	}
	return seats;
}

export function configTupleSeatsOf(node: AssembledNode, nodeMap: NodeMap): readonly FlattenSeat[] {
	return classifyFactoryShape(node, nodeMap) === 'forwarded' ? [] : tupleSeatOf(node, nodeMap);
}

export function configTupleKindAt(node: AssembledNode, slot: AssembledNonterminal, nodeMap: NodeMap): AssembledNode | undefined {
	return exportedIrKeyOf(node) === undefined ? undefined : configTupleSeatsOf(node, nodeMap).find((seat) => seat.slot.name === slot.name)?.group;
}

export interface SeatSource {
	readonly subs: readonly SubFactory[];
	readonly flattens?: readonly FlattenSeat[];
	readonly elements?: readonly FlattenSeat[];
	readonly tuples?: readonly FlattenSeat[];
}

export function seatOf(
	parent: AssembledNode,
	slot: AssembledNonterminal,
	value: NodeOrTerminal,
	nodeMap: NodeMap,
	source: SeatSource | undefined
): Seat | undefined {
	if (!isNodeRef(value)) return undefined;
	const child = nodeMap.nodes.get(storageKindOfRef(value.node));
	if (child === undefined || !isHoistedAt(value, child, parent)) return undefined;
	const forwarded: Seat | undefined = classifyFactoryShape(child, nodeMap) === 'forwarded' ? { kind: child.kind, shape: 'forwarded' } : undefined;
	if (classifyFactoryShape(parent, nodeMap) === 'forwarded' && tupleSeatOf(parent, nodeMap).some((e) => e.slot === slot && e.group === child)) {
		return { kind: child.kind, shape: 'tuple' };
	}
	if (source === undefined) return forwarded;
	const text = textStorageOf(value, nodeMap)?.text;
	const arm = source.subs.find(
		(e) =>
			e.slot === slot &&
			(e.arm.via === 'node'
				? e.arm.path.length === 0 && e.arm.child === child
				: text !== undefined && e.arm.storage.text === text)
	);
	if (arm !== undefined) {
		const nested = source.subs.flatMap((e) =>
			e.slot === slot && e.arm.via === 'node' && e.arm.child === child && e.arm.path.length > 0 ? [[e.arm.path.join('$'), mountCallOf(e, nodeMap)] as const] : []
		);
		return {
			kind: child.kind,
			shape: 'arm',
			mount: arm.name,
			...(seatsConfigChild(arm, nodeMap) ? { seated: true as const } : {}),
			call: mountCallOf(arm, nodeMap),
			...(nested.length === 0 ? {} : { nested: Object.fromEntries(nested) })
		};
	}
	if ((source.flattens ?? []).some((e) => e.slot === slot && e.group === child)) {
		return { kind: child.kind, shape: 'flatten', ...(isDelimiterOf(child, parent) ? { always: true as const } : {}) };
	}
	if ((source.elements ?? []).some((e) => e.slot === slot && e.group === child)) {
		return { kind: child.kind, shape: 'elements' };
	}
	if ((source.tuples ?? []).some((e) => e.slot === slot && e.group === child)) {
		return { kind: child.kind, shape: 'tuple' };
	}
	return forwarded;
}

function forwardsToSpreadTarget(node: AssembledNode, nodeMap: NodeMap, includeSeparated = false): boolean {
	const targetKind = forwardedTargetKind(node, nodeMap);
	if (targetKind === null) return false;
	const target = nodeMap.nodes.get(targetKind);
	if (target === undefined) return false;
	const targetShape = classifyFactoryShape(target, nodeMap);
	if (targetShape === 'spread' || (includeSeparated && targetShape === 'elements')) return true;
	return targetShape === 'forwarded' && forwardsToSpreadTarget(target, nodeMap, includeSeparated);
}

export function tokenFormOf(node: AssembledNode, sub: SubFactory, nodeMap: NodeMap): BuilderForm | undefined {
	if (sub.arm.via !== 'value' || sub.residual.length === 0 || classifyFactoryShape(node, nodeMap) !== 'config') return undefined;
	return { name: sub.name, pins: [{ slot: sub.slot, storage: sub.arm.storage }], residual: sub.residual };
}

export function mountCallOf(sub: SubFactory, nodeMap: NodeMap): PortableMountCall {
	if (sub.arm.via === 'value') return sub.residual.length === 0 ? 'none' : 'holder';
	if (sub.residual.length === 0) return 'child';
	if (sub.arm.path.length === 0 && sub.merges) return 'merge';
	if (storageNodeOf(sub.arm.child).parameterless) return 'holder';
	return seatsConfigChild(sub, nodeMap) ? 'keyed' : 'keyedArgs';
}

export function seatsConfigChild(sub: SubFactory, nodeMap: NodeMap): boolean {
	if (sub.arm.via !== 'node' || sub.arm.path.length !== 0 || sub.merges) return false;
	const child = sub.arm.child;
	const shape = classifyFactoryShape(child, nodeMap);
	if (shape === 'config' || shape === 'direct') return true;
	return shape === 'forwarded' && !forwardsToSpreadTarget(child, nodeMap);
}

export function configKeysOf(node: AssembledNode): readonly string[] {
	const nodeStorage = storageNodeOf(node);
	return isSlotBearingCompound(nodeStorage) ? nodeStorage.slots.map((f) => f.propertyName) : [];
}

export function subFactoriesOf(node: AssembledNode, nodeMap: NodeMap, opts: SubFactoryOptions = {}): SubFactorySet {
	return subFactoriesInternal(node, nodeMap, opts.isEmitted ?? DEFAULT_IS_EMITTED, new Set());
}

function armIsConfigShaped(sub: SubFactory, nodeMap: NodeMap, opts: SubFactoryOptions): boolean {
	const arm = sub.arm;
	if (arm.via === 'value') return false;
	if (arm.path.length === 0) return classifyFactoryShape(arm.child, nodeMap) === 'config';
	const nested = subFactoriesOf(arm.child, nodeMap, opts).entries.find((e) => e.name === arm.path[0]);
	if (nested === undefined) return false;
	return armIsConfigShaped(nested, nodeMap, opts);
}

function mergedKeysOf(
	sub: SubFactory,
	nodeMap: NodeMap,
	opts: SubFactoryOptions,
	visiting: ReadonlySet<string>
): readonly string[] {
	const arm = sub.arm as NodeArm;
	if (arm.path.length === 0) return configKeysOf(arm.child);
	if (visiting.has(arm.child.kind)) return [];
	const nested = subFactoriesOf(arm.child, nodeMap, opts).entries.find((e) => e.name === arm.path[0]);
	if (nested === undefined) return [];
	const residualKeys = nested.residual.map((f) => f.propertyName);
	return [...residualKeys, ...armConfigKeys(nested, nodeMap, opts, new Set([...visiting, arm.child.kind]))];
}

function sharedKeysOf(
	sub: SubFactory,
	nodeMap: NodeMap,
	opts: SubFactoryOptions,
	visiting: ReadonlySet<string>
): readonly string[] | undefined {
	if (!armIsConfigShaped(sub, nodeMap, opts)) return undefined;
	const residual = new Set(sub.residual.map((f) => f.propertyName));
	return mergedKeysOf(sub, nodeMap, opts, visiting).filter((key) => residual.has(key));
}

export function armConfigKeys(
	sub: SubFactory,
	nodeMap: NodeMap,
	opts: SubFactoryOptions = {},
	visiting: ReadonlySet<string> = new Set()
): readonly string[] {
	const arm = sub.arm;
	if (arm.via === 'value') return [];
	if (sub.merges) return mergedKeysOf(sub, nodeMap, opts, visiting);
	if (arm.path.length === 0) return [];
	if (visiting.has(arm.child.kind)) return [];
	const nested = subFactoriesOf(arm.child, nodeMap, opts).entries.find((e) => e.name === arm.path[0]);
	if (nested === undefined) return [];
	const residualKeys = nested.residual.map((f) => f.propertyName);
	if (nested.arm.via === 'value') return residualKeys;
	const deeper = nested.arm.path.length > 0 ? armConfigKeys(nested, nodeMap, opts, new Set([...visiting, arm.child.kind])) : [];
	return [...residualKeys, nested.slot.propertyName, ...deeper];
}
