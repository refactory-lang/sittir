import { existsSync, readFileSync } from 'node:fs';
import { slotKindsOf } from '@semmetree/model/node-model-read';
import { storageCollapsesMultiplicity } from '../compiler/model/node-map.ts';
import type { NodeModelEntry, NodeModelNode, NodeModelRecord, NodeModelSlot, NodeModelValue } from '@semmetree/model/node-model';
import { boundNameAt, boundNameOf } from '../dsl/bind.ts';
import { groupLiftNames } from '../dsl/annotations.ts';
import { GLOBAL_WORDSET } from '../compiler/model/reserved-wordsets.ts';
import { isParserHiddenName } from '@semmetree/model/rule-patterns';
import type { Rule } from '@semmetree/model/rule';
import { CHOICE, REPEAT1, SEQ, STRING, SYMBOL, TOKEN } from '@semmetree/model/rule-types';
import { boundFieldNameOf, leadEffectsOf, type BindingEffect } from '../dsl/verbs/effects.ts';
import { parsePreferencePath } from '../dsl/primitives/preference-path.ts';
import { type OptionsConfig, readOptionsBlock } from '../dsl/wire/options-block.ts';
import { copyBaseOf } from '../dsl/automatic-variants.ts';
import { bindFacts, bindingsPath, type ModelNode, type SlotModel, VOCABULARY_DIR } from './facts.ts';
import { type ModelMount } from '@semmetree/model/node-model-portable';
import { readBindings } from './read.ts';
import { expandHeldSlots, projectLeadFacts } from './lead-facts.ts';
import { modelNode, type GrammarInput, type LayoutSlot } from './routes.ts';
import { canonicalFacts, compositionOf, type Vocabulary, readVocabulary, resolveModifiers } from './vocabulary.ts';

export type ResolvedModelNode = NodeModelNode & { readonly storageNode?: string };

export function resolvedModelNodes(entries: readonly NodeModelEntry[]): readonly ResolvedModelNode[] {
	const byKind = new Map(entries.flatMap((entry) => (entry.modelType === 'alias' ? [] : [[entry.kind, entry] as const])));
	return entries.map((entry) => {
		if (entry.modelType !== 'alias') return entry;
		const storage = byKind.get(entry.storageNode);
		if (storage === undefined) throw new Error(`node model: alias '${entry.kind}' names storage '${entry.storageNode}', which has no entry`);
		const { modelType: _alias, ...identity } = entry;
		return { ...storage, builderPath: undefined, builderPathAlternates: undefined, renamedFrom: undefined, splitFrom: undefined, variantOf: undefined, seated: undefined, rawFactoryName: undefined, coercer: undefined, ...identity };
	});
}

const nodesOf = (record: NodeModelRecord): readonly ResolvedModelNode[] => resolvedModelNodes(record.nodes);

const valuesOf = (slot: NodeModelSlot): readonly NodeModelValue[] => slot.values;

const isListStorage = (slot: NodeModelSlot): boolean => slot.multiple && !storageCollapsesMultiplicity(slot.storageInfo ?? 'verbatim');

const seatOf = (value: NodeModelValue) => (value.kind === 'node-ref' ? value.seat : undefined);

const mountsOf = (slot: NodeModelSlot): { readonly mounts?: Readonly<Record<string, ModelMount>> } => {
	const mounts = valuesOf(slot).flatMap((value) => {
		const seat = seatOf(value);
		return seat?.shape === 'arm' && seat.mount !== undefined && seat.call !== undefined
			? [[seat.kind, { mount: seat.mount, call: seat.call, ...(seat.nested === undefined ? {} : { nested: seat.nested }) }] as const]
			: [];
	});
	return mounts.length === 0 ? {} : { mounts: Object.fromEntries(mounts) };
};

const seatedOf = (slot: NodeModelSlot, shape: 'flatten' | 'tuple'): readonly string[] => valuesOf(slot).flatMap((value) => {
	const seat = seatOf(value);
	return seat?.shape === shape ? [seat.kind] : [];
});

const seatShapesOf = (slot: NodeModelSlot): { readonly flattens?: readonly string[]; readonly tuples?: readonly string[] } => {
	const flattens = seatedOf(slot, 'flatten');
	const tuples = seatedOf(slot, 'tuple');
	return { ...(flattens.length === 0 ? {} : { flattens }), ...(tuples.length === 0 ? {} : { tuples }) };
};

function contextualKeywordsOf(slot: NodeModelSlot, reserved: ReadonlySet<string>): { readonly contextualKeywords?: Readonly<Record<string, readonly string[]>> } {
	const byWord = valuesOf(slot).flatMap((value) => {
		if (value.kind !== 'node-ref') return [];
		const word = value.parseKind ?? value.name;
		const contextual = (value.relaxedKeywords ?? []).filter((text) => !reserved.has(text));
		return word === undefined || contextual.length === 0 ? [] : [[word, contextual] as const];
	});
	return byWord.length === 0 ? {} : { contextualKeywords: Object.fromEntries(byWord) };
}

