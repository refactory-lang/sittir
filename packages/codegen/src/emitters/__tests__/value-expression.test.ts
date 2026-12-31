import { describe, expect, it } from 'vitest';
import { genericType, literalType, lookupType, printTypeExpression, replaceTypeIdentifiers, typeIdentifier, typeofType, unionType, verbatimType } from '../type-expression.ts';
import { arrowValue, assertedValue, assignmentValue, callValue, dottedValue, kindTestValue, memberValue, nameValue, newValue, nullishValue, numberValue, objectValue, printValueExpression, stringValue, subscriptValue, valueOfKindType, verbatimValue } from '../value-expression.ts';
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

it('writes a test for one of several kinds as one switch on the kind id', () => {
	const kinds = [dottedValue('TSKindId', 'A'), dottedValue('TSKindId', 'B')];
	expect(printValueExpression(kindTestValue(kinds))).toBe('(kind: number) => { switch (kind) { case TSKindId.A: case TSKindId.B: return true; default: return false; } }');
});

describe('grouping a value that binds looser than its position', () => {
	const either = nullishValue(nameValue('a'), nameValue('b'));
	const thunk = arrowValue([], nameValue('x'));

	it('groups an asserted nullish or arrow', () => {
		expect(printValueExpression(assertedValue(either, 'never'))).toBe('(a ?? b) as never');
		expect(printValueExpression(assertedValue(thunk, 'any'))).toBe('(() => x) as any');
	});

	it('groups an asserted or called assignment, and none in an arrow', () => {
		const assigned = assignmentValue(dottedValue('a', 'b'), either);
		expect(printValueExpression(assertedValue(assigned, 'any'))).toBe('(a.b = a ?? b) as any');
		expect(printValueExpression(memberValue(assigned, 'c'))).toBe('(a.b = a ?? b).c');
		expect(printValueExpression(arrowValue([{ name: 'a' }], assigned))).toBe('(a) => a.b = a ?? b');
	});

	it('groups a called assertion, nullish or arrow', () => {
		expect(printValueExpression(callValue(either))).toBe('(a ?? b)()');
		expect(printValueExpression(callValue(thunk))).toBe('(() => x)()');
		expect(printValueExpression(memberValue(assertedValue(nameValue('ir'), 'any'), 'x'))).toBe('(ir as any).x');
		expect(printValueExpression(newValue(either))).toBe('new (a ?? b)()');
		expect(printValueExpression(subscriptValue(either, numberValue(0)))).toBe('(a ?? b)[0]');
	});
});
