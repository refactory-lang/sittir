import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cellFormatOf, decodeTextRef, textRefWords } from '@semmetree/common/engine';
import { textRefHead, writeTextRef, type TextRefFields } from '../../common/src/text-ref.ts';
import { getActiveBackend } from '../src/backend.ts';

const fixture = JSON.parse(readFileSync(new URL('../../../rust/crates/semmetree-core/src/arena/text-ref-forms.json', import.meta.url), 'utf8')) as {
	readonly whole: number;
	readonly extended: number;
	readonly forms: readonly {
		readonly name: string;
		readonly kind: number;
		readonly entry: number;
		readonly offset?: number;
		readonly length?: number;
		readonly words: readonly number[];
	}[];
	readonly refused: readonly { readonly name: string; readonly words: readonly number[] }[];
};

const backend = getActiveBackend();
const format = backend.name === 'native' ? cellFormatOf(backend.native) : undefined;

describe('a TextRef is read and written as the shared fixture holds it', () => {
	it('takes its head split and reserved lengths from the native codec', () => {
		expect(format?.textRef).toEqual({ lengthBits: 16, whole: fixture.whole, extended: fixture.extended });
	});

	it.each(fixture.forms.map((form) => [form.name, form] as const))('%s', (_name, form) => {
		const fields: TextRefFields = { kind: form.kind, entry: form.entry, offset: form.offset ?? 0, length: form.length };
		expect(textRefWords(form.words[0]!, format!)).toBe(form.words.length);
		expect(decodeTextRef([0, ...form.words], 1, format!)).toStrictEqual(fields);

		expect(textRefHead(form.kind, form.length, format!)).toBe(form.words[0]);
		const chunk = new Uint32Array(form.words.length + 2).fill(7);
		expect(writeTextRef(chunk, 1, fields, format!)).toBe(form.words.length);
		expect([...chunk]).toEqual([7, ...form.words, 7]);
	});

	it.each(fixture.refused.map(({ name, words }) => [name, words] as const))('refuses %s', (_name, words) => {
		expect(() => decodeTextRef([0, ...words], 1, format!)).toThrow(/^a TextRef at word 1 /);
	});

	it.each([
		['ends before its entry', [131071]],
		['names no entry', [131071, 0]],
		['ends before its offset', [65548, 65540]],
		['ends before its length', [131070, 65540, 0]],
		['extends a slice of 5 bytes, which its head holds', [131070, 65540, 0, 5]]
	] as const)('says of a TextRef that it %s', (why, words) => {
		expect(() => decodeTextRef(words, 0, format!)).toThrow(`a TextRef at word 0 ${why}`);
	});

	it('refuses the words past the end of its chunk', () => {
		expect(() => decodeTextRef([65548, 65540, 450], 3, format!)).toThrow('a TextRef at word 3 ');
	});

	const slice: TextRefFields = { kind: 1, entry: 65540, offset: 450, length: 12 };
	it.each<readonly [string, TextRefFields]>([
		['of no entry', { ...slice, entry: 0 }],
		['of an entry past an address', { ...slice, entry: 2 ** 32 }],
		['of a kind past its head', { ...slice, kind: 2 ** 16 }],
		['of a kind below 0', { ...slice, kind: -1 }],
		['of a fraction of a kind', { ...slice, kind: 1.5 }],
		['of a length below 0', { ...slice, length: -1 }],
		['of a length past a word', { ...slice, length: 2 ** 32 }],
		['of a fraction of a byte', { ...slice, length: 1.5 }],
		['at an offset below 0', { ...slice, offset: -1 }],
		['at an offset past a word', { ...slice, offset: 2 ** 32 }],
		['naming a whole string from an offset', { ...slice, length: undefined }]
	])('writes no TextRef %s', (_name, fields) => {
		const chunk = new Uint32Array(4);
		expect(() => writeTextRef(chunk, 0, fields, format!)).toThrow();
		expect([...chunk]).toEqual([0, 0, 0, 0]);
	});
});
