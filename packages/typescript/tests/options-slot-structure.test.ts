import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { scopeBuilders } from '@semmetree/common/engine';
import * as raw from '../src/factories/raw.ts';
import typescript from '../src/index.ts';

describe('a runtime engine holds an options slot to what its storage takes', () => {
	it('refuses a statement passed where the static block takes its options, naming the slot', async () => {
		const ts = await createEngine(typescript, { verifyStructure: 'runtime' });
		const tsStrict = await createEngine(typescript, { verifyStructure: 'runtime', api: 'strict' });
		const statement = tsStrict.build.expressionStatement(tsStrict.build.identifier('x'));
		const misordered = tsStrict.build.classStaticBlock as (...args: unknown[]) => unknown;
		expect(() => misordered({ terminator: ts.kinds.AutomaticSemicolon }, statement)).toThrow('ClassStaticBlock.terminator: takes one of "\\n", not a function');
		expect(tsStrict.render(tsStrict.build.classStaticBlock(tsStrict.build.statementBlock(statement))).toString().replace(/\s+/g, ' ')).toContain('static { x; }');
	});
});

describe('a runtime engine holds a separated list\'s elements to what their storage takes', () => {
	it('refuses a boolean or a function element, through the list builder and through its forwarding owner', async () => {
		const tsStrict = await createEngine(typescript, { verifyStructure: 'runtime', api: 'strict' });
		const loose = (builder: unknown) => builder as (...args: unknown[]) => unknown;
		for (const builder of [tsStrict.build.types, tsStrict.build.typeArguments]) {
			expect(() => loose(builder)(false)).toThrow('a strict factory takes a built node, not a boolean');
			expect(() => loose(builder)(() => 1)).toThrow('a strict factory takes a built node, not a function');
		}
	});
});

describe('a runtime engine holds an alias envelope\'s content to what its storage takes', () => {
	it('refuses a boolean, a function or a string where an alias holds a built node', async () => {
		const ts = await createEngine(typescript, { verifyStructure: 'runtime' });
		const { buildLhsExpression } = scopeBuilders(ts, raw);
		const loose = buildLhsExpression as unknown as (...args: unknown[]) => unknown;
		expect(() => loose(false)).toThrow('LhsExpression.content: a strict factory takes a built node, not a boolean');
		expect(() => loose(() => 1)).toThrow('LhsExpression.content: a strict factory takes a built node, not a function');
		expect(ts.render(buildLhsExpression(ts.build.identifier('T'))).toString()).toBe('T');
	});
});
