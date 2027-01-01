import { describe, expect, it } from 'vitest';
import { emptyListsKeptApart, type PortableBuildArm, type PortableSlotRoute } from '@semmetree/model/portable-table';

const route = (name: string, stamps: Partial<PortableSlotRoute> = {}): PortableSlotRoute => ({ name, steps: [], multiple: true, list: true, seats: [], ...stamps });
const one = (name: string, ...kinds: number[]): PortableSlotRoute => route(name, { list: false, multiple: false, seats: kinds.length === 0 ? [] : [{ at: [1, name], kinds }] });
const arm = (slots: readonly PortableSlotRoute[], rest: Partial<PortableBuildArm> = {}): PortableBuildArm => ({ kind: 1, when: [], slots, presets: [], modifiers: {}, ...rest }) as PortableBuildArm;

describe('emptyListsKeptApart', () => {
	it('names a list whose missing container the form keeps apart from an empty one', () => {
		expect(emptyListsKeptApart({ arms: [arm([route('arguments', { emptyContainer: true, emptiable: true })])] })).toEqual(['arguments']);
	});

	it('names a list that can be written empty, where the same form stands without it', () => {
		expect(emptyListsKeptApart({ arms: [arm([one('path', 5), route('arguments', { emptiable: true })]), arm([one('path', 5)])] })).toEqual(['arguments']);
	});

	it('leaves out a list whose other form holds other kinds, which is not the same form without it', () => {
		expect(emptyListsKeptApart({ arms: [arm([one('callee', 7), route('typeArguments', { emptiable: true })]), arm([one('callee', 9)])] })).toEqual([]);
	});

	it('leaves out a list whose other form routes other slots', () => {
		expect(emptyListsKeptApart({ arms: [arm([one('name'), route('items', { emptiable: true })]), arm([one('value')])] })).toEqual([]);
	});

	it('leaves out a list a surrounding node holds, which the form without a route reads too', () => {
		expect(emptyListsKeptApart({ arms: [arm([one('type'), route('attributes', { emptiable: true })]), arm([one('type')])], heldSlots: ['attributes'] })).toEqual([]);
	});

	it('leaves out a list that can not be written empty', () => {
		expect(emptyListsKeptApart({ arms: [arm([one('name'), route('attributes')]), arm([one('name')])] })).toEqual([]);
	});

	it('leaves out a list every form routes, which reads [] written or not', () => {
		expect(emptyListsKeptApart({ arms: [arm([route('members', { emptiable: true })]), arm([route('members', { emptiable: true })])] })).toEqual([]);
	});

	it('does not count an arm that takes a text as a form without the list', () => {
		expect(emptyListsKeptApart({ arms: [arm([route('items', { emptiable: true })]), arm([], { text: 'none' })] })).toEqual([]);
	});
});
