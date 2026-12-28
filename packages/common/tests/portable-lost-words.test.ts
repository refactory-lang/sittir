import { describe, expect, it } from 'vitest';
import { lostIn } from '../src/portable/project-values.ts';

const KEYWORD_KIND = 54;

describe('a word in a slot the read of a node left out', () => {
	it.each([
		['the kind id of a keyword', KEYWORD_KIND],
		['a slot that holds one optional token, present', true],
		['a list of keywords', [KEYWORD_KIND]]
	])('is lost where another claim of the path tests the slot: %s', (_label, held) => {
		expect(lostIn(held, true)).toBe(true);
		expect(lostIn(held, false)).toBe(false);
	});

	it.each([
		['nothing', undefined],
		['a slot that holds one optional token, absent', false],
		['an empty list', []]
	])('is not lost where the slot holds none: %s', (_label, held) => {
		expect(lostIn(held, true)).toBe(false);
	});
});
