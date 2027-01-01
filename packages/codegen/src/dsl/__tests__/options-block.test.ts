import { describe, it, expect } from 'vitest';
import { lineMayEndAfter, linesEndInBracketsOnly, listsMayBreak, readOptionsBlock, runDeclarationsOf } from '../wire/options-block.ts';
import { preference } from '../primitives/preference.ts';

const KINDS = new Set(['block', 'keyword_argument', 'object_type']);

describe('readOptionsBlock', () => {
	it('reads a virtual kind as a label', () => {
		const out = readOptionsBlock({ body: { before: preference('indent') } }, KINDS);
		expect(out.declarations).toEqual([{ path: 'body/before', arm: 'indent' }]);
		expect(out.labels).toEqual([]);
	});

	it('reads a kind-relative declaration as a full address', () => {
		const out = readOptionsBlock({ keyword_argument: { '"="/before': preference('tight') } }, KINDS);
		expect(out.declarations).toEqual([{ path: 'keyword_argument/"="/before', arm: 'tight' }]);
	});

	it('reads a binding from an address to a label', () => {
		const out = readOptionsBlock(
			{
				body: { before: preference('indent') },
				_labels: { 'block/"{"/after': 'body/before' }
			},
			KINDS
		);
		expect(out.labels).toEqual([{ address: 'block/"{"/after', label: 'body/before' }]);
	});

	it('keeps membership and default separate', () => {
		const out = readOptionsBlock(
			{
				assignment: { before: preference('space') },
				keyword_argument: { '"="/before': preference('tight') },
				_labels: { 'keyword_argument/"="/before': 'assignment/before' }
			},
			KINDS
		);
		expect(out.declarations).toContainEqual({ path: 'keyword_argument/"="/before', arm: 'tight' });
		expect(out.labels).toEqual([{ address: 'keyword_argument/"="/before', label: 'assignment/before' }]);
	});

	it('rejects a label whose root is a real kind', () => {
		expect(() =>
			readOptionsBlock(
				{
					block: { before: preference('space') },
					_labels: { 'object_type/opening:/after': 'block/before' }
				},
				KINDS
			)
		).toThrow(/label 'block\/before' names the kind 'block'/);
	});

	it('rejects a binding naming no declared label', () => {
		expect(() => readOptionsBlock({ _labels: { 'block/"{"/after': 'body/before' } }, KINDS)).toThrow(/names no label/);
	});

	it('treats an unknown top-level key as a virtual kind', () => {
		const out = readOptionsBlock({ nowhere: { before: preference('tight') } }, KINDS);
		expect(out.declarations).toEqual([{ path: 'nowhere/before', arm: 'tight' }]);
	});

	it('rejects a value that is not a preference', () => {
		expect(() => readOptionsBlock({ body: { before: 'indent' } }, KINDS)).toThrow(/takes preference\(arm\)/);
	});

	it('reads a run address as a run of the list slot, by the kind that ends it', () => {
		const out = readOptionsBlock(
			{
				block: {
					'statements:/(_)/run/after': preference('blankline'),
					'statements:/(keyword_argument)/run/after': preference('newline'),
					'statements:/(keyword_argument)/after': preference('space')
				}
			},
			KINDS
		);
		expect(runDeclarationsOf(out.declarations)).toEqual([
			{ path: 'block/statements:/(_)/run/after', kind: 'block', slot: 'statements', item: '_' },
			{ path: 'block/statements:/(keyword_argument)/run/after', kind: 'block', slot: 'statements', item: 'keyword_argument' }
		]);
	});

	it('refuses a run address that names no list slot or no kind', () => {
		const run = (kind: string, relative: string) => runDeclarationsOf(readOptionsBlock({ [kind]: { [relative]: preference('blankline') } }, KINDS).declarations);
		expect(() => run('block', 'run/after')).toThrow(/a run is declared as/);
		expect(() => run('block', 'statements:/(_)/run/before')).toThrow(/a run is declared as/);
		expect(() => run('_', 'statements:/(_)/run/after')).toThrow(/a run is declared as/);
	});
});

describe('lineMayEndAfter', () => {
	it('reads the closing texts the layout names, and none where it names none', () => {
		expect(lineMayEndAfter({ newline: 'lists', lineMayEndAfter: [';', ','] })).toEqual([';', ',']);
		expect(lineMayEndAfter({ lineMayEndAfter: [')'] })).toEqual([')']);
		expect(lineMayEndAfter({ newline: 'lists' })).toEqual([]);
		expect(lineMayEndAfter(undefined)).toEqual([]);
	});

	it('refuses a text a comment can’t go past', () => {
		expect(() => lineMayEndAfter({ lineMayEndAfter: ['}'] })).toThrow(/layout takes/);
		expect(() => lineMayEndAfter({ lineMayEndAfter: ';' })).toThrow(/layout takes/);
	});
});

describe('listsMayBreak', () => {
	it('reads a layout block that puts a newline in lists', () => {
		expect(listsMayBreak({ newline: 'lists' })).toBe(true);
		expect(listsMayBreak(undefined)).toBe(false);
	});

	it('refuses any other layout block', () => {
		expect(() => listsMayBreak({ newline: 'everywhere' })).toThrow(/layout takes \{ newline: 'lists' \}/);
		expect(() => listsMayBreak({ width: 80 })).toThrow(/layout takes/);
		expect(() => listsMayBreak('lists')).toThrow(/layout takes/);
	});
});

describe('linesEndInBracketsOnly', () => {
	const bracketed = { newline: { outside: '\\', within: '' } };

	it('reads a newline that says what stands before a break outside of brackets and within them', () => {
		expect(linesEndInBracketsOnly(bracketed)).toBe(true);
		expect(linesEndInBracketsOnly({ newline: 'lists' })).toBe(false);
		expect(linesEndInBracketsOnly(undefined)).toBe(false);
		expect(listsMayBreak(bracketed)).toBe(false);
	});

	it('refuses a newline that says only part of it', () => {
		expect(() => linesEndInBracketsOnly({ newline: { outside: '\\' } })).toThrow(/layout takes/);
		expect(() => linesEndInBracketsOnly({ newline: { outside: '\\', within: '', else: '' } })).toThrow(/layout takes/);
		expect(() => linesEndInBracketsOnly({ newline: { outside: 1, within: '' } })).toThrow(/layout takes/);
	});
});
