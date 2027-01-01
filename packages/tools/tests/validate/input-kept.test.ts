import { createEngine } from '@semmetree/common';
import { describe, expect, it } from 'vitest';
import { calleeOf, GRAMMARS, outcomeOf, type Builder, type Root } from './typed-calls.ts';

const PAIRS = [
	['a text', 'zqz', 'qzq'],
	['a number', 98765, 56789],
	['an array', ['zqz'], ['qzq']]
] as const;

/** Builders that throw for an undeclared key without naming it: rust's raw string misses its opening text first. */
const KEY_NOT_NAMED: Readonly<Record<string, readonly string[]>> = { rust: ['rawStringLiteral'] };

/** Builders with several keys that read a config with none of them as the value of their required slot, and refuse it as that value. */
const KEYLESS_IS_VALUE: Readonly<Record<string, readonly string[]>> = { rust: ['RangePatternUpperBounded'] };

/** The keys a builder fills from other keys of its config, each with a config it builds without the key and a source that holds the kind. */
const FILLED_KEYS = {
	python: { string: [{ prefix: 'r' }, ['stringStart', 'stringEnd'], "x = rb'''a'''\n"] },
	rust: { rawStringLiteral: [{ prefix: 'r', stringContent: 'a' }, ['rawStringLiteralStart', 'rawStringLiteralEnd'], 'const X: &str = r#"a"#;\n'] }
} as const;

const saidBy = (call: () => unknown): string => {
	try {
		call();
	} catch (error) {
		return (error as Error).message;
	}
	return '';
};

describe.each([...GRAMMARS, 'regex'] as const)('a builder given a value that is no config (%s)', (grammar) => {
	it.each(['object', 'arena'] as const)('writes it or refuses it where the structure is checked, so two values never write the same (%s storage)', async (nodeStorage) => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using engine = await createEngine(lang, { nodeStorage, verifyStructure: 'runtime' });
		const builders = engine.build as unknown as Record<string, Builder | undefined>;
		const ignored: string[] = [];
		let kept = 0;
		for (const name of new Set(Object.keys(engine.kinds as unknown as Record<string, number>).map(calleeOf))) {
			const build = builders[name];
			if (typeof build !== 'function') continue;
			for (const [what, one, other] of PAIRS) {
				const [made, again] = [one, other].map((input) => outcomeOf(() => engine.render(build(input) as never)));
				if (made!.startsWith('throws')) continue;
				if (made !== again) kept++;
				else ignored.push(`${name} given ${what}: ${made!.slice(0, 40)}`);
			}
		}
		expect(kept).toBeGreaterThan(0);
		expect(ignored).toEqual([]);
	}, 120_000);

	it.each(['object', 'arena'] as const)('refuses a config with a key its kind does not declare, and names the key (%s storage)', async (nodeStorage) => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using engine = await createEngine(lang, { nodeStorage, verifyStructure: 'runtime' });
		const builders = engine.build as unknown as Record<string, Builder | undefined>;
		const unnamed: string[] = [];
		for (const name of new Set(Object.keys(engine.kinds as unknown as Record<string, number>).map(calleeOf))) {
			const build = builders[name];
			if (typeof build !== 'function') continue;
			if (!saidBy(() => engine.render(build({ zqz: 1 }) as never)).includes('zqz')) unnamed.push(name);
		}
		expect(unnamed.sort()).toEqual(KEY_NOT_NAMED[grammar] ?? []);
	}, 120_000);

	it('never takes a config tagged with the kind it builds for its own content', async () => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using engine = await createEngine(lang);
		const builders = engine.build as unknown as Record<string, Builder | undefined>;
		const taken: string[] = [];
		for (const [kind, id] of Object.entries(engine.kinds as unknown as Record<string, number>)) {
			const build = builders[calleeOf(kind)];
			if (typeof build !== 'function') continue;
			if (new RegExp(`^${kind}\\.\\w+: takes .*, not `).test(saidBy(() => build({ $type: id, zqz: 1 })))) taken.push(kind);
		}
		expect(taken.sort()).toEqual(KEYLESS_IS_VALUE[grammar] ?? []);
	}, 120_000);

	it.each([undefined, 'runtime'] as const)('never hands a config with such a key back to itself, tagged with its own kind or not (structure check %s)', async (verifyStructure) => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using engine = await createEngine(lang, verifyStructure === undefined ? {} : { verifyStructure });
		const builders = engine.build as unknown as Record<string, Builder | undefined>;
		const endless: string[] = [];
		let tried = 0;
		for (const [kind, id] of Object.entries(engine.kinds as unknown as Record<string, number>)) {
			const build = builders[calleeOf(kind)] as ((...args: readonly unknown[]) => unknown) | undefined;
			if (typeof build !== 'function') continue;
			for (const config of [{ zqz: 1 }, { $type: id, zqz: 1 }])
				for (const args of [[config], [[config]], ['x', config]]) {
					tried++;
					if (saidBy(() => build(...args)).includes('call stack')) endless.push(`${kind}: ${JSON.stringify(args)}`);
				}
		}
		expect(tried).toBeGreaterThan(0);
		expect(endless).toEqual([]);
	}, 120_000);
});

describe.each(Object.entries(FILLED_KEYS))('a key a builder fills from others (%s)', (grammar, filled) => {
	it.each(['object', 'arena'] as const)('is refused by name where the structure is checked, and may be given as undefined (%s storage)', async (nodeStorage) => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using engine = await createEngine(lang, { nodeStorage, verifyStructure: 'runtime' });
		const builders = engine.build as unknown as Record<string, Builder>;
		for (const [name, [config, keys, source]] of Object.entries(filled) as [string, readonly [object, readonly string[], string]][]) {
			const root = engine.parse(source) as unknown as Root;
			const kind = Object.entries(engine.kinds as unknown as Record<string, number>).find(([held]) => calleeOf(held) === name)![1];
			const parsed = [...root.$query().$descendants].find((node) => node.$type === kind) as unknown as Readonly<Record<string, () => unknown>>;
			for (const key of keys) {
				const build = builders[name]!;
				const written = outcomeOf(() => engine.render(build(config) as never));
				expect(written.startsWith('throws')).toBe(false);
				expect(outcomeOf(() => engine.render(build({ ...config, [key]: undefined }) as never))).toBe(written);
				for (const given of [3, parsed[key]!()]) expect(saidBy(() => build({ ...config, [key]: given }))).toContain(`undeclared config key '${key}'`);
			}
		}
	}, 120_000);
});
