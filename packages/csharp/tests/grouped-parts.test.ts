import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import csharp from '../src/index.ts';

const parts = { integer: '1', fraction: '2', exponentSign: '+', exponent: '3', suffix: 'f' };

describe.each(['object', 'arena'] as const)('the exponent parts of a real literal, in %s storage', (nodeStorage) => {
	let checked: any;
	let plain: any;

	beforeAll(async () => {
		[checked, plain] = await Promise.all([createEngine(csharp, { nodeStorage, verifyStructure: 'runtime' }), createEngine(csharp, { nodeStorage })]);
	});
	afterAll(() => {
		checked[Symbol.dispose]();
		plain[Symbol.dispose]();
	});

	it('refuses a sign without an exponent', () => {
		expect(() => checked.build.realLiteralPoint({ integer: '1', fraction: '2', exponentSign: '+', suffix: 'f' })).toThrow('real_literal_point: "1.2e+f" is not the text of a real_literal_point');
	});

	it('writes no marker without an exponent', () => {
		expect(String(plain.render(plain.build.realLiteralPoint({ integer: '1', fraction: '2', suffix: 'f' }, { marker: 'E' })))).toBe('1.2f');
	});

	it('clears the whole exponent where a setter or a draft clears the exponent', () => {
		for (const engine of [checked, plain]) {
			const built = () => engine.build.realLiteralPoint(parts, { marker: 'E' });
			for (const cleared of [built().$with.exponent(undefined), built().$withEdits((draft: any) => void (draft.exponent = undefined))]) {
				expect(String(engine.render(cleared))).toBe('1.2f');
				expect(cleared.exponentSign()).toBeUndefined();
				expect(String(engine.render(cleared.$with.fraction('25')))).toBe('1.25f');
			}
		}
	});

	it('goes back to the default marker where a setter clears it', () => {
		for (const engine of [checked, plain]) {
			const built = engine.build.realLiteralPoint(parts, { marker: 'E' });
			expect(String(engine.render(built))).toBe('1.2E+3f');
			expect(String(engine.render(built.$with.marker(undefined)))).toBe('1.2e+3f');
		}
	});
});
