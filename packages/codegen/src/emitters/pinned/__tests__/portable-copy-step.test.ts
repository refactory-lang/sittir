import { describe, expect, it } from 'vitest';
import type { PortableSlotRoute } from '@sittir/model/portable-table';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import { projectThroughPin, readArm } from './support.ts';

const [HOLDER, WORD, LIST, COPY, ITEM] = [8, 9, 21, 22, 10];

const word: PortableSlotRoute = { name: 'parameters', steps: [{ key: 'list' }], multiple: false, seats: [{ at: [HOLDER, 'list'], kinds: [WORD] }], reads: [WORD] };
const items: PortableSlotRoute = {
	name: 'parameters',
	steps: [{ key: 'list', builder: 'list', kinds: [COPY] }, { key: 'items' }],
	multiple: false,
	list: true,
	seats: [{ at: [COPY, 'items'], kinds: [ITEM], many: true }]
};

const projected = () =>
	projectThroughPin({
		root: HOLDER,
		arms: [readArm(HOLDER, [word, items])],
		querySlots: { [HOLDER]: [['list', 0, undefined, '_list']], [LIST]: [['items', 0, undefined, '_items']], [COPY]: [['items', 0, undefined, '_items']] },
		folds: { [LIST]: [COPY] },
		slots: { [HOLDER]: { list: { number: 0, kinds: [WORD, LIST, COPY] } }, [LIST]: { items: { number: 0, kinds: [ITEM], many: true } }, [COPY]: { items: { number: 0, kinds: [ITEM], many: true } } }
	});

describe.skipIf(!isBootstrapped(bootstrapDir()))('a read that goes on through a narrowed copy of a kind', () => {
	it('takes the node by the kind the copy is shown under, since a parsed node carries that kind', () => {
		const { text, diagnostics } = projected();
		expect(diagnostics).toEqual([]);
		expect(text).toMatch(new RegExp(`valueKinds\\(parameters\\d?_0_read\\)\\s*\\.some\\(\\(kind: number\\) => kind === ${LIST}\\)`));
	}, 150_000);

	it('counts what stands in that node as read, so the holder is not kept whole for it', () => {
		const { text } = projected();
		expect(text).not.toMatch(new RegExp(`\\$type === ${LIST}\\b`));
	}, 150_000);
});
