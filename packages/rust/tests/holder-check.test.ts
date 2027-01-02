import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sharedEngine } from '@semmetree/common/testing';
import { arenaRefOf } from '../../common/src/built-ref.ts';
import { placement } from '../../common/src/built-arena.ts';
import type { Link, RecordHandle } from '../../common/src/handle.ts';
import rust from '../src/index.ts';

const engine = await sharedEngine(() => rust.createEngine({ nodeStorage: 'arena' }));

describe('the check that a value is read under the record that holds it', () => {
	let checked: boolean;
	beforeEach(() => {
		checked = placement.checked;
		placement.checked = true;
	});
	afterEach(() => {
		placement.checked = checked;
	});

	function second() {
		const root = engine.parse('fn a() {}\n\nfn b() { 1; }\n');
		const view = root.statements()[1] as unknown as RecordHandle;
		const { arena } = arenaRefOf(view)!;
		const link = view.$link as Link;
		const at = (holder: Link, word: number, item: number) => () => arena.recordCoordinate(view.$at, view.$type, arena.readOfView(view)!, holder, word, item).$span;
		return { at, link, word: view.$cellWord!, item: view.$item!, record: view.$at, arena };
	}

	it('passes the cell that names the record', () => {
		const { at, link, word, item } = second();
		expect(at(link, word, item)()).toEqual({ start: 11, end: 24 });
	});

	it('refuses an item past the list, another item, and a word that is no slot', () => {
		const { at, link, word, item } = second();
		expect(at(link, word, item - 1)).toThrow(/holds \d+, not \d+/);
		expect(at(link, word, item + 200)).toThrow(/holds undefined, not \d+/);
		expect(at(link, 999, item)).toThrow();
	});

	it('refuses a link that says another start than the record does', () => {
		const { link, word, item, record, arena } = second();
		const { text } = arena.placed(link);
		expect(arena.placed(arena.linkTo(link, word, item, record, text, 11))).toMatchObject({ text, start: 11 });
		expect(() => arena.placed(arena.linkTo(link, word, item, record, text, 12))).toThrow(/starts at 11 of \d+, and its link says at 12/);
	});
});
