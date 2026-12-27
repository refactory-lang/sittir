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
});
