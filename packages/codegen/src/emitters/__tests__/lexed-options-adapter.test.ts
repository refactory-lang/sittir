import { describe, expect, it } from 'vitest';
import { emitReadyModel } from '../../__tests__/helpers/emit-ready-model.ts';
import { looseModule } from '../../__tests__/helpers/loose-module.ts';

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
		const { loose, kinds } = looseModule({ grammar: 'python', nodeMap: model.nodeMap, generatedIdTables: model.generatedIdTables });
		const start = { $type: kinds.StringStart, prefix: 'r', secondPrefix: 'b', quote: '"' };
		expect(loose.coerceToString!({ stringStart: start })).toMatchObject({
			builder: 'buildString',
			args: [{ stringStart: { builder: 'buildStringStart', args: [{ prefix: 'r', secondPrefix: 'b' }, { quote: '"' }] } }, undefined]
		});
	}, COMPILE_TIMEOUT);
});
