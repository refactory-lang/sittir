import { describe, expect, it } from 'vitest';
import type { AssembledNodeMap } from '../../assemble.ts';
import { PATTERN } from '../../../types/rule-types.ts'; // @rule-type-consts
import { patternBacktrackingRecords } from '../pattern-backtracking.ts';

const NO_NODES = { nodes: new Map() } as unknown as AssembledNodeMap;
const word = (value: string) => ({ name: 'g', rules: { id: { type: PATTERN, value } }, extras: [], word: 'id' }) as never;
const extras = (value: string) => ({ name: 'g', rules: {}, extras: [{ type: PATTERN, value }] }) as never;

describe('patternBacktrackingRecords', () => {
	it('blocks an extras run that nests an unbounded repetition whose body splits one text two ways', () => {
		const [record] = patternBacktrackingRecords(extras('a+a?'), NO_NODES);
		expect(record).toMatchObject({ code: 'pattern-backtracks-exponentially', canProceed: false, severity: 'error', grammar: 'g' });
	});

	it('blocks, as unchecked, an unbounded repetition in a pattern the automaton does not read', () => {
		const [record] = patternBacktrackingRecords(extras('(?=a)(?:a|aa)+'), NO_NODES);
		expect(record).toMatchObject({ code: 'pattern-backtracking-unchecked', canProceed: false });
	});

	it('blocks the word when its pattern backtracks exponentially', () => {
		const grammar = { name: 'g', rules: { id: { type: PATTERN, value: '(?:a+)+' } }, extras: [], word: 'id' } as never;
		expect(patternBacktrackingRecords(grammar, NO_NODES)).toMatchObject([{ code: 'pattern-backtracks-exponentially', ownerKind: 'id' }]);
	});

	it("blocks upstream's line comment form, and passes the form that accepts the same texts with one split each", () => {
		const upstream = String.raw`//(\\+(.|\r?\n)|[^\\\n])*`;
		const patched = String.raw`//(?:\\+(?:[^\\\n]|\r?\n)|[^\\\n])*(?:\\\\+)?`;
		expect(patternBacktrackingRecords(word(upstream), NO_NODES)).toMatchObject([{ code: 'pattern-backtracks-exponentially', canProceed: false }]);
		expect(patternBacktrackingRecords(word(patched), NO_NODES)).toEqual([]);
		const before = new RegExp(`^(?:${upstream})$`, 's');
		const after = new RegExp(`^(?:${patched})$`, 's');
		let texts = [''];
		for (let length = 0; length < 7; length++) {
			texts = texts.flatMap((text) => ['\\', '\n', '\r', 'a'].map((char) => text + char));
			for (const text of texts) expect(after.test(`//${text}`), JSON.stringify(text)).toBe(before.test(`//${text}`));
		}
	});

	it('is silent for an extras run that splits each text one way', () => {
		expect(patternBacktrackingRecords(extras('[0-9]+_?'), NO_NODES)).toEqual([]);
	});
});
