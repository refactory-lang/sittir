import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import python from '../src/index.ts';

describe('unwrapped read data in arena storage', () => {
	it.each([1, Infinity])('is refused by a builder, a setter and a draft, which say to parse it (read to depth %s)', async (depth) => {
		using engine = await createEngine(python);
		const { root } = engine.diagnostics.parseAndRead('x = g(a, b)\n', { depth });
		const [statement] = [(root as unknown as { readonly _statements: unknown })._statements].flat() as never[];
		const returned = () => engine.build.returnStatement(engine.build.identifier('y'));
		const refusal = /engine\.parse/;

		expect(() => engine.build.returnStatement(statement!)).toThrow(refusal);
		expect(() => returned().$with.expressions(statement!)).toThrow(refusal);
		expect(() => returned().$withEdits((draft) => void (draft.expressions = statement!))).toThrow(refusal);
	});
});
