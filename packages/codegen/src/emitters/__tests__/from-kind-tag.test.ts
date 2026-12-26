import { describe, expect, it } from 'vitest';
import { looseModule } from '../../__tests__/helpers/loose-module.ts';
import { makeMinimalNodeMap, withGeneratedIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';

describe('a `$type` tag is a kind id', () => {
	const { loose, kinds } = looseModule({ grammar: 'synth', ...withGeneratedIdTables((kindEntries) => makeMinimalNodeMap(kindEntries)) });

	it('names the kind a config is built as', () => {
		expect(loose.coerceToCallExpression!({ callee: { $type: kinds.Identifier, text: 'f' } })).toMatchObject({ builder: 'buildCallExpression', args: [{ callee: { builder: 'buildIdentifier', args: ['f'] } }] });
	});

	it('is refused, naming the slot, when it is a name or a kind the slot does not take', () => {
		for (const $type of ['identifier', kinds.KwFn]) expect(() => loose.coerceToCallExpression!({ callee: { $type, text: 'f' } })).toThrow(`CallExpression.callee: takes _expression, not ${JSON.stringify({ $type, text: 'f' })}`);
	});

	it('is not read from a `kind` key', () => {
		expect(loose.coerceToCallExpression!({ callee: { kind: kinds.Identifier, text: 'f' } })).toMatchObject({ args: [{ callee: { builder: 'buildCallExpression' } }] });
	});
});
