import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import csharp from '../src/index.ts';

const parts = { integer: '1', fraction: '2', marker: 'e', exponentSign: '+', exponent: '3', content: 'f' };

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
		expect(() => checked.build.realLiteralArm1({ integer: '1', fraction: '2', exponentSign: '+', content: 'f' })).toThrow('real_literal_arm1: "1.2+f" is not the text of a real_literal_arm1');
		expect(() => checked.build.realLiteralArm1({ integer: '1', fraction: '2', marker: 'e', content: 'f' })).toThrow('real_literal_arm1: "1.2ef" is not the text of a real_literal_arm1');
	});

	it('clears the whole exponent where a setter or a draft clears the marker or the exponent', () => {
		for (const engine of [checked, plain]) {
			for (const slot of ['marker', 'exponent']) {
				const built = () => engine.build.realLiteralArm1(parts);
				for (const cleared of [built().$with[slot](undefined), built().$withEdits((draft: any) => void (draft[slot] = undefined))]) {
					expect(String(engine.render(cleared))).toBe('1.2f');
					expect(cleared.exponentSign()).toBeUndefined();
					expect(String(engine.render(cleared.$with.fraction('25')))).toBe('1.25f');
				}
			}
		}
	});
});
