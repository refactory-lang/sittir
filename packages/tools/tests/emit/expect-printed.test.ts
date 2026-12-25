import { describe, expect, it } from 'vitest';
import { withoutLayout } from './expect-printed.ts';

describe('withoutLayout', () => {
	it('drops blanks, line breaks and trailing commas between tokens', () => {
		expect(withoutLayout("f(\n\t'a',\n\t[1, 2,],\n)")).toBe("f('a',[1,2])");
	});

	it('keeps what a string literal holds', () => {
		for (const text of [`' a '`, `" TODO"`, '`a  ${b} ,)`', `'it\\'s , )'`]) expect(withoutLayout(`f( ${text} )`)).toBe(`f(${text})`);
	});
});
