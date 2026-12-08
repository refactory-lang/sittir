import { describe, expect, it } from 'vitest';
import { backtracksExponentially } from '../../compiler/model/pattern-ambiguity.ts';
import { unboundedLoop } from '../pattern-loop.ts';

function strings(alphabet: readonly string[], length: number): string[] {
	let layer = [''];
	const all = [''];
	for (let i = 0; i < length; i++) {
		layer = layer.flatMap((text) => alphabet.map((char) => text + char));
		all.push(...layer);
	}
	return all;
}

const AGREEING: readonly { readonly body: string; readonly alphabet: readonly string[]; readonly length: number; readonly becomes: string }[] = [
	{ body: '(?:x+)', alphabet: ['x', 'y'], length: 9, becomes: 'x+' },
	{ body: '(?:x*)', alphabet: ['x', 'y'], length: 9, becomes: 'x*' },
	{ body: '(?:(?:[0-9]+)(?:_)?)', alphabet: ['0', '1', '_', 'x'], length: 8, becomes: '[0-9](?:_?[0-9])*_?' },
	{ body: '(?:[\\x09-\\x0D\\x20]+)', alphabet: ['\t', ' ', 'x'], length: 8, becomes: '[\\x09-\\x0D\\x20]+' },
	{ body: '(?:a+|b)', alphabet: ['a', 'b', 'c'], length: 8, becomes: '(?:a|b)' },
	{ body: '(?:a|b+)', alphabet: ['a', 'b', 'c'], length: 8, becomes: '(?:a|b)' },
	{ body: '(?:(?:[\\s\\f\\uFEFF\\u2060\\u200B]|\\r?\\n))', alphabet: ['\n', '\r', ' ', 'x'], length: 8, becomes: '(?:[\\s\\f\\uFEFF\\u2060\\u200B])' },
	{ body: '(?:a|a)', alphabet: ['a', 'b'], length: 9, becomes: '(?:a)' },
	{ body: '(?:ab)', alphabet: ['a', 'b'], length: 8, becomes: '(?:ab)' }
];

describe('unboundedLoop', () => {
	for (const loop of ['+', '*'] as const) {
		for (const { body, alphabet, length, becomes } of AGREEING) {
			it(`${body}${loop} and its normal form accept the same strings up to length ${length}`, () => {
				const written = unboundedLoop(body, loop);
				if (loop === '+' && becomes !== '(?:ab)') expect(written.includes(becomes)).toBe(true);
				const old = new RegExp(`^(?:${body})${loop}$`, 'u');
				const now = new RegExp(`^(?:${written})$`, 'u');
				for (const text of strings(alphabet, length)) expect(now.test(text), JSON.stringify(text)).toBe(old.test(text));
			});
		}
	}

	it('leaves a run whose separator overlaps the run as it was written', () => {
		expect(unboundedLoop('(?:a+a?)', '+')).toBe('(?:(?:a+a?))+');
	});

	it('leaves alternation arms that are not runs as they were written', () => {
		expect(unboundedLoop('a|b', '+')).toBe('(?:a|b)+');
	});

	it('refuses the integer run in constant time', () => {
		const written = unboundedLoop('(?:[0-9]+)(?:_)?', '+');
		const re = new RegExp(`^(?:${written})$`, 'u');
		const text = `${'1'.repeat(66)}x`;
		const started = performance.now();
		expect(re.test(text)).toBe(false);
		expect(performance.now() - started).toBeLessThan(50);
	});
});

describe('backtracksExponentially', () => {
	it('flags a repetition nested in another when its body splits one text two ways', () => {
		for (const pattern of ['(?:[0-9]+_?)+', '(?:x+)+', '(?:x*)*', '(?:a|a)*', '(?:a+a?)+', '(?:x+)+y']) {
			expect(backtracksExponentially(pattern), pattern).toBe(true);
		}
	});

	it('passes bodies whose texts split one way', () => {
		for (const pattern of ['[0-9](?:_?[0-9])*_?', '[\\x09-\\x0D\\x20]+', '(?:[^*]|\\*+[^*\\/])*\\**', '(?:ab|a)*', 'a*a*', '(a|b)*c']) {
			expect(backtracksExponentially(pattern), pattern).toBe(false);
		}
	});

	it('answers nothing for a pattern the automaton does not read', () => {
		expect(backtracksExponentially('(?=a)b')).toBeUndefined();
	});
});
