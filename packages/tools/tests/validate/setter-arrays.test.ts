import { createEngine } from '@semmetree/common';
import { describe, expect, it } from 'vitest';
import { loadCorpusEntries } from '../../src/validate/common.ts';
import { calleeOf, GRAMMARS, isNode, itemsWithin, outcomeOf, refusals, slotsBeside, slotsOf, typedSlot, written, type Builder, type Call, type Node, type Root } from './typed-calls.ts';

interface ArrayCase {
	readonly builder: Call;
	readonly setter: Call;
	readonly strict: Call | undefined;
	readonly ofAnyLength: { readonly builder: Call; readonly setter: Call };
	readonly expected: () => string;
}

const heldAt = (node: unknown, slot: string): unknown => (node as Readonly<Record<string, () => unknown>>)[slot]!();

function madeKind(withArray: () => unknown, key: string, names: ReadonlyMap<number, string>): string | undefined {
	try {
		const made = heldAt(withArray(), key);
		return isNode(made) ? names.get(made.$type) : undefined;
	} catch {
		return undefined;
	}
}

interface Engine {
	readonly build: unknown;
	readonly kinds: unknown;
	readonly parse: (source: string) => unknown;
}

function casesOf(grammar: string, engine: Engine): ReadonlyMap<string, ArrayCase> {
	const names = new Map(Object.entries(engine.kinds as unknown as Record<string, number>).map(([name, kind]) => [kind, name]));
	const builders = engine.build as unknown as Record<string, Builder | undefined>;
	const cases = new Map<string, ArrayCase>();
	for (const entry of loadCorpusEntries(grammar)) {
		const root = engine.parse(entry.source) as unknown as Root;
		for (const holder of [root, ...root.$query().$descendants]) {
			const name = names.get(holder.$type);
			const build = name === undefined ? undefined : builders[calleeOf(name)];
			if (name === undefined || typeof build !== 'function') continue;
			const filled = slotsOf(holder);
			for (const [key, value] of filled) {
				const items = itemsWithin(value);
				if (items === undefined) continue;
				const held = names.get((value as Node).$type);
				const what = `${name}.${key}: ${held}`;
				if (cases.has(what)) continue;
				const slots = slotsBeside(filled, key);
				const given = Object.fromEntries(slots);
				const array = `[${items.map((item) => `null as never as T.${names.get(item.$type)}.Bound`).join(', ')}]`;
				const many = `null as never as readonly (${[...new Set(items.map((item) => `T.${names.get(item.$type)}.Bound`))].join(' | ')})[]`;
				const beside = slots.flatMap(([other]) => (other === key ? [] : [typedSlot(name, other)]));
				const calling = (given: string, build: ArrayCase['builder']['build'], set: ArrayCase['setter']['build']) => ({
					builder: { what, text: `build.${calleeOf(name)}({ ${[...beside, `${key}: ${given}`].join(', ')} });`, build },
					setter: { what, text: `(null as never as T.${name}.Bound).$with.${key}(${given});`, build: set }
				});
				const withArray = (): unknown => build({ ...given, [key]: items });
				const made = madeKind(withArray, key, names);
				cases.set(what, {
					...calling(array, withArray, () => ((build(given) as Node).$with![key] as Builder)(items)),
					ofAnyLength: calling(many, () => undefined, () => undefined),
					strict: made === undefined ? undefined : { what, text: `[${array}] satisfies T.${made}.BuildArgs;`, build: () => undefined },
					expected: () => outcomeOf(made === held ? () => build(given) : withArray)
				});
			}
		}
	}
	return cases;
}

interface Replaced {
	readonly setter: Call;
	readonly items: string;
	readonly held: () => string;
}

const textOf = (items: readonly Node[]): string => items.map((item) => written(String(item))).join(' ');

/** The items `value` holds, where they read `text`, or else those of its one item: a default kind that writes text of its own wraps what it was given. */
function givenWithin(value: unknown, text: string): readonly Node[] {
	const items = itemsWithin(value) ?? [];
	const inner = items.length === 1 && textOf(items) !== text ? itemsWithin(items[0]) : undefined;
	return inner === undefined ? items : givenWithin(items[0], text);
}

