import {
	ALIAS_KEYS,
	COMPOUND_KEYS,
	DELIMITER_PREFERENCE_KEYS,
	ENUM_KEYS,
	KEYWORD_KEYS,
	LIST_KEYS,
	NODE_MAP_KEYS,
	NODE_REF_VALUE_KEYS,
	PATTERN_KEYS,
	PUNCTUATION_KEYS,
	SLOT_KEYS,
	SUPERTYPE_KEYS,
	TERMINAL_VALUE_KEYS,
	type NodeModelRecord
} from '@semmetree/model/node-model';
import type { ModelType } from '@semmetree/model/node-model-members';
import type { AssembledNode, AssembledNonterminal, NodeOrTerminal } from '../compiler/model/node-map.ts';
import { isNodeRef, type NodeBackedRef, storageKindOfValue } from '../compiler/model/node-map.ts';
import type { GeneratedIdTables } from '../dsl/symbol-table.ts';
import type { NodeMap } from '../compiler/types.ts';
import { classifyFactoryEmission } from '../compiler/model/shared.ts';
import { optionDefaultOf } from '../compiler/model/factory-map.ts';
import { armIdOf } from '../compiler/model/render-options-rs.ts';
import { shownAsOf } from '../compiler/model/node-model.ts';
import { resolveFieldStorageInfo } from '../compiler/model/field-storage.ts';
import type { KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import { collectKindEntries } from '../compiler/model/kind-discriminant.ts';
import { printRecordLines } from '../util/record-lines.ts';
import { compareOrdinal } from '../util/ordinal.ts';

export interface EmitNodeModelConfig {
	grammar: string;
	nodeMap: NodeMap;
	generatedIdTables: GeneratedIdTables;
}

interface Keys {
	readonly required: readonly string[];
	readonly optional: readonly string[];
}

interface Context {
	readonly kindEntries: readonly KindEnumEntry[];
	readonly nodeMap: NodeMap;
}

type Writer = (value: never, owner: never, context: Context) => unknown;

const KEYS_BY_MODEL_TYPE: Readonly<Record<ModelType, Keys>> = {
	branch: COMPOUND_KEYS,
	lexedPattern: COMPOUND_KEYS,
	envelope: COMPOUND_KEYS,
	polymorph: COMPOUND_KEYS,
	supertypeEnvelope: COMPOUND_KEYS,
	pattern: PATTERN_KEYS,
	keyword: KEYWORD_KEYS,
	punctuation: PUNCTUATION_KEYS,
	enum: ENUM_KEYS,
	supertype: SUPERTYPE_KEYS,
	list: LIST_KEYS,
	alias: ALIAS_KEYS
};

const sorted = (names: Iterable<string>): string[] => [...names].sort(compareOrdinal);

const omitted = (value: unknown): boolean =>
	value === undefined ||
	value === false ||
	(Array.isArray(value) && value.length === 0) ||
	(typeof value === 'object' && value !== null && !Array.isArray(value) && Object.keys(value).length === 0);

const WRITERS: Readonly<Record<string, Writer>> = {
	nodes: ((nodes: ReadonlyMap<string, AssembledNode>, _map: unknown, context: Context) =>
		[...nodes].sort(([a], [b]) => compareOrdinal(a, b)).map(([, node]) => writeMembers(KEYS_BY_MODEL_TYPE[node.modelType], node, context))) as Writer,
	displayUnions: ((unions: ReadonlyMap<string, unknown>) => Object.fromEntries([...unions].sort(([a], [b]) => compareOrdinal(a, b)))) as Writer,
	rawFactoryName: ((name: string, node: AssembledNode, context: Context) => (classifyFactoryEmission(node.kind, node, context) === 'emit' ? name : undefined)) as Writer,
	foldedKinds: ((nodes: readonly AssembledNode[]) => sorted(nodes.map(({ kind }) => kind))) as Writer,
	bareAccepts: ((accepts: ReadonlySet<string>) => sorted(accepts)) as Writer,
	storageNode: ((node: AssembledNode) => node.kind) as Writer,
	subtypes: ((refs: readonly NodeBackedRef[]) => sorted(refs.map((ref) => storageKindOfValue(ref)))) as Writer,
	defaultVariantSubtype: ((ref: NodeBackedRef) => storageKindOfValue(ref)) as Writer,
	delimiterPreference: ((preference: object, _owner: unknown, context: Context) => writeMembers(DELIMITER_PREFERENCE_KEYS, preference, context)) as Writer,
	open: ((slot: { readonly name: string }) => slot.name) as Writer,
	token: ((node: { readonly kind: string }) => node.kind) as Writer,
	facet: ((facet: AssembledNonterminal, _owner: unknown, context: Context) => ({ ...writeMembers(SLOT_KEYS, facet, context), optionDefaultArm: facet.optionDefaultArm })) as Writer,
	members: ((members: readonly { readonly kind: string; readonly text: string }[], node: { readonly kind: string; readonly values: readonly string[] }) => {
		const unresolved = node.values.filter((value) => !members.some((member) => member.text === value));
		if (unresolved.length > 0) throw new Error(`node model: enum '${node.kind}' has values no member resolves: ${unresolved.join(', ')}`);
		return members.map(({ kind, text }) => ({ kind, text }));
	}) as Writer,
	minimum: ((minimum: 0 | 1 | 2) => (minimum === 2 ? minimum : undefined)) as Writer,
	storageInfo: ((info: { readonly kind: string }) => info.kind) as Writer,
	parseKind: ((ref: { readonly name: string }) => ref.name) as Writer,
	canonical: ((canonical: string, value: { readonly value?: string }) => (canonical === value.value ? undefined : canonical)) as Writer,
	resolvedSeparatorArm: ((arm: string, list: { readonly kind: string }, context: Context) => armIdOf(context.kindEntries, { value: arm }, list.kind)) as Writer,
	optionDefaultArm: ((_arm: string, slot: AssembledNonterminal, context: Context) => optionDefaultOf(slot, context.kindEntries, slot.name).optionDefault) as Writer,
	slots: ((slots: readonly AssembledNonterminal[], _owner: unknown, context: Context) => slots.map((slot) => writeMembers(SLOT_KEYS, slot, context))) as Writer,
	values: ((values: readonly NodeOrTerminal[], _owner: unknown, context: Context) =>
		values.map((value) => ({ kind: isNodeRef(value) ? 'node-ref' : 'terminal', ...writeMembers(isNodeRef(value) ? NODE_REF_VALUE_KEYS : TERMINAL_VALUE_KEYS, value, context) }))) as Writer
};

function writeMembers(keys: Keys, instance: object, context: Context): Record<string, unknown> {
	const read = (key: string): unknown => {
		const value = key === 'storageInfo' ? resolveFieldStorageInfo(instance as AssembledNonterminal, context.nodeMap) : (instance as Record<string, unknown>)[key];
		const write = WRITERS[key] as ((value: unknown, owner: unknown, context: Context) => unknown) | undefined;
		return value === undefined || write === undefined ? value : write(value, instance, context);
	};
	const out: Record<string, unknown> = {};
	for (const key of keys.required) out[key] = read(key);
	for (const key of keys.optional) {
		const value = read(key);
		if (!omitted(value)) out[key] = value;
	}
	return out;
}

export function emitNodeModel(config: EmitNodeModelConfig): string {
	return printNodeModel(buildNodeModel(config.nodeMap, config.generatedIdTables));
}

export function printNodeModel(data: NodeModelRecord): string {
	return printRecordLines(data);
}

export function buildNodeModel(nodeMap: NodeMap, generatedIdTables: GeneratedIdTables): NodeModelRecord {
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const displayUnions = Object.fromEntries([...nodeMap.displayUnions].sort(([a], [b]) => compareOrdinal(a, b)));
	const unshown = [...shownAsOf(displayUnions, nodeMap.fieldAliasMap, kindEntries).keys()].filter((storage) => !nodeMap.nodes.has(storage));
	if (unshown.length > 0) throw new Error(`node model: ${unshown.join(', ')} show as a display but have no node to carry it`);
	return writeMembers(NODE_MAP_KEYS, nodeMap, { kindEntries, nodeMap }) as unknown as NodeModelRecord;
}
