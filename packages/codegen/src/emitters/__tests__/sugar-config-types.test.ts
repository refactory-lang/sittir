import { describe, expect, it } from 'vitest';
import { omitRegisteredType } from '../factories.ts';
import { omittableWithDefaultType } from '../refine-emit.ts';
import { printTypeExpression, typeIdentifier } from '../type-expression.ts';

describe('the configuration types a kind namespace is built from', () => {
	it('leaves a type whole when the kind has no option slots', () => {
		const type = typeIdentifier('C');
		expect(omitRegisteredType(type, { slots: [] })).toBe(type);
	});

	it('wraps the full configuration so a form default may be left out and its pinned fields may not be given', () => {
		const text = printTypeExpression(omittableWithDefaultType(typeIdentifier('C'), ['a', 'b']));
		expect(text).toBe('(OmitEach<C, "a" | "b"> & { readonly a?: never; readonly b?: never }) | C');
	});
});
