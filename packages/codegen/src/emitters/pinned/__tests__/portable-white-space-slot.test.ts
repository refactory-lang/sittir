import { describe, expect, it } from 'vitest';
import type { PortableSlotRoute } from '@semmetree/model/portable-table';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import { projectThroughPin, readArm } from './support.ts';

const [TEXT, WORD, SPACES] = [8, 9, 10];

const elements: PortableSlotRoute = { name: 'elements', steps: [{ key: 'elements' }], multiple: true, list: true, seats: [{ at: [TEXT, 'elements'], kinds: [WORD], many: true }] };

const projected = (admitsOnlyWhitespace: readonly number[]) =>
	projectThroughPin({
		root: TEXT,
		arms: [readArm(TEXT, [elements])],
		querySlots: { [TEXT]: [['spaces', 0, undefined, '_spaces'], ['elements', 1, undefined, '_elements']] },
		slots: { [TEXT]: { spaces: { number: 0, kinds: [SPACES] }, elements: { number: 1, kinds: [WORD], many: true } } },
		admitsOnlyWhitespace
	});

describe.skipIf(!isBootstrapped(bootstrapDir()))('a slot no path reads', () => {
	it('keeps the node whole when it holds text', () => {
		expect(projected([]).text).toContain("? 'spaces' : undefined");
	}, 150_000);

	it('says nothing when its token admits only white space, so the node is read by its other slots', () => {
		const { text, diagnostics } = projected([SPACES]);
		expect(diagnostics).toEqual([]);
		expect(text).not.toContain("'spaces'");
	}, 150_000);
});
