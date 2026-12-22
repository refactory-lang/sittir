import { describe, expect, it } from 'vitest';
import { emitReadyModel } from '../../__tests__/helpers/emit-ready-model.ts';
import { FromEmitter } from '../from.ts';
import { printTypesInput } from '../types.ts';

const COMPILE_TIMEOUT = 240_000;

describe('a lexed kind with registered options and no coercer', () => {
	it('is built from its config when its factory takes one, with two input slots', async () => {
		const model = await emitReadyModel('python');
		const original = model.nodeMap.nodes.get('string_start') as unknown as {
			slots: readonly { propertyName: string; registeredOption?: unknown }[];
			configSlots: readonly unknown[];
		};
		const input = original.slots.find((slot) => slot.registeredOption === undefined)!;
		const second = Object.create(input, { propertyName: { value: 'secondPrefix' }, name: { value: 'second_prefix' } }) as typeof input;
		const widened = Object.create(original, {
			slots: { value: [...original.slots, second] },
			configSlots: { value: [...original.configSlots, second] }
		});
		model.nodeMap.nodes.set('string_start', widened);
		const from = printTypesInput(new FromEmitter({ grammar: 'python', nodeMap: model.nodeMap, generatedIdTables: model.generatedIdTables }).finalize());
		expect(from).toContain(`"string_start": (rest, options) => {`);
		expect(from).toContain(`return F.buildStringStart((typeof rest === 'object' && rest !== null ? rest : {}) as never, _options as never);`);
	}, COMPILE_TIMEOUT);
});

describe('the emitted option lookup tables', () => {
	it('hold no inherited object member', async () => {
		const model = await emitReadyModel('python');
		const from = printTypesInput(new FromEmitter({ grammar: 'python', nodeMap: model.nodeMap, generatedIdTables: model.generatedIdTables }).finalize());
		expect(from).toContain('Object.assign(Object.create(null), _fromOptionedRows)');
		expect(from).toContain('const _slotKeys: { readonly [kind: string]: readonly string[] | undefined } = Object.assign(Object.create(null), {');
	}, COMPILE_TIMEOUT);
});
