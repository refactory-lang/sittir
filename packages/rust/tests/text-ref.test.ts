import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cellFormatOf, decodeTextRef, textRefWords } from '@sittir/common/engine';
import { getActiveBackend } from '../src/backend.ts';

const fixture = JSON.parse(readFileSync(new URL('../../../rust/crates/sittir-core/src/arena/text-ref-forms.json', import.meta.url), 'utf8')) as {
	readonly whole: number;
	readonly extended: number;
	readonly startsByte: number;
	readonly forms: readonly {
		readonly name: string;
		readonly kind: number;
		readonly entry: number;
		readonly offset?: number;
		readonly length?: number;
		readonly words: readonly number[];
	}[];
};

describe('a TextRef is read as the shared fixture holds it', () => {
	const backend = getActiveBackend();
	const format = backend.name === 'native' ? cellFormatOf(backend.native) : undefined;

	it('takes its head split, reserved lengths and starts byte from the native codec', () => {
		expect(format?.textRef).toEqual({ lengthBits: 16, whole: fixture.whole, extended: fixture.extended, startsByte: fixture.startsByte });
	});

	it.each(fixture.forms.map((form) => [form.name, form] as const))('%s', (_name, form) => {
		expect(textRefWords(form.words[0]!, format!)).toBe(form.words.length);
		expect(decodeTextRef([0, ...form.words], 1, format!)).toEqual({ kind: form.kind, entry: form.entry, offset: form.offset ?? 0, length: form.length });
	});
});
