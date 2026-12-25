import { createEngine } from '@sittir/common';
import { describe, expect, it } from 'vitest';
import { loadCorpusEntries } from '../../src/validate/common.ts';
import { calleeOf, GRAMMARS, isNode, itemsWithin, outcomeOf, refusals, slotsBeside, slotsOf, typedSlot, written, type Builder, type Call, type Node, type Root } from './typed-calls.ts';

interface ArrayCase {
	readonly builder: Call;
	readonly setter: Call;
	readonly strict: Call | undefined;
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
				const beside = slots.flatMap(([other]) => (other === key ? [] : [typedSlot(name, other)]));
				const withArray = (): unknown => build({ ...given, [key]: items });
				const made = madeKind(withArray, key, names);
				cases.set(what, {
					builder: { what, text: `build.${calleeOf(name)}({ ${[...beside, `${key}: ${array}`].join(', ')} });`, build: withArray },
					setter: { what, text: `(null as never as T.${name}.Bound).$with.${key}(${array});`, build: () => ((build(given) as Node).$with![key] as Builder)(items) },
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
					held: () => outcomeOf(() => textOf(itemsWithin(heldAt((holder.$with![key] as Builder)(items), key)) ?? []))
				});
			}
		}
	}
	return cases;
}

describe.each(GRAMMARS)('an array of the items a slot holds in a list (%s)', (grammar) => {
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
