import { createEngine } from '@sittir/common';
import { describe, expect, it } from 'vitest';
import { calleeOf, GRAMMARS, outcomeOf, type Builder } from './typed-calls.ts';

const PAIRS = [
	['a text', 'zqz', 'qzq'],
	['a number', 98765, 56789],
	['an array', ['zqz'], ['qzq']]
] as const;

/** Builders whose one slot is stored as a kind id: a number given there is a kind id, and not a value to write. */
const KIND_ID_SLOTS = ['suiteEmpty given a number'];

/** Builders that throw for an undeclared key without naming it: C#'s nested designations read the config as an item of themselves without end, and rust's raw string misses its opening text first. */
const KEY_NOT_NAMED: Readonly<Record<string, readonly string[]>> = {
	csharp: ['parenthesizedVariableDesignation', 'tuplePattern', 'varPattern', 'variableDesignation'],
	rust: ['rawStringLiteral']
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
				else if (!KIND_ID_SLOTS.includes(`${name} given ${what}`)) ignored.push(`${name} given ${what}: ${made!.slice(0, 40)}`);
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
			let said = '';
			try {
				engine.render(build({ zqz: 1 }) as never);
			} catch (error) {
				said = (error as Error).message;
			}
			if (!said.includes('zqz')) unnamed.push(name);
		}
		expect(unnamed.sort()).toEqual(KEY_NOT_NAMED[grammar] ?? []);
	}, 120_000);
});
