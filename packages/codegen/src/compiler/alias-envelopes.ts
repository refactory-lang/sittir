import { foldDisplays, type KindDisplay } from '@sittir/common/fold-displays';
import { emitShapeFailure, emitShapeFailures, type EmitShapeFailure } from './diagnostics/emit-diagnostics.ts';
import { SUPERTYPE } from '../types/rule-types.ts'; // @rule-type-consts
import type { AnyRule, SimplifiedRule } from '../types/rule.ts';
import { findEntryForKindName, type GeneratedKindEntry } from '../dsl/symbol-table.ts';
import type { DisplayUnions } from './types.ts';
import { foldOf, makeRuleMetadata } from '../dsl/rule-metadata.ts';
import { absorbAlignedIds, reownRuleIds, withKindFacts } from '../dsl/rule-attrs.ts';
import { layoutOf, mergeDifference, type MergeShape } from './merge-shape.ts';
import { AbstractAssembledCompound, AssembledList, aliasContentRefs, isAliasEnvelopeKind, isMultiple, isRequired, isUnresolvedRef, type AssembledNode, type AssembledNonterminal, type NodeOrTerminal, type StorageNode, type UnresolvedRef } from './model/node-map.ts';

export interface AliasStorage {
	readonly name: string;
	readonly literal?: string;
	readonly kindId?: number;
}

export function aliasEnvelopeStorages(
	rules: Readonly<Record<string, SimplifiedRule>>,
	kindEntries: readonly GeneratedKindEntry[],
	word: string | null,
	folds: ReadonlyMap<string, readonly string[]> = new Map(),
	displayUnions: DisplayUnions = new Map()
): ReadonlyMap<string, AliasStorage> {
	const undeclared = [...foldDisplays(kindDisplaysOf(displayUnions, kindEntries))].filter(([display]) => !folds.has(display));
	if (undeclared.length > 0) throw emitShapeFailures(undeclared.map(([display, storages]) => storageCountFailure(display, storages)));
	const storages = new Map<string, AliasStorage>();
	for (const display of Object.keys(rules)) {
		if (!isAliasEnvelopeKind(display, { simplifiedRules: rules, kindEntries, folds })) continue;
		const refs = aliasContentRefs(rules[display]) as readonly AliasStorage[];
		if (refs.some((ref) => ref.name === word)) continue;
		if (refs.length !== 1)
			throw emitShapeFailure(storageCountFailure(display, refs.map((ref) => ref.name)));
		const storage = refs[0]!;
		if (rules[storage.name]?.type === SUPERTYPE) continue;
		storages.set(display, storage);
	}
	return storages;
}

function kindDisplaysOf(displayUnions: DisplayUnions, kindEntries: readonly GeneratedKindEntry[]): readonly KindDisplay[] {
	return [...displayUnions].flatMap(([display, members]) =>
		members.map((member) => ({ display, storage: member.storage, terminal: member.literal || findEntryForKindName(kindEntries, member.storage)?.terminal === true }))
	);
}

function storageCountFailure(display: string, storages: readonly string[]): EmitShapeFailure {
	return {
		code: 'alias-envelope-storage-count',
		ownerKind: display,
		message: `alias envelope '${display}' has ${storages.length} storages (${storages.join(', ')}); an alias envelope has one storage`,
		proposal: `declare the fold: merge(${JSON.stringify(display)}, ${JSON.stringify(storages)})`,
		details: { display, storages }
	};
}

export function foldStorages(rules: Readonly<Record<string, SimplifiedRule>>, folds: ReadonlyMap<string, readonly string[]> = new Map()): ReadonlyMap<string, readonly string[]> {
	return new Map(
		[...folds.keys()].flatMap((display) => {
			const refs = aliasContentRefs(rules[display]);
			return refs === undefined ? [] : [[display, refs.map((ref) => ref.name)] as const];
		})
	);
}

export function copyFoldBodies<R extends AnyRule>(rules: Record<string, R>, folds: ReadonlyMap<string, readonly string[]>): void {
	for (const [display, kinds] of folds) {
		const { annotations: _annotations, inlinedFrom: _inlinedFrom, metadata: _metadata, ...body } = rules[kinds[0]!]!;
		const copy = withKindFacts(absorbAlignedIds(reownRuleIds(body as R, display), ...kinds.map((kind) => rules[kind]!)), rules[display]!);
		rules[display] = { ...copy, metadata: makeRuleMetadata({ fold: kinds }) };
	}
}

