import { describe, expect, it } from 'vitest';
import type { PortableSlotRoute } from '@semmetree/model/portable-table';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import { projectThroughPin, readArm } from './support.ts';

const [NAMES, CASES, WORD, CASE, NUMBER] = [21, 22, 9, 30, 10];

const words: PortableSlotRoute = { name: 'elements', steps: [{ key: 'items' }], multiple: true, list: true, seats: [{ at: [NAMES, 'items'], kinds: [WORD], many: true }] };
const numbers: PortableSlotRoute = {
	name: 'elements',
	steps: [{ key: 'items' }],
	multiple: true,
	list: true,
	seats: [{ at: [CASE, 'content'], kinds: [NUMBER], within: [{ builder: 'case', key: 'content' }], many: true }]
};

const projected = (held: readonly number[] = [WORD, CASE]) =>
	projectThroughPin({
		root: NAMES,
		arms: [readArm(NAMES, [words]), readArm(CASES, [numbers])],
		querySlots: { [NAMES]: [['items', 0, undefined, '_items']], [CASES]: [['items', 0, undefined, '_items']], [CASE]: [['content', 0, undefined, '_content']] },
		folds: { [NAMES]: [CASES] },
		slots: {
			[NAMES]: { items: { number: 0, kinds: held, many: true } },
			[CASES]: { items: { number: 0, kinds: [CASE], many: true } },
			[CASE]: { content: { number: 0, kinds: [NUMBER] } }
		}
	});

describe.skipIf(!isBootstrapped(bootstrapDir()))('a list of a kind shown for two grammar kinds, read by itself', () => {
	it('is read as the other kind reads it where one of its items has no seat in the first', () => {
		const { text, diagnostics } = projected();
		expect(diagnostics).toEqual([]);
		const reader = text.slice(text.indexOf(`const file$${NAMES} = `), text.indexOf(`const file$${CASES} = `));
		expect(reader).toContain('fallback_need');
		expect(reader).toMatch(/Array\.isArray\(elements_c0\)\s*\?\s*elements_c0\.every\(\(at: any\) => open\d+\(at\) !== unfit\)\s*:\s*open\d+\(elements_c0\) !== unfit/);
	}, 150_000);

	it('tests no item where the first reads every kind the list can hold', () => {
		const { text, diagnostics } = projected([WORD]);
		expect(diagnostics).toEqual([]);
		expect(text).toContain('const elements_f0 = elements_c0 !== undefined;');
		expect(text).not.toContain('elements_c0.every');
	}, 150_000);
});
