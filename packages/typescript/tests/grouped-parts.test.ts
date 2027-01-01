import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import typescript from '../src/index.ts';
import { hooks } from '../src/api.ts';

const storages = ['object', 'arena'] as const;

const engines = (nodeStorage: (typeof storages)[number]) =>
	Promise.all([
		createEngine(typescript, { nodeStorage, verifyStructure: 'runtime' }),
		createEngine(typescript, { api: 'strict', nodeStorage, verifyStructure: 'runtime' }),
		createEngine(typescript, { api: 'strict', nodeStorage }),
		createEngine(typescript, { nodeStorage })
	]);

const SIGN_ALONE = /^number_float_point: "1\.2e\+" is not the text of a number_float_point$/;

describe.each(storages)('the parts of a float that go together, in %s storage', (nodeStorage) => {
	let checked: any;
	let strict: any;
	let unchecked: any;
	let plain: any;
	let opened: readonly Disposable[] = [];

	beforeAll(async () => {
		const [a, b, c, d] = await engines(nodeStorage);
		opened = [a, b, c, d];
		[checked, strict, unchecked, plain] = [a, b, c, d];
	});
	afterAll(() => {
		for (const engine of opened) engine[Symbol.dispose]();
	});

	it('refuses an exponent sign or marker written as text without an exponent, with the check off too', () => {
		for (const text of ['1.2e+', '1.2E', '1.2+']) {
			expect(() => checked.build.numberFloatPoint(text)).toThrow(/NumberFloatPoint/);
			expect(() => plain.build.numberFloatPoint(text)).toThrow(/NumberFloatPoint/);
		}
	});

	it('refuses a sign without an exponent from a config, a nested config and a setter', () => {
		expect(() => checked.build.numberFloatPoint({ integer: 1, fraction: 2, exponentSign: '+' })).toThrow(SIGN_ALONE);
		expect(() => strict.build.numberFloatPoint({ integer: '1', fraction: '2', exponentSign: '+' })).toThrow(SIGN_ALONE);
		expect(() => checked.build.expressionStatement({ $type: checked.kinds.NumberFloatPoint, integer: 1, fraction: 2, exponentSign: '+' })).toThrow(SIGN_ALONE);
		expect(() => checked.build.numberFloatPoint({ integer: 1, fraction: 2 }).$with.exponentSign('+')).toThrow(SIGN_ALONE);
	});

	it('writes the same text as before with the check off', () => {
		expect(String(unchecked.render(unchecked.build.numberFloatPoint({ integer: '1', fraction: '2', exponentSign: '+' })))).toBe('1.2e+');
	});

	const ALONE = /^number_float_point: marker is given without exponent$/;

	it('refuses a marker without an exponent, whatever the input is', () => {
		expect(() => checked.build.numberFloatPoint({ integer: 1, fraction: 2, marker: 'E' })).toThrow(ALONE);
		expect(() => checked.build.numberFloatPoint({ integer: 1, fraction: 2 }, { marker: 'E' })).toThrow(ALONE);
		expect(() => checked.build.numberFloatPoint(1.5, { marker: 'E' })).toThrow(ALONE);
		expect(() => checked.build.numberFloatPoint('1.5', { marker: 'E' })).toThrow(ALONE);
		expect(() => strict.build.numberFloatPoint({ integer: '1', fraction: '5' }, { marker: 'E' })).toThrow(ALONE);
		expect(() => checked.build.numberFloatPoint({ integer: 1, fraction: 5 }).$with.marker('E')).toThrow(ALONE);
	});

	it('spells the exponent an input has with the marker', () => {
		expect(String(checked.render(checked.build.numberFloatPoint('1.5e3', { marker: 'E' })))).toBe('1.5E3');
		expect(String(checked.render(checked.build.numberFloatPoint(1.5e21, { marker: 'E' })))).toBe('1.5E+21');
	});

	it('gives a float without an exponent no marker to pass on', () => {
		const built = checked.build.numberFloatPoint({ integer: 1, fraction: 5 });
		expect(String(checked.render(built.$with.fraction('25')))).toBe('1.25');
		expect(String(checked.render(built.$with.exponent('3')))).toBe('1.5e3');
	});

	it('drops the marker where the exponent is cleared', () => {
		const spelled = checked.build.numberFloatPoint('1.5E3');
		for (const cleared of [spelled.$with.exponent(undefined), spelled.$withEdits((draft: any) => void (draft.exponent = undefined))]) {
			expect(String(checked.render(cleared))).toBe('1.5');
			expect(String(checked.render(cleared.$with.fraction('25')))).toBe('1.25');
		}
	});

	it('refuses a sign and a marker set in a draft or in a nested config', () => {
		const built = checked.build.numberFloatPoint({ integer: 1, fraction: 5 });
		expect(() => built.$withEdits((draft: any) => void (draft.exponentSign = '+'))).toThrow(/is not the text of a number_float_point$/);
		expect(() => built.$withEdits((draft: any) => void (draft.marker = 'E'))).toThrow(ALONE);
		expect(() => checked.build.expressionStatement({ $type: checked.kinds.NumberFloatPoint, integer: 1, fraction: 2, marker: 'E' })).toThrow(ALONE);
	});

	it('takes every part together', () => {
		expect(String(checked.render(checked.build.numberFloatPoint({ integer: 1, fraction: 2, marker: 'E', exponentSign: '-', exponent: 3 })))).toBe('1.2E-3');
		expect(String(strict.render(strict.build.numberFloatPoint({ integer: '1', exponent: '3' }, { marker: 'E' })))).toBe('1.E3');
	});
});

describe('the parts of a float that no engine check sees', () => {
	it('gives a portable builder no part to leave alone, since it takes a value', async () => {
		const portable: any = await createEngine(typescript, { api: 'portable', verifyStructure: 'runtime' });
		try {
			const float = portable.build.literal.number.float;
			expect(() => float({ integer: '1', fraction: '2', exponentSign: '+' })).toThrow('literal.number.float has no slot integer');
			expect(String(portable.render(float({ $value: 1.5 })))).toBe('1.5');
		} finally {
			portable.dispose();
		}
	});

	it('leaves a builder of hooks.namespaces unchecked, since no engine is in scope', async () => {
		const build: any = await hooks.namespaces.strict();
		expect(() => build.numberFloatPoint({ integer: '1', fraction: '2', exponentSign: '+' })).not.toThrow();
		expect(() => build.numberFloatPoint({ integer: '1', fraction: '2' }, { marker: 'E' })).not.toThrow();
	});
});
