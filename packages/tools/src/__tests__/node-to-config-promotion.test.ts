import { afterAll, describe, expect, it } from 'vitest';
import { nodeToConfig, type SlotAccessorOf, disposeNativeEngines } from '../validate/common.ts';

const accessorOf: SlotAccessorOf = (typeId) => ({ kind: String(typeId), slots: [], accessors: {}, separator: false, nullary: false });
import { validateFactoryStorage } from '../validate/factory-storage.ts';

afterAll(disposeNativeEngines);

function makeFactorySlots(
	kind: string,
	slots: Record<
		string,
		{
			propertyName: string;
			unnamed: boolean;
			slotCount: number;
			required: boolean;
			multiple: boolean;
			nonEmpty: boolean;
		}
	>
) {
	return { [kind]: slots };
}

const KINDS = ['identifier', 'single_field_parent', 'repeat_field_parent'];
const id = (kind: string): number => KINDS.indexOf(kind) + 1;
const kindNameFromId = (kindId: number): string | undefined => KINDS[kindId - 1];

describe('nodeToConfig field promotion', () => {
	it('uses named slot metadata instead of payload shape for singular and repeated config slots', () => {
		const leaf = { $type: id('identifier'), $text: 'x' };

		const singularConfig = nodeToConfig(
			{
				$type: id('single_field_parent'),
				
				_value: [leaf]
			} as never,
			{
				kindNameFromId,
				accessorOf,
				factorySlots: makeFactorySlots('single_field_parent', {
					value: {
						propertyName: 'value',
						unnamed: false,
						slotCount: 1,
						required: true,
						multiple: false,
						nonEmpty: false
					}
				})
			}
		);

		const repeatedConfig = nodeToConfig(
			{
				$type: id('repeat_field_parent'),
				
				_items: leaf
			} as never,
			{
				kindNameFromId,
				accessorOf,
				factorySlots: makeFactorySlots('repeat_field_parent', {
					items: {
						propertyName: 'items',
						unnamed: false,
						slotCount: 1,
						required: true,
						multiple: true,
						nonEmpty: true
					}
				})
			}
		);

		expect(singularConfig.value).toEqual(leaf);
		expect(repeatedConfig.items).toEqual([leaf]);
	});

	it('keeps python argument_list factory reconstruction from re-emitting double-wrapped unnamed children', async () => {
		const result = await validateFactoryStorage('python', 'native');
		const regression = result.errors.find(
			(error) =>
				error.kind === 'argument_list' &&
				error.entry === 'Matching specific values' &&
				error.message === 're-parse error: "((,\\"Goodbye!\\",))"'
		);

		expect(regression).toBeUndefined();
	}, 60000);
});
