import { createEngine } from '@semmetree/common';
import { ERROR_KIND_ID } from '@semmetree/model/error-kind';
import { describe, expect, it } from 'vitest';
import { loadCorpusEntries } from '../../src/validate/common.ts';
import { calleeOf, GRAMMARS, isNode, outcomeOf, refusals, slotsBeside, slotsOf, takenSlots, type Builder, type Call, type Node, type Root } from './typed-calls.ts';

interface Filled {
	readonly name: string;
	readonly key: string;
	readonly build: Builder;
	readonly given: Readonly<Record<string, unknown>>;
}

interface Engine {
	readonly build: unknown;
	readonly kinds: unknown;
	readonly parse: (source: string) => unknown;
}

interface Corpus {
	readonly slots: ReadonlyMap<string, Filled>;
	readonly nodes: ReadonlyMap<string, Node>;
}

function corpusOf(grammar: string, engine: Engine): Corpus {
	const names = new Map(Object.entries(engine.kinds as Record<string, number>).map(([name, kind]) => [kind, name]));
	const builders = engine.build as Record<string, Builder | undefined>;
	const slots = new Map<string, Filled>();
	const nodes = new Map<string, Node>();
	for (const entry of loadCorpusEntries(grammar)) {
		const root = engine.parse(entry.source) as Root;
		for (const holder of [root, ...root.$query().$descendants]) {
			const name = names.get(holder.$type);
			if (name === undefined || holder.$type === ERROR_KIND_ID) continue;
			if (!nodes.has(name)) nodes.set(name, holder);
			const build = builders[calleeOf(name)];
			if (typeof build !== 'function') continue;
			const filled = slotsOf(holder);
			for (const [key, value] of filled) if (!Array.isArray(value) && !slots.has(`${name}.${key}`)) slots.set(`${name}.${key}`, { name, key, build, given: Object.fromEntries(takenSlots(build, slotsBeside(filled, key), key)) });
		}
	}
	return { slots, nodes };
}

const builds = (outcome: string): boolean => !outcome.startsWith('throws');

function putInto({ slots, nodes }: Corpus, what: string, item: string, form: (node: Node) => unknown): string {
	const { key, build, given } = slots.get(what)!;
	return outcomeOf(() => build({ ...given, [key]: form(nodes.get(item)!) }));
}

interface Offer {
	readonly slot: string;
	readonly what: string;
	readonly value: string;
}

/** The offers the slots' types take. Each slot is asked about all its offers at once, and pair by pair only where it takes one. */
function takenByTypes(grammar: string, { slots }: Corpus, offers: readonly Offer[]): readonly string[] {
	const slotType = (slot: string): string => `At<T.${slots.get(slot)!.name}.LooseConfig, '${slots.get(slot)!.key}'>`;
	const refusesAll = (what: string, slot: string, values: readonly string[]): Call => ({ what, text: `null as never as Taken<${values.join(' | ')}, ${slotType(slot)}> satisfies never;`, build: () => undefined });
	const perSlot = [...Map.groupBy(offers, ({ slot }) => slot)].map(([slot, own]) => refusesAll(slot, slot, own.map(({ value }) => value)));
	const taking = new Set([...refusals(grammar, perSlot)].map(({ what }) => what));
	const single = offers.filter(({ slot }) => taking.has(slot)).map(({ slot, what, value }) => refusesAll(what, slot, [value]));
	return single.length === 0 ? [] : [...refusals(grammar, single)].map(({ what }) => what);
}

/** Slots that take the item itself, but only in a narrower form than the one offered: a go result without parentheses is a parameter declaration without names, so one with names stands only in the list an array builds. */
const TAKEN_NARROWER: { readonly [Grammar in (typeof GRAMMARS)[number]]?: readonly string[] } = {
	go: ['FunctionDeclaration', 'MethodDeclaration', 'FunctionType', 'FuncLiteral', 'MethodElem'].map((name) => `${name}.results: ParameterDeclaration`)
};

/** Slots a kind's config type has and its builder fills itself, so the builder's own input type refuses what the config type takes: python's `string` builds its start and end from `prefix` and the quote, and C#'s raw strings and interpolations write as many quotes and braces as their content asks for. */
const FILLED_BY_BUILDER: { readonly [Grammar in (typeof GRAMMARS)[number]]?: readonly string[] } = {
	python: ['String.stringStart: StringStart', 'String.stringEnd: StringEnd'],
	csharp: [
		'Interpolation.interpolationOpenBrace: InterpolationOpenBrace',
		'Interpolation.interpolationCloseBrace: InterpolationCloseBrace',
		'RawStringLiteral.rawStringStart: RawStringStart',
		'RawStringLiteral.rawStringEnd: RawStringEnd',
		'InterpolatedStringExpressionRaw.interpolationStartQuote: InterpolationStartQuote',
		'InterpolatedStringExpressionRaw.interpolationEndQuote: InterpolationEndQuote'
	]
};

