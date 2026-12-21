import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime, scopeBuilders } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import python from '../src/index.ts';
import { portableBuild } from '../src/portable/build.ts';

const engine = await sharedEngine(() => createEngine(python, { api: 'strict' }));
const runtime = await portableRuntime(engine);
const generated = scopeBuilders(engine, portableBuild) as unknown as { readonly statement: { readonly if: (input: object) => unknown } };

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
	it('builds an expression decorator through the generated build as the interpreter builds it', () => {
		const source = 'if x:\n    @a + b\n    def f():\n';
		const [top] = (runtime.read(engine.parse(source)) as unknown as { readonly statements: readonly object[] }).statements;
		expect(String(engine.render(generated.statement.if(top!) as never))).toBe(source);
		expect(String(engine.render(generated.statement.if(decorated) as never))).toBe(String(engine.render(runtime.build(decorated as never) as never)));
	});
});
