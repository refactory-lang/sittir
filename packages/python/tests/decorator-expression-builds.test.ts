import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableOn, sharedEngine } from '@sittir/common/testing';
import python from '../src/index.ts';
import type { portableBuild } from '../src/portable/build.ts';

const engine = await sharedEngine(() => createEngine(python, { api: 'strict' }));
const runtime = await portableOn(engine);

export const decorated: Parameters<typeof portableBuild.statement.if>[0] = {
	$path: 'statement.if',
	condition: 'x',
	statements: [
		{
			$path: 'declaration.function',
			name: 'f',
			parameters: [],
			statements: [],
			decorators: [{ $path: 'expression.binary.arithmetic.add', left: 'a', right: 'b' }]
		}
	]
};

describe('a decorator holds any expression, which its decorated definition fills', () => {
	it('builds an expression decorator, read or written out', () => {
		const source = 'if x:\n    @a + b\n    def f():\n';
		const [top] = (runtime.read(engine.parse(source)) as unknown as { readonly statements: readonly object[] }).statements;
		expect(String(engine.render(runtime.build(top!) as never))).toBe(source);
		expect(String(engine.render(runtime.build(decorated) as never))).toBe(source);
	});
});
