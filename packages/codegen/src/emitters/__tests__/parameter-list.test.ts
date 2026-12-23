import { describe, expect, it } from 'vitest';
import { declaredParameters, parameterListText, type Parameter } from '../shared.ts';
import { typeIdentifier, unionType } from '../type-expression.ts';

const config: Parameter = { label: 'config', type: 'Partial<T.X.Config>', initializer: '{}' };
const options: Parameter = { label: 'options', optional: true, type: 'T.X.Options' };

describe('parameterListText', () => {
	it('spells an optional, a rest and a defaulted parameter', () => {
		expect(parameterListText([options])).toBe('options?: T.X.Options');
		expect(parameterListText([{ label: 'children', rest: true, type: 'T.X[]' }])).toBe('...children: T.X[]');
		expect(parameterListText([config, options])).toBe('config: Partial<T.X.Config> = {}, options?: T.X.Options');
	});

	it('spells an empty list as no text', () => {
		expect(parameterListText([])).toBe('');
	});
});

describe('declaredParameters', () => {
	it('declares a defaulted parameter as optional and keeps what follows it', () => {
		expect(parameterListText(declaredParameters([config, options]))).toBe('config?: Partial<T.X.Config>, options?: T.X.Options');
	});

	it('leaves a parameter without an initializer as it is', () => {
		expect(declaredParameters([options])).toEqual([options]);
	});
});

describe('a refused parameter', () => {
	it('groups a union type before intersecting the refusal', () => {
		const type = unionType([typeIdentifier('A'), typeIdentifier('B')]);
		expect(parameterListText([{ label: 'x', type, refusal: typeIdentifier('R') }])).toBe('x: (A | B) & R');
	});
});
