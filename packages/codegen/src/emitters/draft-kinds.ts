import { asciiJson } from '../util/generated-source.ts';
import type { KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import type { CommentSides } from '@semmetree/model/join-seams';
import type { InnerSideCtx } from '../compiler/model/trivia.ts';
import { kindIdRef } from './kind-discriminant.ts';
import { triviaPositionsOf } from './node-members.ts';
import type { ViewedKinds } from './viewed-kinds.ts';

export interface DraftGroupKey {
	readonly name: string;
	readonly slot: string;
	readonly group: string;
}

export interface DraftItems {
	readonly slot: string;
	readonly wrapper?: string;
}

export interface DraftFacts {
	readonly lone: readonly [itemsSlot: string, side: 'leading' | 'trailing'] | undefined;
	readonly many: readonly string[];
	readonly units: readonly string[];
	readonly texts: readonly string[];
	readonly counts: readonly string[];
	readonly crosses: readonly (readonly [slot: string, others: readonly string[]])[];
	readonly branch: { readonly slots: readonly string[]; readonly required: readonly string[] } | undefined;
	readonly settings: readonly { readonly option: string; readonly storageKey: string; readonly check: (value: string) => string }[];
	readonly wrappers: readonly (readonly [slot: string, wrapper: string])[];
	readonly keys: readonly DraftGroupKey[];
	readonly lists: readonly (readonly [slot: string, list: string])[];
	readonly listed: readonly string[];
	readonly items: DraftItems | undefined;
	readonly check: string | undefined;
}

export interface DraftHop {
	readonly wrapper: string;
	readonly content: string;
}

export interface DraftKindSource {
	readonly kind: string;
	readonly build: string;
	readonly facts: DraftFacts;
}

interface DraftFunction {
	readonly name: string;
	readonly params: readonly (readonly [name: string, type: string])[];
	readonly returns: string;
	readonly answer: (source: DraftKindSource) => string | undefined;
	readonly otherwise?: string;
}

const kindIdLiteral = ({ id, member }: KindEnumEntry): string => `${id} /* ${member} */`;

const KIND = ['kind', 'number'] as const;
const SLOT = ['slot', 'string'] as const;
const ON_SLOT = '(slot: string) => void';

const answering = (value: string | undefined): string | undefined => (value === undefined ? undefined : `return ${value};`);

function answerBySlot(entries: readonly (readonly [slot: string, value: string])[], otherwise: string): string | undefined {
	const byValue = Map.groupBy(entries, ([, value]) => value);
	const arms = [...byValue].map(([value, held]) => `${[...new Set(held.map(([slot]) => slot))].map((slot) => `slot === ${asciiJson(slot)}`).join(' || ')} ? ${value} : `);
	return arms.length === 0 ? undefined : `return ${arms.join('')}${otherwise};`;
}

const answerIfOneOf = (slots: readonly string[]): string | undefined => (slots.length === 0 ? undefined : `return ${[...new Set(slots)].map((slot) => `slot === ${asciiJson(slot)}`).join(' || ')};`);

const callingEach = (fn: string, slots: readonly string[]): string => slots.map((slot) => `${fn}(${asciiJson(slot)});`).join(' ');

const DRAFT_FUNCTIONS: readonly DraftFunction[] = [
	{ name: 'fromSlots', params: [KIND, ['slots', 'Readonly<Record<string, unknown>>'], ['options', 'object']], returns: 'unknown', answer: ({ build }) => answering(build), otherwise: 'undefined' },
	{ name: 'hasDraft', params: [KIND], returns: 'boolean', answer: () => answering('true'), otherwise: 'false' },
	{ name: 'isRepeated', params: [KIND, SLOT], returns: 'boolean', answer: ({ facts }) => answerIfOneOf(facts.many), otherwise: 'false' },
	{ name: 'holdsUnits', params: [KIND, SLOT], returns: 'boolean', answer: ({ facts }) => answerIfOneOf(facts.units), otherwise: 'false' },
	{ name: 'holdsText', params: [KIND, SLOT], returns: 'boolean', answer: ({ facts }) => answerIfOneOf(facts.texts), otherwise: 'false' },
	{ name: 'restaged', params: [KIND, ['again', ON_SLOT]], returns: 'void', answer: ({ facts: { texts, counts } }) => (texts.length + counts.length === 0 ? undefined : `${callingEach('again', [...texts, ...counts])} return;`) },
	{ name: 'wrapperAt', params: [KIND, SLOT], returns: 'number | undefined', answer: ({ facts }) => answerBySlot([...facts.wrappers, ...facts.keys.map(({ name, group }) => [name, group] as const)], 'undefined'), otherwise: 'undefined' },
	{ name: 'groupAt', params: [KIND, SLOT], returns: 'string | undefined', answer: ({ facts }) => answerBySlot(facts.keys.map(({ name, slot }) => [name, asciiJson(slot)]), 'undefined'), otherwise: 'undefined' },
	{ name: 'listAt', params: [KIND, SLOT], returns: 'number | undefined', answer: ({ facts }) => answerBySlot(facts.lists, 'undefined'), otherwise: 'undefined' },
	{ name: 'readsAsList', params: [KIND, SLOT], returns: 'boolean', answer: ({ facts }) => answerIfOneOf(facts.listed), otherwise: 'false' },
	{ name: 'clearCrossed', params: [KIND, SLOT, ['clear', ON_SLOT]], returns: 'void', answer: ({ facts: { crosses } }) => (crosses.length === 0 ? undefined : `${crosses.map(([slot, others]) => `if (slot === ${asciiJson(slot)}) { ${callingEach('clear', others)} }`).join(' ')} return;`) },
	{ name: 'clearBranch', params: [KIND, SLOT, ['clear', ON_SLOT]], returns: 'void', answer: ({ facts: { branch } }) => (branch === undefined ? undefined : `if (${branch.required.map((slot) => `slot === ${asciiJson(slot)}`).join(' || ')}) { ${callingEach('clear', branch.slots)} } return;`) },
	{ name: 'branchSlots', params: [KIND], returns: 'readonly string[]', answer: ({ facts: { branch } }) => answering(branch === undefined ? undefined : asciiJson(branch.slots)), otherwise: '[]' },
	{ name: 'settingKey', params: [KIND, SLOT], returns: 'string | undefined', answer: ({ facts }) => answerBySlot(facts.settings.map(({ option, storageKey }) => [option, asciiJson(storageKey)]), 'undefined'), otherwise: 'undefined' },
	{ name: 'checkSetting', params: [KIND, SLOT, ['value', 'unknown']], returns: 'void', answer: ({ facts: { settings } }) => (settings.length === 0 ? undefined : `${settings.map(({ option, check }) => `if (slot === ${asciiJson(option)}) { ${check('value')} }`).join(' ')} return;`) },
	{ name: 'itemsSlot', params: [KIND], returns: 'string | undefined', answer: ({ facts: { items } }) => answering(items === undefined ? undefined : asciiJson(items.slot)), otherwise: 'undefined' },
	{ name: 'itemWrapper', params: [KIND], returns: 'ListViewWrapper | undefined', answer: ({ facts: { items } }) => answering(items?.wrapper), otherwise: 'undefined' },
	{ name: 'loneDelimiter', params: [KIND], returns: "readonly [itemsSlot: string, side: 'leading' | 'trailing'] | undefined", answer: ({ facts: { lone } }) => answering(lone === undefined ? undefined : asciiJson(lone)), otherwise: 'undefined' },
	{ name: 'shownNames', params: [KIND], returns: 'readonly string[]', answer: ({ facts: { keys, settings } }) => (keys.length + settings.length === 0 ? undefined : answering(asciiJson([...keys.map(({ name }) => name), ...settings.map(({ option }) => option)]))), otherwise: '[]' },
	{ name: 'checkDraft', params: [KIND, ['node', 'Readonly<Record<string, () => unknown>>'], ['handle', 'EngineHandle']], returns: 'void', answer: ({ facts: { check } }) => (check === undefined ? undefined : `${check}; return;`) }
];

function functionLines({ name, params, returns, answer, otherwise }: DraftFunction, kinds: readonly DraftKindSource[]): string[] {
	const answers = Map.groupBy(kinds.flatMap((source) => {
		const text = answer(source);
		return text === undefined ? [] : [{ kind: source.kind, text }];
	}), ({ text }) => text);
	const texts = [...answers.keys()].join('\n');
	const read = (parameter: string): boolean => (parameter === KIND[0] ? answers.size > 0 : new RegExp(`\\b${parameter}\\b`).test(texts));
	const signature = params.map(([parameter, type]) => `${read(parameter) ? '' : '_'}${parameter}: ${type}`).join(', ');
	const cases = [...answers].flatMap(([text, sources]) => [...sources.map(({ kind }) => `    case ${kind}:`), `      ${text}`]);
	return [
		`export function ${name}(${signature}): ${returns} {`,
		...(cases.length === 0 ? [] : ['  switch (kind) {', ...cases, '  }']),
		...(otherwise === undefined ? [] : [`  return ${otherwise};`]),
		'}',
		''
	];
}

export class DraftKindTable {
	readonly #kinds = new Map<string, DraftKindSource>();
	readonly #contents = new Map<string, string>();
	readonly #chains: (readonly [slot: string, hops: readonly DraftHop[]])[] = [];
	readonly #texts = new Map<number, string>();

	add({ kind, build, facts }: DraftKindSource): void {
		const key = kind.replace(/ as const$/, '');
		if (this.#kinds.has(key)) throw new Error(`two builders stage ${key}, so its draft kind has no one builder`);
		this.#kinds.set(key, { kind: key, build, facts });
	}

	addChain(slot: string, hops: readonly DraftHop[]): void {
		for (const { wrapper, content } of hops) {
			const known = this.#contents.get(wrapper);
			if (known !== undefined && known !== content) throw new Error(`${wrapper} wraps what it holds in '${known}' and in '${content}', so a draft has no one way through it`);
			this.#contents.set(wrapper, content);
		}
		this.#chains.push([slot, hops]);
	}

	addLeaf(entry: KindEnumEntry, text: string): void {
		if (this.#texts.has(entry.id)) throw new Error(`two builders make a leaf of ${entry.member}, so its text has no one check`);
		this.#texts.set(entry.id, `    case ${kindIdLiteral(entry)}:\n      return ${text};`);
	}

	lines(kindEntries: readonly KindEnumEntry[]): string[] {
		this.#refuseBrokenChains();
		const kinds = [...this.#kinds.values()];
		const ids = new Map(kindEntries.map((entry) => [kindIdRef(entry), entry]));
		const spelled = (line: string): string =>
			line.replace(/\bTSKindId\.\w+/g, (ref) => {
				const entry = ids.get(ref);
				return entry === undefined ? ref : kindIdLiteral(entry);
			});
		return [...[...DRAFT_FUNCTIONS.flatMap((fn) => functionLines(fn, kinds)), ...this.#contentLines()].map(spelled), ...this.#leafTextLines()];
	}

	#refuseBrokenChains(): void {
		for (const [slot, hops] of this.#chains) {
			for (const [at, { wrapper, content }] of hops.entries()) {
				const facts = this.#kinds.get(wrapper)?.facts;
				if (facts?.many.includes(content) === true) break;
				const next = facts?.wrappers.find(([held]) => held === content)?.[1];
				if (next !== hops[at + 1]?.wrapper) throw new Error(`${slot} goes through ${hops.map((hop) => hop.wrapper).join(', ')}, but '${content}' of ${wrapper} goes on to ${next ?? 'its content'}`);
			}
		}
	}

	#contentLines(): string[] {
		const wrappers = Map.groupBy(this.#contents, ([, content]) => content);
		return [
			`export function contentSlot(${wrappers.size === 0 ? '_' : ''}kind: number): string | undefined {`,
			...(wrappers.size === 0 ? [] : ['  switch (kind) {', ...[...wrappers].flatMap(([content, held]) => [...held.map(([kind]) => `    case ${kind}:`), `      return ${asciiJson(content)};`]), '  }']),
			'  return undefined;',
			'}',
			''
		];
	}

	#leafTextLines(): string[] {
		if (this.#texts.size === 0) return ['export function leafText(_kind: number, _text: string): string | undefined {', '  return undefined;', '}'];
		return ['export function leafText(kind: number, text: string): string | undefined {', '  switch (kind) {', ...this.#texts.values(), '  }', '  return undefined;', '}'];
	}
}

export function triviaInteriorLines({ nodes, leaves }: ViewedKinds, ctx: InnerSideCtx): string[] {
	const interior = [...nodes.filter(({ node }) => triviaPositionsOf(node.kind, ctx) === undefined), ...leaves.filter((leaf) => leaf.interior)].map(({ entry }) => entry);
	if (interior.length === 0) return ['export function triviaInterior(_kind: number): boolean {', '  return false;', '}'];
	return [
		'export function triviaInterior(kind: number): boolean {',
		'  switch (kind) {',
		...interior.map((entry) => `    case ${kindIdLiteral(entry)}:`),
		'      return true;',
		'  }',
		'  return false;',
		'}'
	];
}

export function refusedCommentsLines(commentSides: ReadonlyMap<string, CommentSides>, unprinted: ReadonlySet<string>, kindEntries: readonly KindEnumEntry[]): string[] {
	const answers = new Map<string, Record<keyof CommentSides, string>>();
	const listOf = (kinds: ReadonlySet<string>): string => `[${kindEntries.filter(({ kind }) => kinds.has(kind) && !unprinted.has(kind)).toSorted((a, b) => a.id - b.id).map(kindIdLiteral).join(', ')}]`;
	for (const entry of kindEntries) {
		const sides = commentSides.get(entry.kind) ?? commentSides.get(entry.symbolName ?? entry.kind);
		if (sides !== undefined && sides.leading.size + sides.trailing.size > 0) answers.set(kindIdLiteral(entry), { leading: listOf(sides.leading), trailing: listOf(sides.trailing) });
	}
	if (answers.size === 0) return ["export function refusedComments(_kind: number, _side: 'leading' | 'trailing'): readonly number[] {", '  return [];', '}'];
	const alike = Map.groupBy(answers, ([, { leading, trailing }]) => `${leading}|${trailing}`);
	const sided = [...answers.values()].some(({ leading, trailing }) => leading !== trailing);
	return [
		`export function refusedComments(kind: number, ${sided ? 'side' : '_side'}: 'leading' | 'trailing'): readonly number[] {`,
		'  switch (kind) {',
		...[...alike.values()].flatMap((held) => {
			const { leading, trailing } = held[0]![1];
			return [...held.map(([kind]) => `    case ${kind}:`), `      return ${leading === trailing ? leading : `side === 'leading' ? ${leading} : ${trailing}`};`];
		}),
		'  }',
		'  return [];',
		'}'
	];
}
