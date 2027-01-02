import { isParserHiddenName } from '@semmetree/model/rule-patterns';
import { textCheckAccepts, type TextKindCheck } from '@semmetree/model/from';
import type { NodeMap } from '../compiler/types.ts';
import type { InnerSideCtx } from '../compiler/model/trivia.ts';
import type { KindRefInput } from './inputs/guards.ts';
import type { CoerceHelper, CoerceHelperItem, CoerceItem, CoercerCall, FixedText, ItemFunctionInput, LeadFunctionInput, LexedFunctionInput, ListCall, ListTestInput, NumberFunctionInput, PatternText, RefusedText, ScalarResult, SlotFunctionInput, SpellingPattern, StoredSlot, TaggedCall, TaggedFunctionInput, TaggedResult, TextResult } from './inputs/coerce.ts';
import { AbstractAssembledCompound, AssembledList, hasOptionalElements, isFoldedCopy, isMultiple, isNamelessCopy, storageNodeOf, type AssembledNonterminal } from '../compiler/model/node-map.ts';
import { armsOf, heldContentSlot, nodePlacementsAt, slotResolverKinds, type ResolvedArms } from '../compiler/model/from.ts';
import { bareTextTables, keywordAliasContent, listViewTarget, rankedTextChecks, textTakersAt } from '../compiler/model/bare-text.ts';
import { resolveFieldStorageInfo } from '../compiler/model/field-storage.ts';
import { classifyFactoryShape, registeredSlots, soleSlotFacts } from '../compiler/model/shared.ts';
import { findKindEntry, hasCatalogEntry, kindNamesById, type KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import { onlyNodeKind } from '../compiler/model/wrapper-chain.ts';
import { slotKindNames } from '../compiler/model/slot-kinds.ts';
import { siblingLeads, type TriviaSibling } from '../compiler/model/spelled-trivia.ts';
import { nameTextOf } from '../compiler/model/name-text.ts';
import { builtFromText, type BuiltFromText } from './built-from-text.ts';
import { kindIdRef, kindRefOf } from './kind-discriminant.ts';
import { groupedTextGuard, numericLeafFacts } from './interior.ts';
import { takenKeywordEntries, wordMakerOf, wordSiteOf } from './factories.ts';
import { emptyArrayIsAbsent, fixedTextEntryOf, isWrapChildrenKind, kindEnumSpelledEntries, kindEnumTextEntries, scalarLeafKinds, shadowedTextIdPairs, slotStoredIds, storedIdsOf } from './shared.ts';
import { placerAt } from './place.ts';
import { storedElementType } from './types.ts';
import { printTypeExpression } from './type-expression.ts';
import type { RefusedWords, Refusal } from '@semmetree/model/portable-table';
import { asciiJson } from '../util/generated-source.ts';
import { quoteKey } from '../util/identifier-shape.ts';
import { escapeRegexLiteral } from '../util/word-matcher.ts';

export type Words = RefusedWords['words'];

interface TextRule {
	readonly check: TextKindCheck;
	readonly becomes: TextResult | { readonly lexed: string };
}

const REFUSED: RefusedText = { result: 'refused' };

const inFront = (kind: string): string => kind.replace(/^_+/, '').replace(/[^\w]/g, '_');

export const storedSlotOf = (slot: AssembledNonterminal, owner: string): StoredSlot => ({ owner, key: slot.storageKey, many: isMultiple(slot) });

export class SlotFunctions {
	readonly #ctx: InnerSideCtx;
	readonly #nodeMap: NodeMap;
	readonly #kindEntries: readonly KindEnumEntry[];
	readonly #ranked: readonly TextKindCheck[];
	readonly #texts: ReadonlyMap<string, BuiltFromText>;
	readonly #keywordBranches: ReturnType<typeof bareTextTables>['keywordBranches'];
	readonly #stringCapable: ReadonlySet<string>;
	readonly #entryById: ReadonlyMap<number, KindEnumEntry>;
	readonly #entryByRef: ReadonlyMap<string, KindEnumEntry>;
	readonly #numbers: ReturnType<typeof numericLeafFacts>;
	readonly #booleanIds: readonly number[];
	readonly #booleans: readonly [whenTrue: KindRefInput, whenFalse: KindRefInput] | undefined;
	readonly #slots = new Map<string, SlotFunctionInput>();
	readonly #stated = new Map<string, string>();
	readonly #tagged = new Map<string, TaggedFunctionInput>();
	readonly #items = new Map<string, ItemFunctionInput>();
	readonly #listTests = new Map<string, ListTestInput>();
	readonly #lexed = new Map<string, LexedFunctionInput>();
	readonly #spellings: SpellingPattern[] = [];
	readonly #leads: LeadFunctionInput[] = [];
	readonly #leadNames = new Map<string, string>();
	readonly #leading: ReadonlyMap<AssembledNonterminal, { readonly kind: string; readonly siblings: readonly TriviaSibling[] }>;
	readonly #words = new Map<string, Words>();
	readonly #names = new Set<string>();
	readonly #withoutCoercer = new Map<string, string>();

	constructor(ctx: InnerSideCtx, kindEntries: readonly KindEnumEntry[]) {
		const { nodeMap } = ctx;
		this.#ctx = ctx;
		this.#nodeMap = nodeMap;
		this.#kindEntries = kindEntries;
		this.#ranked = rankedTextChecks(nodeMap, kindEntries);
		for (const { kind } of this.#ranked) {
			if (findKindEntry(kindEntries, kind)?.lexicalRank === undefined) throw new Error(`from: text kind '${kind}' has no lexical rank in the catalog`);
		}
		this.#texts = new Map(builtFromText(nodeMap, kindEntries).map((entry) => [entry.kind, entry]));
		const { keywordBranches, stringCapable } = bareTextTables(nodeMap);
		this.#keywordBranches = keywordBranches;
		this.#stringCapable = new Set(stringCapable.filter((kind) => !isFoldedCopy(nodeMap.nodes.get(kind)!)));
		this.#entryById = new Map(kindEntries.map((entry) => [entry.id, entry]));
		this.#entryByRef = new Map(kindEntries.map((entry) => [kindIdRef(entry), entry]));
		this.#numbers = numericLeafFacts(nodeMap);
		this.#leading = new Map(
			[...nodeMap.nodes.values()].flatMap((node) => {
				const nodeStorage = storageNodeOf(node);
				if (node.fromFunctionName === undefined || !(nodeStorage instanceof AbstractAssembledCompound) || nodeStorage.fullForm === undefined) return [];
				const slot = soleSlotFacts(node, nodeMap)?.slot;
				const siblings = slot === undefined ? [] : siblingLeads(nodeMap, node);
				return siblings.length === 0 ? [] : [[slot!, { kind: node.kind, siblings }] as const];
			})
		);
		const scalars = scalarLeafKinds(nodeMap).boolean;
		const [whenTrue, whenFalse] = scalars === undefined ? [] : [findKindEntry(kindEntries, scalars.trueKind), findKindEntry(kindEntries, scalars.falseKind)];
		this.#booleanIds = [whenTrue, whenFalse].flatMap((entry) => entry?.id ?? []);
		this.#booleans = whenTrue === undefined || whenFalse === undefined ? undefined : [kindRefOf(whenTrue), kindRefOf(whenFalse)];
	}

	get nodeMap(): NodeMap {
		return this.#nodeMap;
	}

	get words(): readonly Words[] {
		return [...this.#words.values()];
	}

	get functions(): readonly CoerceItem[] {
		const slots = [...this.#slots.values()];
		const literals = slots.some(({ number, bigint }) => number === 'literal' || bigint === 'literal') ? this.#numberFunction() : undefined;
		const numbers = literals === undefined ? [] : [literals];
		return [...numbers, ...this.#lexed.values(), ...this.#spellings, ...this.#leads, ...this.#listTests.values(), ...slots, ...this.#taggedFunctions(), ...this.#items.values()];
	}

	#taggedFunctions(): readonly TaggedFunctionInput[] {
		const bySize = [...this.#tagged.values()].map((input) => ({ input, cases: new Set(input.cases.map((entry) => asciiJson(entry))) })).sort((a, b) => a.cases.size - b.cases.size);
		const handingOver = new Map(
			bySize.map(({ input, cases }, i) => {
				const rest = bySize.slice(0, i).findLast((smaller) => smaller.cases.size > 1 && smaller.cases.size < cases.size && [...smaller.cases].every((entry) => cases.has(entry)));
				return [input.name, rest === undefined ? input : { ...input, cases: input.cases.filter((entry) => !rest.cases.has(asciiJson(entry))), rest: { name: rest.input.name, namesSlot: rest.input.namesSlot } }] as const;
			})
		);
		return [...this.#tagged.values()].map(({ name }) => handingOver.get(name)!);
	}

	get withoutCoercer(): ReadonlyMap<string, string> {
		return this.#withoutCoercer;
	}

	slot(slot: AssembledNonterminal, owner?: string, wrapsLone = false): SlotFunctionInput {
		const { nodeMap } = this.#ctx;
		const storage = resolveFieldStorageInfo(slot, nodeMap);
		const enumerated = storage.kind === 'kindEnum' || storage.kind === 'mixedEnum' ? storage : undefined;
		const enumOnly = enumerated?.kind === 'kindEnum';
		const arms = armsOf(slot, nodeMap);
		const kinds = [...arms.leafKinds, ...arms.branchKinds];
		const members = kindEnumTextEntries(slot, nodeMap, this.#kindEntries);
		const refusedMembers = new Map(shadowedTextIdPairs(slot, nodeMap, this.#kindEntries).map(([text, id]) => [text, this.#ref(id)] as const));
		const keywords = takenKeywordEntries(slot, nodeMap, this.#kindEntries);
		const spelled = enumOnly ? (enumerated.spelled === true ? kindEnumSpelledEntries(slot, nodeMap, this.#kindEntries) : []) : keywords;
		const place = placerAt(slot, nodeMap);
		const placements = nodePlacementsAt(slot, nodeMap);
		const words = kinds.length === 1 && arms.leafKinds.length === 0 ? undefined : wordSiteOf(slot, nodeMap, this.#kindEntries);
		const stored = slotStoredIds(slot, nodeMap, this.#kindEntries);
		const placedIds = this.#storedByKindId(placements.map(({ kind }) => kind)).filter((id) => !stored.includes(id));
		const ids = [...stored, ...placedIds].sort((a, b) => a - b);
		const branch = kinds.length === 1 ? arms.branchKinds[0] : undefined;
		const onlyBranch = arms.branchKinds.length === 1 ? arms.branchKinds[0]! : undefined;
		const target = onlyBranch ?? (arms.defaultArm !== undefined && arms.branchKinds.includes(arms.defaultArm) ? arms.defaultArm : undefined);
		const elsewhere: ScalarResult = kinds.length === 1 && branch === undefined ? 'refused' : (this.#callOf(target) ?? 'refused');
		const taken = this.#takenAt(slot);
		const number: ScalarResult = branch !== undefined || this.#numbers.length === 0 ? elsewhere : this.#numbers.some(([kind]) => taken.has(kind)) ? 'literal' : 'refused';
		const boolean: ScalarResult = branch !== undefined || this.#booleans === undefined ? elsewhere : this.#booleanIds.some((id) => ids.includes(id)) ? 'kindId' : 'refused';
		const leads = this.#leadsAt(slot);
		const { fixed, patterns, text } = this.#textsOf(slot, arms, { spelled, refusedMembers, words, enumOnly });
		return this.#shared(slot, owner, {
			absent: enumerated === undefined || (isMultiple(slot) && hasOptionalElements(slot)) ? 'given' : 'undefined',
			emptyIsAbsent: emptyArrayIsAbsent(slot, this.#ctx, this.#kindEntries),
			nodes: !enumOnly,
			...(place === undefined ? {} : { place }),
			...(wrapsLone && branch !== undefined && this.#hasCoercer(branch) ? { lone: { member: kindRefOf(findKindEntry(this.#kindEntries, branch)!), coercer: this.#coercerOf(branch)! } } : {}),
			ids: enumOnly ? [] : ids.map((id) => this.#ref(id)),
			idsPlaced: placedIds.length > 0,
			number: enumOnly ? 'given' : number,
			bigint: enumOnly ? 'refused' : number,
			boolean,
			...(boolean === 'kindId' ? { booleans: this.#booleans! } : {}),
			...(leads === undefined ? {} : { leads }),
			fixed,
			patterns,
			text,
			...this.#taggedOf(taken, words),
			...(onlyBranch === undefined || this.#coercerOf(onlyBranch) === undefined ? {} : { config: this.#taggedResult(onlyBranch, undefined) }),
			...this.#listOf(target, slot),
			takes: kinds.length > 0 && !enumOnly ? [...new Set(slotKindNames(slot).map((kind) => this.#sourceOf(kind)))].join(', ') : members.length > 0 ? `one of ${[...new Set(members.map((member) => (spelled.length > 0 ? asciiJson(member.text) : member.discriminant.replace(/^TSKindId\b/, 'kinds'))))].join(', ')}` : 'text'
		});
	}

	listTest(slot: AssembledNonterminal): string | undefined {
		const lists = [...this.#takenAt(slot)]
			.flatMap((kind) => {
				const node = this.#nodeMap.nodes.get(kind);
				return node === undefined || listViewTarget(node, this.#nodeMap) === undefined ? [] : (findKindEntry(this.#kindEntries, kind)?.id ?? []);
			})
			.sort((a, b) => a - b);
		if (lists.length === 0) return undefined;
		const sharing = asciiJson(lists);
		const shared = this.#listTests.get(sharing) ?? { kind: 'listTest', name: this.#name(`_takesList${this.#listTests.size}`), lists: lists.map((id) => this.#ref(id)) };
		this.#listTests.set(sharing, shared);
		return shared.name;
	}

	element(list: string, wrapper: string | undefined, slot: AssembledNonterminal, resolves: boolean, fills: StoredSlot): string | undefined {
		const held = resolves ? this.slot(slot, wrapper === undefined ? fills.owner : this.#nodeMap.nodes.get(wrapper)!.typeName).name : undefined;
		if (wrapper === undefined || !this.#hasCoercer(wrapper)) return held;
		const input = {
			kind: 'itemFunction' as const,
			wrapper: kindRefOf(findKindEntry(this.#kindEntries, wrapper)!),
			coercer: this.#nodeMap.nodes.get(wrapper)!.fromFunctionName!,
			...(slotResolverKinds(slot, this.#nodeMap).branchKinds.length === 0 ? {} : { key: slot.propertyName }),
			...(held === undefined ? {} : { slot: held })
		};
		const sharing = asciiJson(input);
		const shared = this.#items.get(sharing) ?? { ...input, fills, name: this.#name(`_item_${inFront(list)}`) };
		this.#items.set(sharing, shared);
		return shared.name;
	}

	withOptions(kind: string, value: string, options: string): string {
		const call = this.#callOf(kind);
		if (call === undefined) throw new Error(`slot functions: '${kind}' takes the options of its holder and has no coercer`);
		const { coercer, key } = call;
		return key === undefined ? `${coercer}(${value} as never, ${options})` : `${coercer}((_isConfig(${value}) || Array.isArray(${value}) ? ${value} : { ${quoteKey(key)}: ${value} }) as never, ${options})`;
	}

	helpers(named: ReadonlySet<string>): { readonly items: readonly CoerceHelperItem[]; readonly references: readonly string[] } {
		const functions = this.functions;
		const slots = functions.filter((item) => item.kind === 'slotFunction');
		const tagged = functions.filter((item) => item.kind === 'taggedFunction');
		const results = [...tagged.flatMap(({ cases }) => cases.map(({ becomes }) => becomes)), ...slots.flatMap(({ config }) => config ?? [])];
		const verifies = slots.some(({ fixed }) => fixed.some(({ refusedVerifying }) => refusedVerifying !== undefined));
		const refusingReads = (['_isWrapperConfigOrRefuse', '_isOwnConfigOrRefuse'] as const).filter((name) => named.has(name));
		const refusesKeys = refusingReads.length > 0 || named.has('_refuseUndeclaredKey');
		const used = new Set<CoerceHelper>([
			...(slots.length > 0 || named.has('_refuse') ? ['_refuse' as const] : []),
			...(verifies || slots.some(({ fixed }) => fixed.some(({ becomes }) => becomes?.result === 'refused' && becomes.member !== undefined)) ? ['_member' as const] : []),
			...(verifies ? ['_memberVerified' as const] : []),
			...(this.#words.size === 0 ? [] : ['_word' as const]),
			...(results.some(({ result }) => result === 'text' || result === 'textOrConfig') ? ['_text' as const] : []),
			...(results.some(({ result }) => result === 'constant') ? ['_constant' as const] : []),
			...(slots.some(({ list }) => list?.unwraps === true) ? ['_only' as const] : []),
			...(this.#leads.length === 0 ? [] : ['_led' as const]),
			...(named.has('_each') ? ['_each' as const] : []),
			...(named.has('_hasItems') ? ['_hasItems' as const] : []),
			...(named.has('_isConfig') || refusingReads.length > 0 || functions.some((item) => item.kind === 'itemFunction') ? ['_isConfig' as const] : []),
			...(refusesKeys ? ['_refuseUndeclaredKey' as const] : []),
			...refusingReads
		]);
		return {
			items: [...used].map((name) => ({ kind: 'coerceHelper', name })),
			references: [
				'F',
				'TSKindId',
				'isNodeValue',
				'describeValue',
				...(functions.some((item) => (item.kind === 'slotFunction' || item.kind === 'itemFunction') && item.fills !== undefined) ? ['Admit', 'T'] : []),
				...(verifies ? ['currentHandle'] : []),
				...(refusingReads.length > 0 ? ['isWrapperConfig'] : []),
				...(refusesKeys ? ['configFieldOr'] : []),
				...(functions.some((item) => item.kind === 'itemFunction') ? ['isNodeOfKind'] : []),
				...(functions.some((item) => item.kind === 'numberFunction') ? ['numberRefusal'] : [])
			]
		};
	}

	lexed(kind: string): string {
		const held = this.#lexed.get(kind);
		if (held !== undefined) return held.name;
		const entry = this.#texts.get(kind);
		if (entry?.form !== 'interior') throw new Error(`slot functions: '${kind}' is built from no interior`);
		const registered = new Set(registeredSlots(storageNodeOf(entry.node)).map((slot) => slot.propertyName));
		const read = entry.interior.slots.map(({ name, propertyName, flag }) => ({ group: name, property: propertyName, flag: flag === true }));
		const slots = read.filter(({ property }) => !registered.has(property));
		const shared = groupedTextGuard(entry.node);
		const input: LexedFunctionInput = {
			kind: 'lexedFunction',
			name: this.#name(`_lexed_${inFront(kind)}`),
			pattern: shared === undefined ? { name: this.#name(`_pattern_${inFront(kind)}`), source: entry.interior.regex, flags: 'su' } : { constant: shared.constName },
			builder: entry.node.rawFactoryName!,
			slots,
			options: read.filter(({ property }) => registered.has(property)),
			direct: classifyFactoryShape(entry.node, this.#nodeMap) === 'direct'
		};
		this.#lexed.set(kind, input);
		return input.name;
	}

	spelling(kind: string, open: readonly string[], close: readonly string[]): string {
		const anyOf = (texts: readonly string[]) => texts.map(escapeRegexLiteral).join('|');
		const name = this.#name(`_spelling_${inFront(kind)}`);
		this.#spellings.push({ kind: 'spellingPattern', pattern: { name, source: `^(?<open>${anyOf(open)})(?<interior>.*?)(?<close>${anyOf(close)})$`, flags: 'su' } });
		return name;
	}

	#leadsAt(slot: AssembledNonterminal): string | undefined {
		const owner = this.#leading.get(slot);
		if (owner === undefined) return undefined;
		const { kind, siblings } = owner;
		const held = this.#leadNames.get(kind);
		if (held !== undefined) return held;
		const name = this.#name(`_lead_${inFront(kind)}`);
		this.#leadNames.set(kind, name);
		this.#leads.push({ kind: 'leadFunction', name, leads: siblings.map(({ lead, builder }) => ({ pattern: { name: this.#name(`_pattern_${inFront(kind)}_lead`), source: lead.source, flags: lead.flags }, builder })) });
		return name;
	}

	#takenAt(slot: AssembledNonterminal): ReadonlySet<string> {
		const { leafKinds, branchKinds } = armsOf(slot, this.#nodeMap);
		return new Set([...leafKinds, ...branchKinds, ...nodePlacementsAt(slot, this.#nodeMap).map(({ kind }) => kind)]);
	}

	#ref(id: number): KindRefInput {
		const entry = this.#entryById.get(id);
		return entry === undefined ? { id } : kindRefOf(entry);
	}

	#entryOf(discriminant: string): KindEnumEntry {
		const entry = this.#entryByRef.get(discriminant);
		if (entry === undefined) throw new Error(`slot functions: ${discriminant} is no kind of the catalog`);
		return entry;
	}

	#name(wanted: string): string {
		let name = wanted;
		for (let i = 1; this.#names.has(name); i++) name = `${wanted}${i}`;
		this.#names.add(name);
		return name;
	}

	#shared(slot: AssembledNonterminal, owner: string | undefined, input: Omit<SlotFunctionInput, 'kind' | 'name' | 'fills'>): SlotFunctionInput {
		const key = asciiJson(input);
		const held = this.#slots.get(key);
		if (held !== undefined) return held;
		const kind = onlyNodeKind(slot);
		const node = kind === undefined ? undefined : this.#nodeMap.nodes.get(kind);
		const named = node !== undefined && !isNamelessCopy(node);
		const numbered = [...this.#slots.values()].filter(({ name }) => /^_resolve\d+$/.test(name)).length;
		const result: SlotFunctionInput = { kind: 'slotFunction', name: this.#name(named ? `_resolve_${inFront(this.#sourceOf(kind!))}` : `_resolve${numbered}`), ...(owner === undefined ? {} : { fills: storedSlotOf(slot, owner) }), ...input };
		this.#slots.set(key, result);
		this.#stated.set(result.name, this.storedText(slot));
		return result;
	}

	states(name: string, slot: AssembledNonterminal): boolean {
		return this.#stated.get(name) === this.storedText(slot);
	}

	storedText(slot: AssembledNonterminal): string {
		return printTypeExpression(storedElementType(slot, this.#nodeMap, this.#kindEntries));
	}

	#sourceOf(kind: string): string {
		const source = this.#nodeMap.nodes.get(kind)?.splitFrom;
		return source === undefined || !isParserHiddenName(kind) ? kind : this.#sourceOf(source);
	}

	#hasCoercer(kind: string): boolean {
		return this.#nodeMap.nodes.get(kind)?.coercer !== undefined;
	}

	#coercerOf(kind: string): string | undefined {
		const node = this.#nodeMap.nodes.get(kind);
		if (node === undefined) return undefined;
		if (node.coercer !== undefined) return node.coercer;
		const storage = storageNodeOf(node);
		if (node.rawFactoryName === undefined || !hasCatalogEntry(this.#kindEntries, kind) || !('slots' in storage) || registeredSlots(storage).length === 0) return undefined;
		const name = `_coerceTo${node.typeName}`;
		this.#withoutCoercer.set(kind, name);
		return name;
	}

	#callOf(kind: string | undefined): CoercerCall | undefined {
		const coercer = kind === undefined ? undefined : this.#coercerOf(kind);
		if (coercer === undefined) return undefined;
		const node = this.#nodeMap.nodes.get(kind!)!;
		const content = !this.#hasCoercer(kind!) || isFoldedCopy(node) || nameTextOf(node, this.#nodeMap) !== undefined ? undefined : heldContentSlot(node, this.#nodeMap);
		return content === undefined ? { coercer } : { coercer, key: content.propertyName };
	}

	#listOf(kind: string | undefined, slot: AssembledNonterminal): { readonly list?: ListCall } {
		const node = kind === undefined ? undefined : this.#nodeMap.nodes.get(kind);
		if (node === undefined || !isWrapChildrenKind(kind!, node, this.#nodeMap, this.#kindEntries)) return {};
		if (!this.#hasCoercer(kind!)) throw new Error(`slot functions: '${kind}' takes a list and has no coercer`);
		const single = !(storageNodeOf(node) instanceof AssembledList) && soleSlotFacts(node, this.#nodeMap)?.multiple !== true;
		const takes = this.listTest(slot);
		return { list: { coercer: node.fromFunctionName!, unwraps: !single, ...(takes === undefined ? {} : { takes }) } };
	}

	#storedByKindId(kinds: readonly string[]): readonly number[] {
		return storedIdsOf(
			kinds.filter((kind) => storageNodeOf(this.#nodeMap.nodes.get(kind))?.storage === 'kindId'),
			this.#nodeMap,
			this.#kindEntries
		);
	}

	#wordsOf(words: ReadonlyMap<string, Refusal>): number {
		const list = [...words].sort(([a], [b]) => (a < b ? -1 : 1));
		const key = asciiJson(list);
		if (!this.#words.has(key)) this.#words.set(key, list);
		return [...this.#words.keys()].indexOf(key);
	}

	#builtFrom(kind: string, words: ReadonlyMap<string, Refusal> | undefined): TextRule['becomes'] {
		const entry = this.#texts.get(kind)!;
		switch (entry.form) {
			case 'fixed':
				return { result: 'id', member: kindRefOf(findKindEntry(this.#kindEntries, kind)!) };
			case 'interior':
				return { lexed: this.lexed(kind) };
			case 'affixed':
				return { result: 'coerced', call: this.#callOf(kind)! };
			case 'stored': {
				const maker = words === undefined ? undefined : wordMakerOf(entry.node, this.#nodeMap);
				return maker === undefined ? { result: 'built', builder: entry.node.rawFactoryName!, argument: 'text' } : { result: 'built', builder: maker, argument: 'text', words: this.#wordsOf(words!) };
			}
		}
	}

	#keywordBranch(kind: string): TextResult {
		const node = this.#nodeMap.nodes.get(kind)!;
		const aliased = keywordAliasContent(node, this.#nodeMap);
		const row = aliased === undefined ? undefined : fixedTextEntryOf(aliased.ref, this.#nodeMap, this.#kindEntries)?.row;
		if (aliased !== undefined && row === undefined) throw new Error(`slot functions: alias '${kind}' over keyword '${aliased.text}' has no kind catalog row to build it from`);
		return { result: 'built', builder: node.rawFactoryName!, argument: row === undefined ? 'none' : { member: kindRefOf(row) } };
	}

	#textsOf(
		slot: AssembledNonterminal,
		arms: ResolvedArms,
		facts: {
			readonly spelled: readonly { readonly text: string; readonly discriminant: string }[];
			readonly refusedMembers: ReadonlyMap<string, KindRefInput>;
			readonly words: ReadonlyMap<string, Refusal> | undefined;
			readonly enumOnly: boolean;
		}
	): Pick<SlotFunctionInput, 'fixed' | 'patterns' | 'text'> {
		const { spelled, refusedMembers, words } = facts;
		const { leafKinds, branchKinds, defaultArm } = arms;
		const kinds = [...leafKinds, ...branchKinds];
		const rules: TextRule[] = [];
		const later: TextRule[] = [];
		let text: TextResult = REFUSED;
		let keywordTexts: readonly { readonly kind: string; readonly text: string }[] = [];
		if (facts.enumOnly) text = REFUSED;
		else if (kinds.length === 0) text = { result: 'given' };
		else if (kinds.length === 1) {
			const [kind] = kinds as [string];
			const entry = this.#texts.get(kind);
			if (branchKinds.length === 1) {
				const call = this.#callOf(kind);
				text = call === undefined ? { result: 'given' } : { result: 'coerced', call };
			} else if (entry === undefined) text = { result: 'given' };
			else {
				const becomes = this.#builtFrom(kind, words);
				const check = this.#ranked.find((candidate) => candidate.kind === kind);
				if ('lexed' in becomes || entry.form === 'fixed') rules.push({ check: check!, becomes });
				else text = becomes;
			}
		} else {
			for (const check of this.#ranked) {
				if (kinds.includes(check.kind)) rules.push({ check, becomes: this.#builtFrom(check.kind, words) });
				else {
					const envelope = kinds.find((kind) => {
						const node = this.#nodeMap.nodes.get(kind);
						return node !== undefined && !isFoldedCopy(node) && node.textLeavesThrough.includes(check.kind) && this.#hasCoercer(kind);
					});
					if (envelope !== undefined) rules.push({ check, becomes: { result: 'coerced', call: this.#callOf(envelope)! } });
				}
			}
			keywordTexts = this.#keywordBranches.filter(({ kind }) => branchKinds.includes(kind));
			const capable = branchKinds.filter((kind) => this.#stringCapable.has(kind));
			const target = capable.length === 1 && branchKinds.length === 1 ? capable[0] : defaultArm !== undefined && capable.includes(defaultArm) ? defaultArm : undefined;
			const call = this.#callOf(target);
			if (call !== undefined) text = { result: 'coerced', call };
			else if (target === undefined) {
				const taker = rules.length === 0 && keywordTexts.length === 0 ? this.#wholeNameTaker(slot) : undefined;
				if (taker === undefined) later.push(...this.#rulesByTaker(slot));
				else text = { result: 'coerced', call: taker };
			}
		}
		const outcomeOf = (candidate: string): { readonly rule?: TextRule; readonly becomes: TextRule['becomes'] } => {
			const spelling = spelled.find((entry) => entry.text === candidate);
			if (spelling !== undefined) return { becomes: { result: 'id', member: kindRefOf(this.#entryOf(spelling.discriminant)) } };
			const rule = rules.find(({ check }) => textCheckAccepts(check, candidate));
			if (rule !== undefined) return { rule, becomes: rule.becomes };
			const keyword = keywordTexts.find((entry) => entry.text === candidate);
			if (keyword !== undefined) return { becomes: this.#keywordBranch(keyword.kind) };
			if (text.result !== 'refused') return { becomes: text };
			const after = later.find(({ check }) => textCheckAccepts(check, candidate));
			return after === undefined ? { becomes: REFUSED } : { rule: after, becomes: after.becomes };
		};
		const candidates = new Set([...spelled.map((entry) => entry.text), ...[...rules, ...later].flatMap(({ check }) => check.values ?? []), ...keywordTexts.map((entry) => entry.text), ...refusedMembers.keys()]);
		const fixed: FixedText[] = [...candidates].flatMap((candidate): FixedText[] => {
			const { rule, becomes } = outcomeOf(candidate);
			const refusedWord = 'result' in becomes && becomes.result === 'built' && becomes.words !== undefined && typeof words?.get(candidate) === 'string';
			const refused = refusedWord || ('result' in becomes && becomes.result === 'refused');
			const member = refusedMembers.get(candidate);
			if (refused && member !== undefined) return [{ text: candidate, becomes: { result: 'refused', member } }];
			if (refused) return !refusedWord && later.some(({ check, becomes: after }) => after !== REFUSED && check.pattern?.test(candidate) === true) ? [{ text: candidate, becomes: REFUSED }] : [];
			const own = (rule !== undefined && rule.check.values === undefined) || 'lexed' in becomes || becomes === text ? {} : { becomes };
			if (member !== undefined) return [{ text: candidate, ...own, refusedVerifying: member }];
			return 'becomes' in own ? [{ text: candidate, ...own }] : [];
		});
		const ordered = [...rules, ...later];
		const reaching = text === REFUSED ? ordered.slice(0, ordered.findLastIndex(({ check, becomes }) => check.values === undefined && becomes !== REFUSED) + 1) : ordered;
		const patterns = reaching.flatMap(({ check, becomes }): PatternText[] => {
			if (check.values !== undefined) return [];
			if ('lexed' in becomes) return [becomes];
			const entry = this.#texts.get(check.kind)!;
			return [{ pattern: entry.form === 'stored' ? { constant: entry.guard.constName } : { lexed: this.lexed(check.kind) }, becomes }];
		});
		return { fixed, patterns, text };
	}

	#textTakers(slot: AssembledNonterminal): ReturnType<typeof textTakersAt> {
		return textTakersAt(slot, this.#ranked.map(({ kind }) => kind), this.#nodeMap);
	}

	#wholeNameTaker(slot: AssembledNonterminal): CoercerCall | undefined {
		const [only, ...others] = this.#textTakers(slot);
		const taker = only?.taker === undefined || others.length > 0 ? undefined : this.#nodeMap.nodes.get(only.taker);
		return taker !== undefined && nameTextOf(taker, this.#nodeMap)?.alone === 'the name' ? this.#callOf(taker.kind) : undefined;
	}

	#rulesByTaker(slot: AssembledNonterminal): readonly TextRule[] {
		const takers = new Map(this.#textTakers(slot).map(({ leaf, taker }) => [leaf, taker]));
		return this.#ranked.flatMap((check): readonly TextRule[] => {
			if (!takers.has(check.kind)) return [];
			const call = this.#callOf(takers.get(check.kind));
			return [{ check, becomes: call === undefined ? REFUSED : { result: 'coerced', call } }];
		});
	}

	#taggedResult(kind: string, words: ReadonlyMap<string, Refusal> | undefined): TaggedResult {
		const entry = this.#hasCoercer(kind) ? this.#texts.get(kind) : undefined;
		const coercer = this.#coercerOf(kind)!;
		switch (entry?.form) {
			case undefined:
				return { result: 'coerced', coercer };
			case 'fixed':
				return { result: 'constant', member: kindRefOf(findKindEntry(this.#kindEntries, kind)!), text: storageNodeOf(entry.node).text! };
			case 'interior':
				return { result: 'textOrConfig', text: { lexed: this.lexed(kind) }, coercer };
			case 'affixed':
				return { result: 'textOrConfig', text: this.#callOf(kind)!, coercer };
			case 'stored': {
				const maker = words === undefined ? undefined : wordMakerOf(entry.node, this.#nodeMap);
				return maker === undefined ? { result: 'text', builder: entry.node.rawFactoryName! } : { result: 'text', builder: maker, words: this.#wordsOf(words!) };
			}
		}
	}

	#taggedOf(taken: ReadonlySet<string>, words: ReadonlyMap<string, Refusal> | undefined): { readonly tagged?: TaggedCall } {
		const cases = kindNamesById(this.#kindEntries).flatMap(([id, name]) => (taken.has(name) && this.#coercerOf(name) !== undefined ? [{ member: this.#ref(id), becomes: this.#taggedResult(name, words) }] : []));
		if (cases.length === 0) return {};
		const key = asciiJson(cases);
		const held = this.#tagged.get(key);
		const input: TaggedFunctionInput = held ?? { kind: 'taggedFunction', name: this.#name(`_tagged${this.#tagged.size}`), namesSlot: cases.some(({ becomes }) => becomes.result !== 'coerced'), cases };
		this.#tagged.set(key, input);
		return { tagged: { name: input.name, namesSlot: input.namesSlot } };
	}

	#zero(): Pick<NumberFunctionInput, 'zero'> {
		const numeric = new Set(this.#numbers.map(([kind]) => kind));
		const besideNumbers = new Set([...this.#nodeMap.nodes.values()].flatMap((node) => storageNodeOf(node).slots).flatMap((slot) => {
			const { leafKinds } = slotResolverKinds(slot, this.#nodeMap);
			return leafKinds.some((kind) => numeric.has(kind)) ? leafKinds : [];
		}));
		const check = this.#ranked.find((candidate) => besideNumbers.has(candidate.kind) && textCheckAccepts(candidate, '0'));
		const entry = check === undefined || numeric.has(check.kind) ? undefined : this.#texts.get(check.kind);
		switch (entry?.form) {
			case 'fixed':
				return { zero: { member: kindRefOf(findKindEntry(this.#kindEntries, entry.kind)!) } };
			case 'stored':
				return { zero: { builder: entry.node.rawFactoryName! } };
			default:
				return {};
		}
	}

	#numberFunction(): NumberFunctionInput | undefined {
		if (this.#numbers.length === 0) return undefined;
		return {
			kind: 'numberFunction',
			...this.#zero(),
			literals: this.#numbers.flatMap(([kind, integer, signed]): NumberFunctionInput['literals'] => {
				const entry = this.#texts.get(kind);
				if (entry?.form === 'interior') return [{ build: { lexed: this.lexed(kind) }, integer, signed }];
				return entry?.form === 'stored' ? [{ build: { pattern: entry.guard.constName, builder: entry.node.rawFactoryName! }, integer, signed }] : [];
			})
		};
	}
}
