import { describe, expect, it } from 'vitest';
import { declaredOverload, functionText, optionalRefusing, plainParams, refusingParam, signatureText, withTrailingParam, type Parameter, type RefusingParams } from '../shared.ts';
import { predefinedType } from '../type-expression.ts';

const options: Parameter = { label: 'options', optional: true, type: 'T.X.Options' };
const printed = (refusing: RefusingParams): string => declaredOverload(refusing, 'R').map((signature) => signatureText('f', signature)).join('\n');

describe('refusingParam', () => {
	it('spells the refusal beside a required, a rest and an omittable parameter', () => {
		expect(printed(refusingParam('value', 'T.X'))).toBe('f<V extends T.X>(value: V & RefuseUndeclared<V>): R;');
		expect(printed(refusingParam('children', 'T.X[]', { rest: true }))).toBe('f<A extends T.X[]>(...children: A & RefuseUndeclared<A>): R;');
		expect(printed(refusingParam('child', 'T.X', { optional: true }))).toBe('f<V extends T.X>(...child: [child?: V] & RefuseUndeclared<V>): R;');
	});
});

describe('withTrailingParam', () => {
	it('appends an options parameter to a zero-argument target without a leading comma', () => {
		expect(printed(withTrailingParam(plainParams([]), options))).toBe('f(options?: T.X.Options): R;');
	});

	it('puts the options inside the tuple of an omittable refusing parameter', () => {
		expect(printed(withTrailingParam(refusingParam('child', 'T.X', { optional: true }), options))).toBe(
			'f<V extends T.X>(...child: [child?: V, options?: T.X.Options] & RefuseUndeclared<V>): R;'
		);
	});

	it('puts the options after a required refusing parameter', () => {
		expect(printed(withTrailingParam(refusingParam('value', 'T.X'), options))).toBe(
			'f<V extends T.X>(value: V & RefuseUndeclared<V>, options?: T.X.Options): R;'
		);
	});
});

describe('optionalRefusing', () => {
	it('moves a required refusing parameter and what follows it into an omittable tuple', () => {
		expect(printed(optionalRefusing(withTrailingParam(refusingParam('value', 'T.X'), options)))).toBe(
			'f<V extends T.X>(...value: [value?: V, options?: T.X.Options] & RefuseUndeclared<V>): R;'
		);
	});

	it('marks a plain first parameter optional', () => {
		expect(printed(optionalRefusing(plainParams([{ label: 'value', type: 'T.X' }])))).toBe('f(value?: T.X): R;');
	});

	it('leaves a parameter list that already omits its first parameter as it is', () => {
		const plain = plainParams([options]);
		expect(optionalRefusing(plain)).toBe(plain);
	});
});

describe('declaredOverload', () => {
	it('declares an omittable loose seat as two signatures', () => {
		const seat = refusingParam('input', 'T.X.Loose', { optional: true, loose: { signed: false } });
		expect(declaredOverload(seat, 'R')).toEqual([
			{ typeParams: [{ name: 'I', const: true, constraint: 'T.X.Loose | undefined' }], params: [{ label: 'input', type: 'RefusingInput<I, T.X.Loose>' }], returnType: 'R' },
			{ typeParams: [], params: [{ label: 'input', optional: true, type: predefinedType('undefined') }], returnType: 'R' }
		]);
	});
});

describe('functionText', () => {
	it('prints the overloads, the implementation and its body', () => {
		const declaration = {
			name: 'f',
			overloads: [{ typeParams: [{ name: 'V', constraint: 'T.X' }, { name: 'W', const: true, constraint: 'V', default: 'undefined' }], params: [{ label: 'value', type: 'V' }], returnType: 'R' }],
			implementation: { typeParams: [], params: [{ label: 'value', type: 'unknown' }], returnType: 'R' },
			body: ['  return value as R;']
		};
		expect(functionText(declaration)).toBe('export function f<V extends T.X, const W extends V = undefined>(value: V): R;\nexport function f(value: unknown): R {\n  return value as R;\n}');
	});
});
