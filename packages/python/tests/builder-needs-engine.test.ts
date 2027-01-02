import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import python from '../src/index.ts';
import { buildIdentifier, buildReturnStatement } from '../src/factories/raw.ts';
import { ir } from '../src/ir.ts';

const refusal = /runs only inside an engine: build through engine\.build/;

describe.each(['arena', 'object'] as const)('a builder of an engine storing nodes as %s', (nodeStorage) => {
	it('builds through engine.build, and refuses to run outside the engine', async () => {
		using engine = await createEngine(python, { nodeStorage });
		const built = engine.build.returnStatement(engine.build.identifier('a'));

		expect(built.$render().toString()).toBe('return a');
		expect(() => buildIdentifier('a')).toThrow(refusal);
		expect(() => buildReturnStatement()).toThrow(refusal);
		expect(() => ir.identifier('a')).toThrow(refusal);
	});

	it('builds a comment through engine.trivia as its own node', async () => {
		using engine = await createEngine(python, { nodeStorage });
		const comment = engine.trivia.comment!('# a') as never;
		const statement = engine.build.returnStatement(engine.build.identifier('a'));

		expect(statement.$trivia.with({ leading: [comment] }).$render().toString()).toBe('# a\nreturn a');
	});
});