describe.each(GRAMMARS)('a node alone in a slot (%s)', (grammar) => {
	it('is the only item of the list an array of it builds, unless the slot takes the node itself', async () => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using engine = await createEngine(lang, { nodeStorage: 'object', verifyStructure: 'runtime' });
		const corpus = corpusOf(grammar, engine);
		const refusedAlone: Offer[] = [];
		let taken = 0;
		for (const slot of corpus.slots.keys()) {
			for (const item of corpus.nodes.keys()) {
				if (!builds(putInto(corpus, slot, item, (node) => [node]))) continue;
				const alone = putInto(corpus, slot, item, (node) => node);
				if (builds(alone)) taken++;
				else refusedAlone.push({ slot, what: `${slot}: ${item} ${alone}`, value: `[T.${item}.Bound]` });
			}
		}
		expect(taken).toBeGreaterThan(0);
		expect(takenByTypes(grammar, corpus, refusedAlone).map((what) => what.split(' throws: ')[0])).toEqual(TAKEN_NARROWER[grammar] ?? []);
	}, 240_000);

	it('is refused by the types where the structure check refuses it', async () => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using checking = await createEngine(lang, { nodeStorage: 'object', verifyStructure: 'runtime' });
		using trusting = await createEngine(lang, { nodeStorage: 'object', verifyStructure: 'compileTimeOnly' });
		const [checked, trusted] = [corpusOf(grammar, checking), corpusOf(grammar, trusting)];
		const refused: Offer[] = [];
		for (const slot of checked.slots.keys()) {
			for (const item of checked.nodes.keys()) {
				const outcome = putInto(checked, slot, item, (node) => node);
				if (builds(outcome) || !builds(putInto(trusted, slot, item, (node) => node))) continue;
				refused.push({ slot, what: `${slot}: ${item} ${outcome}`, value: `T.${item}.Bound` });
			}
		}
		expect(takenByTypes(grammar, checked, refused).map((what) => what.split(' throws: ')[0])).toEqual(FILLED_BY_BUILDER[grammar] ?? []);
	}, 240_000);
});

/** The node, and what it holds when it has one filled slot. */
function withContent(node: Node): readonly Node[] {
	const slots = slotsOf(node);
	return slots.length === 1 && isNode(slots[0]![1]) ? [node, slots[0]![1]] : [node];
}

describe.each(GRAMMARS)('a list builder given one of its items alone, or what the item holds (%s)', (grammar) => {
	it('takes it by type wherever its config takes an array of it', async () => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using engine = await createEngine(lang, { nodeStorage: 'object', verifyStructure: 'runtime' });
		const names = new Map(Object.entries(engine.kinds as unknown as Record<string, number>).map(([name, kind]) => [kind, name]));
		const builders = engine.build as unknown as Record<string, Builder | undefined>;
		const pairs = new Map<string, readonly [alone: Call, config: Call]>();
		const call = (what: string, text: string): Call => ({ what, text, build: () => undefined });
		for (const entry of loadCorpusEntries(grammar)) {
			const root = engine.parse(entry.source) as unknown as Root;
			for (const holder of [root, ...root.$query().$descendants]) {
				const name = names.get(holder.$type);
				const slots = slotsOf(holder);
				if (name === undefined || slots.length !== 1 || !Array.isArray(slots[0]![1])) continue;
				const build = builders[calleeOf(name)];
				if (typeof build !== 'function') continue;
				const [key, items] = slots[0]!;
				for (const item of (items as readonly unknown[]).filter(isNode).flatMap(withContent)) {
					const given = names.get(item.$type);
					const what = `${calleeOf(name)}(<${given}>)`;
					if (given === undefined || pairs.has(what) || !builds(outcomeOf(() => build(item as never)))) continue;
					const node = `null as never as T.${given}.Bound`;
					pairs.set(what, [call(what, `build.${calleeOf(name)}(${node});`), call(what, `build.${calleeOf(name)}({ ${key}: [${node}] });`)]);
				}
			}
		}
		const refused = refusals(grammar, [...pairs.values()].flat());
		const inConfig = [...pairs.values()].filter(([, config]) => !refused.has(config));
		expect(inConfig.length).toBeGreaterThan(0);
		expect(inConfig.filter(([alone]) => refused.has(alone)).map(([{ what }]) => what)).toEqual([]);
	}, 240_000);
});
