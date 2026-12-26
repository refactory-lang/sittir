import { describe, expect, it } from 'vitest';
import { Source } from '../src/source.ts';
import { SOURCE } from '../src/source-stamp.ts';
import { listSlotWith } from '../src/utils.ts';

const LIST = 9;
const STORED = 70;
const NODE_BACKED = 1;

const spec = {
	slot: 'list',
	kind: LIST,
	items: 'items',
	optional: true,
	make: (...items: unknown[]) => ({ $type: LIST, items }),
	forms: (kind: number) => kind === STORED || kind === 71 || kind === NODE_BACKED,
	units: (kind: number) => kind === STORED || kind === 71
};

const set = (value: unknown): unknown => value;

describe('a list slot setter given one argument that is a kind the slot admits', () => {
	it('sets a stored kind id whole', () => {
		expect(listSlotWith({}, [STORED], spec, set as never)).toBe(STORED);
		expect(listSlotWith({}, [71], spec, set as never)).toBe(71);
	});

	it('sets a node of an admitted kind whole', () => {
		const node = { $type: STORED };
		expect(listSlotWith({}, [node], spec, set as never)).toBe(node);
	});

	it('builds the list from the id of a kind that needs a node', () => {
		expect(listSlotWith({}, [NODE_BACKED], spec, set as never)).toEqual({ $type: LIST, items: [NODE_BACKED] });
	});

	it('builds the list from any other number', () => {
		expect(listSlotWith({}, [72], spec, set as never)).toEqual({ $type: LIST, items: [72] });
	});

	it('builds the list from an array alone where the slot takes only arrays as items', () => {
		const { units: _units, forms: _forms, ...rest } = spec;
		const arrays = { ...rest, arrays: true as const };
		expect(listSlotWith({}, [[1, 2]], arrays, set as never)).toEqual({ $type: LIST, items: [1, 2] });
		expect(listSlotWith({}, [72], arrays, set as never)).toBe(72);
		expect(listSlotWith({}, ['text'], arrays, set as never)).toBe('text');
		expect(listSlotWith({}, [], { ...arrays, optional: false }, set as never)).toBeUndefined();
	});

	it('keeps a lone node its own list gave as that list\'s item, where only an array means items', () => {
		const { units: _units, forms: _forms, ...rest } = spec;
		const list = (...items: unknown[]) => ({ $type: LIST, [SOURCE]: Source.Factory, items: () => items });
		const inner = list();
		const held = { ...list(inner), $with: { items: (...items: unknown[]) => ({ $type: LIST, items }) } };
		const holder = { list: () => held };
		const arrays = { ...rest, arrays: true as const, nests: true };
		expect(listSlotWith(holder, [inner], arrays, set as never)).toEqual({ $type: LIST, items: [inner] });
		const other = list();
		expect(listSlotWith(holder, [other], arrays, set as never)).toBe(other);
		expect(listSlotWith(holder, ['text'], arrays, set as never)).toBe('text');
	});

	it('builds one list for a node that goes into the list, and none where the slot holds one', () => {
		const node = (type: number) => ({ $type: type, [SOURCE]: Source.Factory });
		const built: string[] = [];
		const listOf = (by: string) => (...items: unknown[]) => {
			built.push(by);
			return { ...node(LIST), items: () => items };
		};
		const wrapped = { ...node(71) };
		const place = (value: unknown, itemsOf?: number): unknown => ((value as { $type: number }).$type === 2 ? wrapped : itemsOf === LIST ? value : listOf('placed')(value));
		const seated = { ...spec, make: listOf('made'), place };
		const item = node(3);
		expect((listSlotWith({}, [item], seated, set as never) as { items: () => unknown }).items()).toEqual([item]);
		expect(built.splice(0)).toEqual(['made']);
		const holder = { list: () => ({ ...listOf('held')(), $with: { items: listOf('kept') } }) };
		expect((listSlotWith(holder, [item], seated, set as never) as { items: () => unknown }).items()).toEqual([item]);
		expect(built.splice(0)).toEqual(['held', 'kept']);
		expect(listSlotWith(holder, [node(2)], seated, set as never)).toBe(wrapped);
	});

	it('builds the list from a number when the slot admits no other kind', () => {
		const { units: _units, ...bare } = spec;
		expect(listSlotWith({}, [STORED], bare, set as never)).toEqual({ $type: LIST, items: [STORED] });
	});
});