function unprecedented(rule: Rule<'evaluate'>): Rule<'evaluate'> {
	switch (rule.type) {
		case 'PREC':
		case 'PREC_LEFT':
		case 'PREC_RIGHT':
		case 'PREC_DYNAMIC':
			return unprecedented(rule.content);
		default:
			return rule;
	}
}

function spelledTokens(rules: Readonly<Record<string, Rule<'evaluate'>>>, supertypes: ReadonlySet<string>): (kind: string) => readonly string[] {
	const entered = new Set<string>();
	const of = (given: Rule<'evaluate'>): readonly string[] => {
		const rule = unprecedented(given);
		switch (rule.type) {
			case STRING:
				return [rule.value];
			case SEQ:
				return rule.members.flatMap(of);
			case CHOICE: {
				const [first = [], ...rest] = rule.members.map(of);
				return first.filter((token) => rest.every((arm) => arm.includes(token)));
			}
			case TOKEN:
			case 'IMMEDIATE_TOKEN': {
				const lexed = unprecedented(rule.content);
				return lexed.type === STRING ? [lexed.value] : [];
			}
			case REPEAT1:
			case 'RESERVED':
				return of(rule.content);
			case SYMBOL:
				return isParserHiddenName(rule.name) && !supertypes.has(rule.name) ? within(rule.name) : [];
			default:
				return [];
		}
	};
	const within = (name: string): readonly string[] => {
		const rule = rules[name];
		if (rule === undefined || entered.has(name)) return [];
		entered.add(name);
		const tokens = of(rule);
		entered.delete(name);
		return tokens;
	};
	return (kind) => [...new Set(within(kind))];
}

const slotsOf = (node: ResolvedModelNode): readonly NodeModelSlot[] => ('slots' in node ? node.slots : []);

const textOf = (node: ResolvedModelNode): string | null => ('text' in node ? node.text : 'fixedLiteralText' in node ? (node.fixedLiteralText ?? null) : null);

export function slotModelOf(record: NodeModelRecord, grammar: Pick<EvaluatedGrammarFacts, 'rules' | 'supertypes'>): SlotModel {
	const spells = spelledTokens(grammar.rules ?? {}, new Set(grammar.supertypes ?? []));
	const reserved = new Set(record.reservedWordsets[GLOBAL_WORDSET] ?? []);
	const out = new Map<string, ModelNode>();
	const copyBase = copyBaseOf(Object.fromEntries(nodesOf(record).flatMap((n) => (n.splitFrom === undefined ? [] : [[n.kind, n.splitFrom] as const]))));
	const copiesIn = (n: ResolvedModelNode): readonly string[] => (n.foldedKinds ?? []).filter((kind) => copyBase(kind) !== kind && n.foldedKinds!.includes(copyBase(kind)));
	const shownByFold = new Set(nodesOf(record).flatMap(copiesIn));
	const foldedInto = new Map(nodesOf(record).flatMap((n) => (n.foldedKinds ?? []).filter((kind) => kind !== n.kind).map((kind) => [kind, n.kind] as const)));
	for (const n of nodesOf(record)) {
		out.set(n.kind, {
			kind: n.kind,
			modelType: n.modelType,
			unit: n.unit === true,
			layout: n.layout === true,
			seated: n.seated === true,
			anon: n.anon === true,
			hidden: n.hidden === true,
			clone: n.clone === true,
			defaultSubtype: 'defaultVariantSubtype' in n ? (n.defaultVariantSubtype ?? null) : null,
			slots: slotsOf(n).map((s) => ({
				name: s.name,
				propertyName: s.propertyName,
				required: s.required,
				multiple: isListStorage(s),
				...(s.minimum === undefined ? {} : { minimum: s.minimum }),
				storage: s.storageInfo ?? 'verbatim',
				kinds: slotKindsOf(s),
				terminals: valuesOf(s).flatMap((v) => (v.kind === 'terminal' && v.value !== undefined ? [v.value] : [])),
				...contextualKeywordsOf(s, reserved),
				...(valuesOf(s).length > 0 && valuesOf(s).every((v) => v.kind === 'terminal' && v.value !== undefined) ? { fixedTokens: true as const } : {}),
				...(s.registered !== undefined ? { registered: true as const } : {}),
				...(s.valueSource === true ? { valueSource: true as const } : {}),
				...mountsOf(s),
				...seatShapesOf(s),
				...(s.chain === undefined ? {} : { chain: s.chain })
			})),
			subtypes: 'subtypes' in n ? n.subtypes : n.foldedKinds === undefined || n.foldedKinds.includes(n.kind) ? [] : n.foldedKinds.filter((kind) => !copiesIn(n).includes(kind)),
			elementKinds: n.modelType === 'list' ? slotsOf(n).filter((s) => s.multiple).flatMap(slotKindsOf) : [],
			enumMembers: 'members' in n ? n.members : [],
			text: textOf(n),
			pattern: 'pattern' in n ? (n.pattern ?? null) : null,
			variantOf: n.variantOf ?? null,
			splitFrom: n.splitFrom ?? null,
			aliasStorage: n.storageNode ?? null,
			interiorPart: 'interiorPart' in n ? (n.interiorPart ?? null) : null,
			textLeavesThrough: n.textLeavesThrough ?? [],
			...(foldedInto.has(n.kind) ? { foldedInto: foldedInto.get(n.kind)! } : {}),
			...(n.standsBesideSource === true ? { standsBesideSource: true as const } : {}),
			shownAs: [...new Set([...(n.shownAs ?? []), ...(shownByFold.has(n.kind) ? [n.splitFrom!] : [])])],
			spells: spells(n.kind),
			...('templateLayout' in n && n.templateLayout !== undefined ? { templateLayout: n.templateLayout } : {}),
			...('spelledFields' in n && n.spelledFields !== undefined ? { spelledFields: n.spelledFields } : {}),
			...(n.modelType === 'list' ? { list: { trailing: n.trailingDelimiter, ...(n.separator === undefined ? {} : { separator: n.separator }), ...(n.singleElementNeedsTrailing === true ? { singleElementNeedsTrailing: true as const } : {}), ...(n.singleElementNoTrailingKinds === undefined ? {} : { singleElementNoTrailingKinds: n.singleElementNoTrailingKinds }) } } : {})
		});
	}
	return out;
}

