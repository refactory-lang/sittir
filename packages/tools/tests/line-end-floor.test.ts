import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { languageByName } from '../src/languages.ts';

async function rebuilt(source: string): Promise<{ readonly built: string; readonly given: string }> {
	using engine = await createEngine(await languageByName('python'));
	const module = engine.parse(source);
	const statements = module.statements();
	return { built: engine.build.module(...statements).$render(), given: module.$with.statements(...statements).$render() };
}

const HEADS: readonly (readonly [string, string | undefined])[] = [
	['def a(b):', '\n\n\n'],
	['class A:', '\n\n\n'],
	['def a(b):\n    pass', '\n\n\n'],
	['class A:\n    y = 1', '\n\n\n'],
	['if d:', undefined],
	['y = 1', undefined]
];
const GAPS = ['\n', '\n\n', '\n\n\n', '\n\n\n\n'];
const KEPT = (gap: string): string => (gap.length > 3 ? '\n\n\n' : gap);

describe('a module built of parsed statements writes after each head the options\' gap, or the blank lines the source set the next statement apart with, up to two, whichever is larger, and one given its own statements back writes its source', () => {
	for (const [head, written] of HEADS) {
		for (const gap of GAPS) {
			it(`${JSON.stringify(head)} then ${JSON.stringify(gap)}`, async () => {
				const source = `${head}${gap}x = 1\n`;
				expect(await rebuilt(source)).toEqual({ built: `${head}${written ?? KEPT(gap)}x = 1\n`, given: source });
			}, 120_000);
		}
	}
});