/** Every slot that holds a list, set to the items the same slot holds in a second parse of the source. */
function replacedIn(grammar: string, engine: Engine): ReadonlyMap<string, Replaced> {
	const names = new Map(Object.entries(engine.kinds as Record<string, number>).map(([name, kind]) => [kind, name]));
	const cases = new Map<string, Replaced>();
	for (const { source } of loadCorpusEntries(grammar)) {
		const [holders, others] = [engine.parse(source) as Root, engine.parse(source) as Root].map((root): readonly Node[] => [root, ...root.$query().$descendants]);
		for (const [index, holder] of holders!.entries()) {
			const name = names.get(holder.$type);
			if (name === undefined) continue;
			for (const [key, value] of slotsOf(holder)) {
				if (itemsWithin(value) === undefined) continue;
				const what = `${name}.${key}: ${names.get((value as Node).$type)}`;
				if (cases.has(what)) continue;
				const items = itemsWithin(heldAt(others![index], key))!;
				cases.set(what, {
					setter: { what, text: `(null as never as T.${name}.Bound).$with.${key}([${items.map((item) => `null as never as T.${names.get(item.$type)}.Bound`).join(', ')}]);`, build: () => (holder.$with![key] as Builder)(items) },
					items: textOf(items),
					held: () => outcomeOf(() => textOf(givenWithin(heldAt((holder.$with![key] as Builder)(items), key), textOf(items))))
				});
			}
		}
	}
	return cases;
}

describe.each(GRAMMARS)('an array of the items a slot holds in a list (%s)', (grammar) => {
	it('is taken by a setter where a builder takes it when its type does not say how long it is', async () => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using engine = await createEngine(lang, { nodeStorage: 'object' });
		const calls = [...casesOf(grammar, engine).values()].map(({ ofAnyLength }) => ofAnyLength);
		const refused = refusals(grammar, calls.flatMap(({ builder, setter }) => [builder, setter]));
		const taken = calls.filter(({ builder }) => !refused.has(builder));
		expect(taken.length).toBeGreaterThan(0);
		expect(taken.filter(({ setter }) => refused.has(setter)).map(({ setter: { what } }) => what)).toEqual([]);
		expect(calls.filter(({ builder, setter }) => refused.has(builder) && !refused.has(setter)).map(({ builder: { what } }) => what)).toEqual([]);
	}, 240_000);

	it('is taken by a setter where a builder takes it and nowhere else, and changes nothing where the slot already holds that list', async () => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using objects = await createEngine(lang, { nodeStorage: 'object', verifyStructure: 'runtime' });
		using arena = await createEngine(lang, { nodeStorage: 'arena', verifyStructure: 'runtime' });
		const [cases, inArena] = [casesOf(grammar, objects), casesOf(grammar, arena)];
		const refused = refusals(grammar, [...cases.values()].flatMap(({ builder, setter, strict }) => [builder, setter, ...(strict === undefined ? [] : [strict])]));
		const compared = [...cases].filter(([, { builder }]) => !refused.has(builder));
		expect(compared.length).toBeGreaterThan(0);
		expect([...cases].filter(([, { builder, setter }]) => refused.has(builder) && !refused.has(setter)).map(([what]) => what)).toEqual([]);
		expect(
			compared.flatMap(([what, inObjects]) => {
				if (refused.has(inObjects.setter)) return inObjects.strict !== undefined && refused.has(inObjects.strict) ? [] : [`${what}: the setter's types refuse it`];
				return ([['object', inObjects], ['arena', inArena.get(what)!]] as const).flatMap(([storage, { setter, expected }]) => {
					const [set, wanted] = [outcomeOf(setter.build), expected()];
					return set === wanted ? [] : [`${what} (${storage}): the setter writes ${JSON.stringify(set)}, not ${JSON.stringify(wanted)}`];
				});
			})
		).toEqual([]);
	}, 240_000);

	it('is taken by a setter in nodes the slot does not hold yet, where its types take it', async () => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using objects = await createEngine(lang, { nodeStorage: 'object', verifyStructure: 'runtime' });
		using arena = await createEngine(lang, { nodeStorage: 'arena', verifyStructure: 'runtime' });
		const [cases, inArena] = [replacedIn(grammar, objects), replacedIn(grammar, arena)];
		const refused = refusals(grammar, [...cases.values()].map(({ setter }) => setter));
		const taken = [...cases].filter(([, { setter }]) => !refused.has(setter));
		expect(taken.length).toBeGreaterThan(0);
		expect(
			taken.flatMap(([what, inObjects]) =>
				([['object', inObjects], ['arena', inArena.get(what)!]] as const).flatMap(([storage, { held, items }]) => {
					const now = held();
					return now === items.replace(/\s+/g, '') ? [] : [`${what} (${storage}): holds ${JSON.stringify(now)}, not ${JSON.stringify(items)}`];
				})
			)
		).toEqual([]);
	}, 240_000);
});

