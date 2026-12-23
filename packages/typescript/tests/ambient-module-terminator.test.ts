import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import typescript from '../src/index.ts';

const parsesClean = async (source: string): Promise<boolean> => {
	await using ts = await createEngine(typescript);
	return ts.parse(source).$errors.length === 0;
};

describe('the semicolon of an ambient module.exports declaration', () => {
	it.each(['declare module.exports: T;', 'declare module.exports: T', 'declare module.exports: T\nfoo()', '{ declare module.exports: T }'])('ends %j, written or automatic', async (source) => {
		expect(await parsesClean(source)).toBe(true);
	});

	it.each(['declare module.exports: T foo()', 'declare module.exports: T let x = 1', 'declare module.exports: { a: number } foo()', 'declare module.exports: T /* c */ x'])('is missing from %j, a parse error', async (source) => {
		expect(await parsesClean(source)).toBe(false);
	});

	describe.each(['object', 'arena'] as const)('built in %s storage', (nodeStorage) => {
		it('is ; by default and can be automatic', async () => {
			await using ts = await createEngine(typescript, { nodeStorage });
			expect(ts.build.ambientDeclaration.module({ name: 'exports', type: 'T' }).$render()).toBe('module.exports: T;');
			expect(ts.build.ambientDeclaration.module({ name: 'exports', type: 'T' }, { terminator: ts.kinds.AutomaticSemicolon }).$render()).toBe('module.exports: T\n');
		});

		it('is ; for a null, which its type refuses', async () => {
			await using ts = await createEngine(typescript, { nodeStorage });
			// @ts-expect-error the declaration ends in a semicolon, so its terminator has no null
			expect(ts.build.ambientDeclaration.module({ name: 'exports', type: 'T' }, { terminator: null }).$render()).toBe('module.exports: T;');
			// @ts-expect-error nor has the setter
			expect(ts.build.ambientDeclaration.module({ name: 'exports', type: 'T' }).$with.terminator(null).$render()).toBe('module.exports: T;');
		});
	});
});
