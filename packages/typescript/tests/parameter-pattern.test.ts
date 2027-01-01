import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import typescript from '../src/index.ts';

const engines = await Promise.all(
	(['arena', 'object'] as const).flatMap((nodeStorage) =>
		(['compileTimeOnly', 'runtime'] as const).map(async (verifyStructure) => ({
			nodeStorage,
			verifyStructure,
			ts: await sharedEngine(() => createEngine(typescript, { nodeStorage, verifyStructure }))
		}))
	)
);

describe.each(engines)('a built parameter pattern on $nodeStorage storage ($verifyStructure)', ({ ts }) => {
	const t = ts.build;
	const pattern = () => t.objectPattern(t.pairPattern({ key: 'build', value: 'ir' }));

	it('stores the same name as the parser and renders it in a parenthesized arrow', () => {
		const source = 'f((_, { build: ir }) => 1);';
		const parsed = ts.parse(source);
		const [, parameter] = parsed.$query().$descendants.ofType(ts.kinds.RequiredParameter);
		const built = t.requiredParameter({ name: pattern() });
		expect(built.name().$type).toBe(ts.kinds.LhsExpression);
		expect(built.name().$type).toBe(parameter!.name().$type);
		expect(String(ts.render(built))).toBe('{ build: ir }');
		const arrow = t.arrowFunction.callSignature({
			parameters: t.formalParameters(t.formalParametersElements(t.requiredParameter({ name: '_' }), built)),
			body: t.number(1)
		});
		expect(String(ts.render(arrow))).toBe('(_, { build: ir }) => 1');
		expect(String(ts.render(parsed)).trim()).toBe(source);
	});

	it('wraps array patterns and built identifiers', () => {
		expect(String(ts.render(t.optionalParameter({ name: t.arrayPattern('x') })))).toBe('[x]?');
		expect(String(ts.render(t.requiredParameter({ name: t.identifier('x') })))).toBe('x');
	});

	it('preserves explicit left-hand sides and rest patterns', () => {
		expect(String(ts.render(t.requiredParameter({ name: t.lhsExpression(pattern()) })))).toBe('{ build: ir }');
		expect(String(ts.render(t.requiredParameter({ name: t.restPattern('args') })))).toBe('...args');
	});

	it('keeps a directly admitted object pattern as the variable name', () => {
		const variable = t.variableDeclaratorPlain({ name: pattern(), value: 'x' });
		expect(variable.name().$type).toBe(ts.kinds.ObjectPattern);
		expect(String(ts.render(t.lexicalDeclaration({ kind: 'const', declarators: [variable] })))).toBe('const { build: ir } = x;');
	});
});
