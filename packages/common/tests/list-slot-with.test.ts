import { describe, expect, it } from 'vitest';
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
	forms: [STORED, 71, NODE_BACKED],
	units: [STORED, 71]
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

	it('builds the list from a number when the slot admits no other kind', () => {
		const { units: _units, ...bare } = spec;
		expect(listSlotWith({}, [STORED], bare, set as never)).toEqual({ $type: LIST, items: [STORED] });
	});
});
