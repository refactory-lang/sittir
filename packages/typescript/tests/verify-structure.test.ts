import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import typescript from '../src/index.ts';

const trusting = await createEngine(typescript);
const trustingStrict = await createEngine(typescript, { api: 'strict' });
const verifying = await createEngine(typescript, { verifyStructure: 'runtime' });
const verifyingStrict = await createEngine(typescript, { verifyStructure: 'runtime', api: 'strict' });

type Rebuildable = { $render(): string; $with: { declarators(...items: never[]): { $render(): string } } };
const declaration = (engine: typeof trusting): Rebuildable =>
	[...engine.parse('let a = 1;\n').$query().$descendants.ofType(engine.kinds.LexicalDeclaration)][0] as unknown as Rebuildable;

describe('verifyStructure', () => {
	it("refuses a strict build that leaves a required slot empty, in 'runtime' mode at the call", () => {
		expect(() => (verifyingStrict.build.expressionStatement as unknown as () => unknown)()).toThrow("Missing required slot 'expression' on expression_statement");
	});

	it("refuses a $with that empties a non-empty list, in 'runtime' mode at the call", () => {
		expect(() => declaration(verifying).$with.declarators()).toThrow('lexical_declaration.declarators: requires at least one element');
	});

	it('trusts the types by default: the build and the rebuild stand, and the render refuses them natively', () => {
		expect(() => (trustingStrict.build.expressionStatement as unknown as () => { $render(): string })().$render()).toThrow('Missing field `_expression`');
		expect(() => declaration(trusting).$with.declarators().$render()).toThrow(/a repeat1 list holds no item on LexicalDeclarationNode\._declarators/);
	});
});
