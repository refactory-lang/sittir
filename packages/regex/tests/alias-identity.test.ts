import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { coordinateOf } from '../../common/src/node-data.ts';
import regex from '../src/index.ts';

describe.each(['arena', 'object'] as const)('a regex alias over a visible kind keeps its own identity, %s storage', (nodeStorage) => {
	it('builds a property name from text as a property name', async () => {
		using rx = await createEngine(regex, { nodeStorage });
		const built = rx.build.unicodePropertyValueExpression({ unicodePropertyValueExpressionGroup: { unicodePropertyName: 'Script' }, unicodePropertyValue: 'Greek' });
		expect(built.unicodePropertyValueExpressionGroup()!.unicodePropertyName().$type).toBe(rx.kinds.UnicodePropertyName);
	});

	it("names the alias's builder where a strict slot refuses the storage's node", async () => {
		using rx = await createEngine(regex, { nodeStorage, api: 'strict', verifyStructure: 'runtime' });
		const root = rx.parse('\\p{Script=Greek}');
		const [group] = [...rx.query(root).$descendants.ofType(rx.kinds.UnicodePropertyValueExpressionGroup)];
		if (!rx.is.unicodePropertyValueExpressionGroup(group!)) throw new Error('expected a property group');
		const edit = group.$with as unknown as { unicodePropertyName(name: unknown): unknown };
		expect(() => edit.unicodePropertyName(rx.build.unicodePropertyValue('Script'))).toThrow('takes buildUnicodePropertyName(…), not a node of kind');
		expect(() => edit.unicodePropertyName(rx.build.unicodePropertyName('Script'))).not.toThrow();
	});

	it('holds an escaped dash in its row as the identity escape the read stamps', async () => {
		using rx = await createEngine(regex, { nodeStorage });
		const root = rx.parse('[\\-\\.]');
		const atoms = [...rx.query(root).$descendants.ofType(rx.kinds.IdentityEscape)];
		expect(atoms.map((atom) => String(rx.render(atom as never)))).toEqual(['\\-', '\\.']);
		for (const atom of atoms) expect(coordinateOf(atom as object)?.$type ?? (atom as { $type: number }).$type).toBe(rx.kinds.IdentityEscape);
	});
});
