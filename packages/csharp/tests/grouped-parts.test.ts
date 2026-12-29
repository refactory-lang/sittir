import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createEngine } from '@sittir/common';
import csharp from '../src/index.ts';

const parts = { integer: '1', fraction: '2', marker: 'e', exponentSign: '+', exponent: '3', suffix: 'f' };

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

	it('refuses a sign or a marker without an exponent', () => {
		expect(() => checked.build.realLiteralPoint({ integer: '1', fraction: '2', exponentSign: '+', suffix: 'f' })).toThrow('real_literal_point: "1.2+f" is not the text of a real_literal_point');
		expect(() => checked.build.realLiteralPoint({ integer: '1', fraction: '2', marker: 'e', suffix: 'f' })).toThrow('real_literal_point: "1.2ef" is not the text of a real_literal_point');
	});

	it.each([
		['marker', 'E'],
		['exponent', '4']
	])('reads no part of a real literal when the %s setter is given a value', (slot, value) => {
		const node = plain.build.realLiteralPoint(parts);
		const read = vi.spyOn(node, 'fraction');
		node.$with[slot](value);
		expect(read).not.toHaveBeenCalled();
		node.$with[slot](undefined);
		expect(read).toHaveBeenCalled();
	});

	it('clears the whole exponent where a setter or a draft clears the marker or the exponent', () => {
		for (const engine of [checked, plain]) {
			for (const slot of ['marker', 'exponent']) {
				const built = () => engine.build.realLiteralPoint(parts);
				for (const cleared of [built().$with[slot](undefined), built().$withEdits((draft: any) => void (draft[slot] = undefined))]) {
					expect(String(engine.render(cleared))).toBe('1.2f');
					expect(cleared.exponentSign()).toBeUndefined();
					expect(String(engine.render(cleared.$with.fraction('25')))).toBe('1.25f');
				}
			}
		}
	});
});