interface AloneCase {
	readonly grammar: (typeof GRAMMARS)[number];
	readonly source: string;
	readonly holder: string;
	readonly slot: string;
	readonly given: string;
	readonly holds: string;
	readonly writes: string;
}

const ALONE: readonly AloneCase[] = [
	{ grammar: 'python', source: 'try:\n  a\nexcept b:\n  c\nd\n', holder: 'ExceptClause', slot: 'exception', given: 'Identifier', holds: 'ExceptClauseExceptionNamed', writes: 'except d: c' },
	{ grammar: 'typescript', source: "type A = import('a', { with: { b: 'c' } });\ntype B = import('a', { with: { d: 'e' } });", holder: 'ImportType', slot: 'attributes', given: 'ImportAttributeElements', holds: 'ImportTypeAttributes', writes: "import('a', { with: { d: 'e' } })" },
	{ grammar: 'csharp', source: 'class A { int a; }\nclass B { int b; }', holder: 'ClassDeclaration', slot: 'members', given: 'DeclarationList', holds: 'DeclarationListBodyWithBody', writes: 'class A { int b; }' }
];

describe.each(ALONE)('the $slot of $holder ($grammar), given a $given', ({ grammar, source, holder, slot, given, holds, writes }) => {
	it('takes it where its builder does, by type and at run time', async () => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		const text = `(null as never as T.${holder}.Bound).$with.${slot}(null as never as T.${given}.Bound);`;
		expect([...refusals(grammar, [{ what: slot, text, build: () => undefined }])]).toEqual([]);
		for (const nodeStorage of ['object', 'arena'] as const) {
			for (const verifyStructure of ['compileTimeOnly', 'runtime'] as const) {
				using engine = await createEngine(lang, { nodeStorage, verifyStructure });
				const kinds = engine.kinds as unknown as Record<string, number>;
				const nodes = [...(engine.parse(source) as unknown as Root).$query().$descendants];
				const node = nodes.find(({ $type }) => $type === kinds[holder])!;
				const last = nodes.findLast(({ $type }) => $type === kinds[given])!;
				const set = (node.$with![slot] as Builder)(last);
				expect(outcomeOf(() => set), `${nodeStorage}, ${verifyStructure}`).toBe(written(writes));
				expect((heldAt(set, slot) as Node).$type, `${nodeStorage}, ${verifyStructure}`).toBe(kinds[holds]);
			}
		}
	}, 240_000);
});

it('a slot that takes one item of a list still refuses an array, and more than one', async () => {
	const lang = (await import('../../../python/src/index.ts')).default;
	const [clause, name] = ['null as never as T.ExceptClause.Bound', 'null as never as T.Identifier.Bound'];
	const calls = [`[${name}]`, `[${name}, ${name}]`, `${name}, ${name}`, '[]'].map((args) => ({ what: args, text: `(${clause}).$with.exception(${args});`, build: () => undefined }));
	expect(refusals('python', calls).size).toBe(calls.length);
	using engine = await createEngine(lang, { verifyStructure: 'runtime' });
	const nodes = [...(engine.parse('try:\n  a\nexcept b:\n  c\nd\n') as unknown as Root).$query().$descendants];
	const clauseNode = nodes.find(({ $type }) => $type === engine.kinds.ExceptClause)!;
	const item = nodes.findLast(({ $type }) => $type === engine.kinds.Identifier)!;
	for (const args of [[[item]], [[item, item]], [[]]]) expect(() => (clauseNode.$with!.exception as Builder)(...args)).toThrow(/holds one value, not a list/);
}, 240_000);