export function renamedFromOf(record: NodeModelRecord): Record<string, string> {
	return Object.fromEntries(nodesOf(record).flatMap((n) => (n.renamedFrom === undefined ? [] : [[n.kind, n.renamedFrom]])));
}

export function layoutSlots(options: OptionsConfig, kinds: ReadonlySet<string>): LayoutSlot[] {
	return readOptionsBlock(options, kinds).labels.flatMap(({ address }): LayoutSlot[] => {
		const [owner, slot, ...rest] = parsePreferencePath(address);
		if (rest.length > 0 || slot?.kind !== 'fieldName') return [];
		if (owner?.kind === 'wildcard') return [{ kind: null, slot: slot.name }];
		return owner?.kind === 'name' ? [{ kind: owner.name, slot: slot.name }] : [];
	});
}

export interface EvaluatedGrammarFacts {
	readonly rules?: Readonly<Record<string, Rule<'evaluate'>>>;
	readonly supertypes?: readonly string[];
	readonly bindingEffects?: readonly BindingEffect[];
	readonly textTokens?: readonly string[];
	readonly options?: OptionsConfig;
}

export async function grammarInput(
	grammar: string,
	raw: EvaluatedGrammarFacts,
	record: NodeModelRecord,
	scmPath: string = bindingsPath(grammar),
	vocabulary?: Vocabulary
): Promise<GrammarInput | undefined> {
	if (!existsSync(scmPath)) return undefined;
	const model = slotModelOf(record, raw);
	const effects = raw.bindingEffects ?? [];
	const folds = new Set(effects.flatMap((effect) => (effect.kind === 'merge' ? [effect.name] : [])));
	const aliases = effects.flatMap((effect) => (effect.kind === 'alias' && !folds.has(effect.to) ? [effect] : []));
	const renamedFrom = renamedFromOf(record);
	const nameOf = boundNameOf(renamedFrom, aliases);
	const known = (vocabulary ?? (await readVocabulary(VOCABULARY_DIR))).composedAs(compositionOf(grammar));
	const fieldNameOf = boundFieldNameOf(
		effects.filter((effect) => effect.kind === 'segment'),
		{ rules: raw.rules ?? {}, supertypes: raw.supertypes ?? [] }
	);
	const storageOf = (kind: string): string => {
		const node = modelNode(model, nameOf(kind));
		const storage = node?.aliasStorage ?? node?.kind;
		return storage === undefined ? kind : (renamedFrom[storage] ?? storage);
	};
	const facts = bindFacts(
		await readBindings(readFileSync(scmPath, 'utf8')),
		nameOf,
		known,
		(owner, field) => fieldNameOf(storageOf(owner), field),
		boundNameAt(nameOf, aliases, groupLiftNames(raw.rules ?? {}))
	);
	return {
		grammar,
		bindings: resolveModifiers(
			canonicalFacts(
				projectLeadFacts(expandHeldSlots(facts, model), leadEffectsOf(effects), model, known),
				known,
				model
			),
			known,
			model
		),
		model,
		textTokens: new Set(raw.textTokens ?? []),
		layoutSlots: layoutSlots(raw.options ?? {}, new Set(model.keys())),
		vocabulary: known
	};
}
