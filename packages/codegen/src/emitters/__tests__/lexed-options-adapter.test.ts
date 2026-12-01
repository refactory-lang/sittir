import { stripTypeScriptTypes } from 'node:module';
import { describe, expect, it } from 'vitest';
import { isNodeValue } from '@sittir/common/utils';
import { emitReadyModel } from '../../__tests__/helpers/emit-ready-model.ts';
import { FromEmitter } from '../from.ts';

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
		const from = new FromEmitter({ grammar: 'python', nodeMap: model.nodeMap, generatedIdTables: model.generatedIdTables }).finalize();
		expect(from).toContain(
			`"string_start": (rest, options) => F.buildStringStart((typeof rest === 'object' && rest !== null ? rest : {}) as never, options as never),`
		);
	}, COMPILE_TIMEOUT);
});

describe('the emitted option lookup tables', () => {
	it('find nothing for a kind named like an inherited object member', async () => {
		const model = await emitReadyModel('python');
		const from = new FromEmitter({ grammar: 'python', nodeMap: model.nodeMap, generatedIdTables: model.generatedIdTables }).finalize();
		const slice = (head: string): string => {
			const start = from.indexOf(head);
			if (start < 0) throw new Error(`no ${head} in the emitted output`);
			return from.slice(start, from.indexOf('\n\n', start));
		};
		const source = stripTypeScriptTypes(
			[
				'const _optionGuards = Object.create(null);',
				'const _fromOptioned = Object.create(null);',
				slice('function _defined('),
				slice('function _slotsOf('),
				slice('function _combineOptions('),
				slice('function _readOptions(')
			].join('\n\n')
		);
		const split = new Function('isNodeValue', `${source}\nreturn _readOptions;`)(isNodeValue) as (kind: string, rest: unknown) => { slots: unknown; given: unknown };
		for (const kind of ['constructor', 'toString', 'hasOwnProperty', '__proto__']) {
			const config = { slot: 1 };
			expect(split(kind, config)).toEqual({ slots: config, given: undefined });
		}
	}, COMPILE_TIMEOUT);
});

