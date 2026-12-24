import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';

const engines = {
	arena: await sharedEngine(() => createEngine(language, { nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { nodeStorage: 'object' }))
};

describe.each(Object.entries(engines))('the names a pattern declares, in %s storage', (_, engine) => {
	it.each([
		['if (p is var (x, y)) { }', ['x', 'y']],
		['if (p is var (x, (y, z))) { }', ['x', '(y, z)']],
		['if (p is var (x, _)) { }', ['x', '_']],
		['switch (p) { case var (x, y): break; }', ['x', 'y']]
	])('reads and writes each name of %s', (source, names) => {
		const root = engine.parse(source);
		expect(root.$errors).toHaveLength(0);
		const [designation] = [...engine.query(root).$descendants.ofType(engine.kinds.ParenthesizedVariableDesignation)];
		expect(designation!.variableDesignations()).toHaveLength(names.length);
		expect(engine.diagnostics.renderTemplates(designation!)).toBe(`(${names.join(', ')})`);
	});

	it.each(['x is var (a, b)', 'x is var ((a, b), c)', 'x is A(var (a, b))'])('builds %s again, spaced as dotnet format writes it', (pattern) => {
		const root = engine.parse(`if (${pattern}) { }`);
		const [test] = [...engine.query(root).$descendants.ofType(engine.kinds.IsPatternExpression)];
		expect(engine.diagnostics.renderTemplates(test!)).toBe(pattern);
	});
});
