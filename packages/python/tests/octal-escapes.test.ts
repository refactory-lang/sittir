import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import python from '../src/index.ts';

// An octal escape holds one to three of the digits 0 to 7. CPython 3.15 reads
// "\189" as the character 1 and the text 89, and "\8" as a backslash and an 8.
const READS: readonly (readonly [string, readonly (readonly [string, string])[]])[] = [
	['\\12', [['EscapeSequenceOctal', '\\12']]],
	['\\377', [['EscapeSequenceOctal', '\\377']]],
	['\\1234', [['EscapeSequenceOctal', '\\123'], ['StringFragment', '4']]],
	['\\189', [['EscapeSequenceOctal', '\\1'], ['StringFragment', '89']]],
	['\\08', [['EscapeSequenceOctal', '\\0'], ['StringFragment', '8']]],
	['\\8', [['NotEscapeSequence', '\\'], ['StringFragment', '8']]],
	['\\89', [['NotEscapeSequence', '\\'], ['StringFragment', '89']]]
];

describe.each(['arena', 'object'] as const)("python's octal escapes, in %s storage", async (nodeStorage) => {
	const py = await sharedEngine(() => createEngine(python, { nodeStorage }));

	it.each(READS)('reads "%s" as CPython does, and writes it back', (text, parts) => {
		const source = `x = "${text}"\n`;
		const tree = py.parse(source);
		expect(py.isErrorNode(tree)).toBe(false);
		const [content] = Array.from(tree.$query().$descendants.ofType(py.kinds.StringContent));
		expect(content!.elements().map((part) => (typeof part === 'number' ? [py.kinds[part], '\\'] : [py.kinds[part.$type], String(py.render(part))]))).toEqual(parts);
		expect(String(py.render(tree))).toBe(source);
	});

	it('writes a number in octal digits', () => {
		const octal = (py.build as never as { readonly escapeSequence: { octal(value: number | string): never } }).escapeSequence.octal;
		expect([0, 8, 12, 255, 511].map((value) => String(py.render(octal(value))))).toEqual(['\\0', '\\10', '\\14', '\\377', '\\777']);
		expect(String(py.render(octal('12')))).toBe('\\12');
		expect(() => octal(512)).toThrow();
		expect(() => octal('8')).toThrow();
	});
});
