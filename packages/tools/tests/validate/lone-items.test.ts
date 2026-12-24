import { createEngine } from '@sittir/common';
import { describe, expect, it } from 'vitest';
import { loadCorpusEntries } from '../../src/validate/common.ts';
import { calleeOf, GRAMMARS, outcomeOf, refusals, slotsBeside, slotsOf, type Builder, type Call, type Node, type Root } from './typed-calls.ts';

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
			if (name === undefined) continue;
			if (!nodes.has(name)) nodes.set(name, holder);
			const build = builders[calleeOf(name)];
			if (typeof build !== 'function') continue;
			const filled = slotsOf(holder);
			for (const [key, value] of filled) if (!Array.isArray(value) && !slots.has(`${name}.${key}`)) slots.set(`${name}.${key}`, { name, key, build, given: Object.fromEntries(slotsBeside(filled, key)) });
		}
	}
	return { slots, nodes };
}

const builds = (outcome: string): boolean => !outcome.startsWith('throws');

function putInto({ slots, nodes }: Corpus, what: string, item: string, form: (node: Node) => unknown): string {
	const { key, build, given } = slots.get(what)!;
	return outcomeOf(() => build({ ...given, [key]: form(nodes.get(item)!) }));
}

const typedAt = ({ slots }: Corpus, slot: string, what: string, value: string): Call => {
	const { name, key } = slots.get(slot)!;
	return { what, text: `null as never as { ${key}: ${value} } satisfies { ${key}?: T.${name}.LooseConfig['${key}'] };`, build: () => undefined };
};

function acceptedOf(grammar: string, calls: readonly Call[]): readonly string[] {
	const refused = refusals(grammar, calls);
	return calls.filter((call) => !refused.has(call)).map(({ what }) => what);
}

const KNOWN: Readonly<Record<string, readonly string[]>> = {
	go: ['ImportSpecList.importSpecListGroup: RawStringLiteralContent']
};

describe.each(GRAMMARS)('a node alone in a slot (%s)', (grammar) => {
	it('is the only item of the list an array of it builds, unless the slot takes the node itself', async () => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using engine = await createEngine(lang, { nodeStorage: 'object', verifyStructure: 'runtime' });
		const corpus = corpusOf(grammar, engine);
		const refusedAlone: Call[] = [];
		let taken = 0;
		for (const slot of corpus.slots.keys()) {
			for (const item of corpus.nodes.keys()) {
				if (!builds(putInto(corpus, slot, item, (node) => [node]))) continue;
				const alone = putInto(corpus, slot, item, (node) => node);
				if (builds(alone)) taken++;
				else refusedAlone.push(typedAt(corpus, slot, `${slot}: ${item} ${alone}`, `[T.${item}.Bound]`));
			}
		}
		expect(taken).toBeGreaterThan(0);
		expect(acceptedOf(grammar, refusedAlone)).toEqual([]);
	}, 240_000);

	it('is refused by the types where the structure check refuses it', async () => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using checking = await createEngine(lang, { nodeStorage: 'object', verifyStructure: 'runtime' });
		using trusting = await createEngine(lang, { nodeStorage: 'object', verifyStructure: 'compileTimeOnly' });
		const [checked, trusted] = [corpusOf(grammar, checking), corpusOf(grammar, trusting)];
		const refused: Call[] = [];
		for (const slot of checked.slots.keys()) {
			for (const item of checked.nodes.keys()) {
				const outcome = putInto(checked, slot, item, (node) => node);
				if (builds(outcome) || !builds(putInto(trusted, slot, item, (node) => node))) continue;
				refused.push(typedAt(checked, slot, `${slot}: ${item} ${outcome}`, `T.${item}.Bound`));
			}
		}
		expect(acceptedOf(grammar, refused).map((what) => what.split(' throws')[0])).toEqual(KNOWN[grammar] ?? []);
	}, 240_000);
});
