import { describe, expect, it } from 'vitest';
import { blockLines, commentLines } from '../src/portable/structures.ts';

describe("a comment's text splits into its lines", () => {
	it.each(['a\nb', 'a\r\nb', 'a\rb', 'a\u2028b', 'a\u2029b'])('at every line end a language knows: %j', (text) => {
		expect(commentLines(text)).toEqual(['a', 'b']);
		expect(blockLines(text)).toEqual(['a', 'b']);
	});
});
