import { describe, expect, it } from 'vitest';
import { slotModelOf } from '../../bindings/input.ts';
import { factorySlotMetaOf } from '../node-model-read.ts';

describe('a written slot whose storage collapses its repeat is one value to every reader of the record', () => {
	const cases = [
		['count', false],
		['boolean', false],
		['bitflag', false],
		['verbatim', true]
	] as const;

	it.each(cases)('a repeated %s slot is multiple in a factory config: %s', (storage, multiple) => {
		expect(factorySlotMetaOf({ name: 'dot', accessor: 'dots', multiple: true, storage }).multiple).toBe(multiple);
	});

	it.each(cases)('a repeated %s slot is multiple in the bindings slot model: %s', (storage, multiple) => {
		const model = slotModelOf({ nodes: [{ kind: 'prefix', slots: [{ name: 'dot', accessor: 'dots', multiple: true, storage }] }] }, { rules: {}, supertypes: [] });
		expect(model.get('prefix')!.slots[0]!.multiple).toBe(multiple);
	});
});
