import { describe, expect, it } from 'vitest';
import { genericType, literalType, lookupType, printTypeExpression, replaceTypeIdentifiers, typeIdentifier, typeofType, unionType, verbatimType } from '../type-expression.ts';
import { callValue, dottedValue, memberValue, nameValue, numberValue, objectValue, printValueExpression, stringValue, valueOfKindType, verbatimValue } from '../value-expression.ts';
import { qualifiedIdentifier } from '../type-expression.ts';

describe('value expressions', () => {
	it('prints names, members, calls, strings and numbers', () => {
		expect(printValueExpression(callValue(dottedValue('K', 'make'), nameValue('x'), stringValue('k'), numberValue(7)))).toBe("K.make(x, 'k', 7)");
		expect(printValueExpression(memberValue(dottedValue('a', 'b'), 'c'))).toBe('a.b.c');
		expect(printValueExpression(verbatimValue('`t`'))).toBe('`t`');
	});

	it('prints an object with quoted keys, spreads and the const assertion', () => {
		const value = objectValue([{ key: 'a', value: nameValue('x') }, { key: 'a-b', value: nameValue('y') }, { spread: nameValue('rest') }], true);
		expect(printValueExpression(value)).toBe('{ a: x, "a-b": y, ...rest } as const');
		expect(printValueExpression(objectValue([], false))).toBe('{  }');
	});

	it('refuses a number that is not a non-negative integer', () => {
		for (const value of [-1, 1.5, Number.NaN]) expect(() => numberValue(value)).toThrow(/non-negative integer/);
	});

	it('reads a kind discriminant as a member, a string or a number', () => {
		expect(printValueExpression(valueOfKindType(qualifiedIdentifier('TSKindId', 'Foo')))).toBe('TSKindId.Foo');
		expect(printValueExpression(valueOfKindType(literalType(5)))).toBe('5');
		expect(() => valueOfKindType(typeIdentifier('X'))).toThrow(/not a typeIdentifier/);
	});
});

describe('type identifier replacement', () => {
	it('replaces a named identifier through every position and leaves the rest', () => {
		const swap = (name: string) => (name === 'P' ? typeofType('F.x') : undefined);
		const type = genericType('G', lookupType(typeIdentifier('P'), literalType('k')), unionType([typeIdentifier('P'), typeIdentifier('Q')]), verbatimType('P'));
		expect(printTypeExpression(replaceTypeIdentifiers(type, swap))).toBe('G<typeof F.x["k"], typeof F.x | Q, P>');
	});
});
