import { describe, expect, it } from 'vitest';
import type { PortableBuildTable, PortableSeat } from '@sittir/model/portable-table';
import { wrapperSeatsDiffering } from '../build.ts';

const wrapped = (outer: string): PortableSeat => ({ at: [9, 'definition'], kinds: [1], within: [{ builder: outer, key: 'items' }, { builder: 'decorated', key: 'definition', slots: [{ name: 'decorators', steps: [{ key: 'decorators' }], multiple: true, seats: [] }] }] });
const table = (...seats: readonly PortableSeat[]): PortableBuildTable => ({
	builders: {},
	paths: { file: { root: true, arms: [{ kind: 2, builder: 'module', when: [], presets: [], modifiers: {}, slots: [{ name: 'statements', steps: [{ key: 'statements' }], multiple: true, seats }] }] } },
	features: []
});

describe('seats that reach one wrapper through a slot', () => {
	it('agree where they leave one chain once the wrapper is dropped', () => {
		expect(wrapperSeatsDiffering(table(wrapped('block'), wrapped('block')))).toEqual([]);
	});

	it('agree where two arms each leave their own chain', () => {
		const [first] = table(wrapped('block')).paths.file!.arms;
		const [second] = table(wrapped('body')).paths.file!.arms;
		const forms: PortableBuildTable = { builders: {}, paths: { file: { root: true, arms: [{ ...first!, when: [{ modifier: 'loud', set: true }] }, { ...second!, when: [{ modifier: 'loud', set: false }] }] } }, features: [] };
		expect(wrapperSeatsDiffering(forms)).toEqual([]);
	});

	it('are reported where an arm admits the wrapper and refuses a kind it can hold', () => {
		const [arm] = table(wrapped('block'), { ...wrapped('block'), kinds: [3] }).paths.file!.arms;
		const tested: PortableBuildTable = { builders: {}, paths: { file: { root: true, arms: [{ ...arm!, when: [{ slot: 'statements', kinds: [1] }] }] } }, features: [] };
		expect(wrapperSeatsDiffering(tested)).toEqual([{ code: 'portable-wrapper-seats-differ', path: 'file', slot: 'statements', kinds: ['9'] }]);
	});

	it('are reported, naming the path and slot, where they leave two', () => {
		expect(wrapperSeatsDiffering(table(wrapped('block'), wrapped('body')))).toEqual([{ code: 'portable-wrapper-seats-differ', path: 'file', slot: 'statements', kinds: ['9'] }]);
	});
});