export function withAliasEnvelopeEntries<V>(table: ReadonlyMap<string, V> | undefined, storages: ReadonlyMap<string, AliasStorage>): ReadonlyMap<string, V> | undefined {
	if (table === undefined) return undefined;
	const entries = [...storages].flatMap(([display, storage]) => (table.has(storage.name) ? [[display, table.get(storage.name)!] as const] : []));
	return entries.length === 0 ? table : new Map([...table, ...entries]);
}

export function linkFolds(nodes: ReadonlyMap<string, AssembledNode>, idFolds: ReadonlyMap<number, readonly number[]> = new Map()): void {
	for (const node of nodes.values()) {
		if (node.modelType === 'alias') continue;
		const fold = foldOf(node.ruleMetadata);
		if (fold !== undefined) linkFold(node, fold, nodes, idFolds);
	}
}

function linkFold(display: StorageNode, fold: readonly string[], nodes: ReadonlyMap<string, AssembledNode>, idFolds: ReadonlyMap<number, readonly number[]>): void {
	const kinds = fold.flatMap((kind) => {
		const node = nodes.get(kind);
		return node === undefined || node.modelType === 'alias' ? [] : [node];
	});
	const missing = fold.find((kind) => !kinds.some((node) => node.kind === kind));
	if (missing !== undefined)
		throw emitShapeFailure({
			code: 'merge-kind-missing',
			ownerKind: display.kind,
			message: `merge '${display.kind}': '${missing}' is no rule of the grammar`,
			details: { merge: display.kind, kind: missing }
		});
	const first = kinds.find((kind) => kind.kindId !== undefined && kinds.every((other) => other === kind || idFolds.get(kind.kindId!)?.includes(other.kindId!) === true));
	if (first === undefined)
		throw emitShapeFailure({
			code: 'merge-kinds-not-one-symbol',
			ownerKind: display.kind,
			message: `merge '${display.kind}': the parser shows ${fold.join(', ')} as more than one symbol`,
			details: { merge: display.kind, kinds: fold }
		});
	const shapeOf = (node: StorageNode): MergeShape => ({
		kind: node.kind,
		slots: node.slots.map((slot) => ({ name: slot.name, required: isRequired(slot), multiple: isMultiple(slot) })),
		...(node instanceof AbstractAssembledCompound ? { template: layoutOf(node.renderRule) } : {})
	});
	for (const member of kinds) {
		const difference = mergeDifference(shapeOf(first), shapeOf(member));
		if (difference !== undefined)
			throw emitShapeFailure({
				code: 'merge-shape-differs',
				ownerKind: display.kind,
				message: `merge '${display.kind}': ${difference}`,
				details: { merge: display.kind, kinds: fold }
			});
		member.foldedInto = display;
		member.userFacing = false;
	}
	display.foldedKinds = kinds;
	(display as { kindEntry?: unknown }).kindEntry ??= first.kindEntry;
	(display as unknown as { _slots: readonly AssembledNonterminal[] })._slots = Object.freeze(
		display.slots.map((slot) => withHeldValues(slot, kinds.flatMap((member) => member.slots.filter((held) => held.name === slot.name).flatMap((held) => held.values))))
	);
	if (display instanceof AssembledList)
		(display as { elements: readonly NodeOrTerminal[] }).elements = Object.freeze(heldUnion(display.elements, kinds.flatMap((member) => (member instanceof AssembledList ? member.elements : []))));
}

function valueKey(value: NodeOrTerminal): string {
	if ('value' in value && typeof value.value === 'string') return `t:${value.value}`;
	const node = (value as { readonly node?: AssembledNode | UnresolvedRef }).node;
	return node === undefined ? '?' : isUnresolvedRef(node) ? `u:${node.name}` : `n:${node.kind}`;
}

function withHeldValues(slot: AssembledNonterminal, held: readonly NodeOrTerminal[]): AssembledNonterminal {
	return Object.assign(Object.create(Object.getPrototypeOf(slot)) as AssembledNonterminal, slot, { values: heldUnion(slot.values, held) });
}

function heldUnion(own: readonly NodeOrTerminal[], held: readonly NodeOrTerminal[]): readonly NodeOrTerminal[] {
	const seen = new Set<string>();
	return [...own, ...held].filter((value) => {
		const key = valueKey(value);
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}
