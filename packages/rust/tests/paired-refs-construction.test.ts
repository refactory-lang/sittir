import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import rust from '../src/index.ts';

interface Shape {
	readonly n: number;
	readonly reuse: boolean;
	readonly many: boolean;
	readonly commented: boolean;
}

const { CASES, LIST_ITEMS, constructionCases, listTextOf } = (await import(
	new URL('../../../scripts/ci/paired-refs/construction-cases.mjs', import.meta.url).href
)) as {
	readonly CASES: readonly Shape[];
	readonly LIST_ITEMS: number;
	listTextOf(items: number): string;
	constructionCases(engine: unknown): {
		timed(shape: Shape): { readonly text: string; readonly edited: string };
		listEdit(text: string): { readonly edited: string };
	};
};

const SHAPES = [...new Map(CASES.map(({ reuse, many, commented }) => [`${reuse} ${many} ${commented}`, { n: 8, reuse, many, commented }])).values()];

describe.each(['object', 'arena'] as const)('the paired-refs construction cases, %s storage', (nodeStorage) => {
	it('cover four shapes', () => {
		expect(SHAPES).toHaveLength(4);
	});

	it.each(SHAPES)('time the case reuse=$reuse many=$many commented=$commented over 8 roots', async (shape) => {
		using engine = await createEngine(rust, { nodeStorage });
		const { text, edited } = constructionCases(engine).timed(shape);
		expect([text.split('fn ').length - 1, edited.split('fn ').length - 1]).toEqual([8, 8]);
	});

	it('edit the parsed long list to hold it and one item of another parse', async () => {
		using engine = await createEngine(rust, { nodeStorage });
		const text = listTextOf(LIST_ITEMS);
		expect(constructionCases(engine).listEdit(text).edited).toBe(`${text}tail;\n`);
	});
});
