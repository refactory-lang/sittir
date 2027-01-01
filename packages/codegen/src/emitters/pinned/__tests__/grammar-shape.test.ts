import { describe, expect, it } from 'vitest';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import { formatSource } from '../../../format-source.ts';
import type { GrammarShapeEmitInput } from '../../inputs/grammar-shape.ts';
import { emitThroughPin } from './support.ts';

const written = async (shape: GrammarShapeEmitInput['shape']): Promise<string> => {
	const { text, diagnostics } = emitThroughPin('grammar-shape.ts', { constName: 'xGrammarShape', typeName: 'XGrammarShape', shape });
	expect(diagnostics).toEqual([]);
	return formatSource('grammar-shape.ts', text!);
};

describe.skipIf(!isBootstrapped(bootstrapDir()))('a grammar shape through the pinned builders', () => {
	it('writes each JSON value as its literal, quoting keys and escaping strings that need it', async () => {
		const shape = { name: 'x', rules: { a: { type: 'PREC', value: -1, 'key-b': [true, false, null, 0, "'\\\né"] } }, supertypes: [] };
		expect(await written(shape)).toBe(
			"import type { GrammarJson } from '@semmetree/model/grammar-json';\nexport const xGrammarShape = {\n\tname: 'x',\n\trules: { a: { type: 'PREC', value: -1, 'key-b': [true, false, null, 0, \"'\\\\\\n\\u00e9\"] } },\n\tsupertypes: []\n} as const satisfies GrammarJson;\n\nexport type XGrammarShape = typeof xGrammarShape;\n"
		);
	});

	it('writes a grammar with no rules', async () => {
		expect(await written({ name: 'x', rules: {}, supertypes: [] })).toBe(
			"import type { GrammarJson } from '@semmetree/model/grammar-json';\nexport const xGrammarShape = { name: 'x', rules: {}, supertypes: [] } as const satisfies GrammarJson;\n\nexport type XGrammarShape = typeof xGrammarShape;\n"
		);
	});
});
