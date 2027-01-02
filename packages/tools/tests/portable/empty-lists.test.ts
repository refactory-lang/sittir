import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import python from '../../../python/src/index.ts';
import rust from '../../../rust/src/index.ts';
import typescript from '../../../typescript/src/index.ts';

type Build = (structure: unknown) => unknown;

const firstStatement = (source: string, engine: { parse(source: string): unknown }): Record<string, unknown> =>
	(engine.parse(source) as { readonly statements: readonly Record<string, unknown>[] }).statements[0]!;

describe('an empty list at a slot the language lacks', () => {
	it('is taken as nothing where no grammar tells it from a missing one', async () => {
		using ts = await createEngine(typescript, { api: 'portable' });
		using py = await createEngine(python, { api: 'portable' });
		const call = firstStatement('client.fetch(url);', ts);
		expect(call).toMatchObject({ $path: 'expression.call.member', typeArguments: [] });
		const build = (py.build.expression.call as unknown as { readonly member: Build }).member;
		expect(String(py.render(build(call) as never))).toBe('client.fetch(url)');
	});

	it("is taken as nothing on a plain call, whose empty type arguments no language's parser reads", async () => {
		using ts = await createEngine(typescript, { api: 'portable' });
		using py = await createEngine(python, { api: 'portable' });
		const call = firstStatement('f(x);', ts);
		expect(call).toMatchObject({ $path: 'expression.call', typeArguments: [] });
		expect(String(py.render((py.build.expression.call as unknown as Build)(call) as never))).toBe('f(x)');
	});

	it('refuses a list with items, naming the feature the language lacks', async () => {
		using ts = await createEngine(typescript, { api: 'portable' });
		using py = await createEngine(python, { api: 'portable' });
		const call = firstStatement('client.fetch<T>(url);', ts);
		const build = (py.build.expression.call as unknown as { readonly member: Build }).member;
		expect(() => build(call)).toThrow('expression.call.member has no slot typeArguments: python lacks the feature GenericCalls');
	});

	it('is still refused where some grammar tells it from a missing one', async () => {
		using ts = await createEngine(typescript, { api: 'portable' });
		using rs = await createEngine(rust, { api: 'portable' });
		const decorator = (source: string): unknown => (firstStatement(source, ts).attributes as readonly unknown[])[0];
		const build = rs.build.attribute as unknown as Build;
		expect(decorator('@cache() class C {}')).toMatchObject({ $path: 'attribute', arguments: [] });
		expect(String(rs.render(build(decorator('@cache class C {}')) as never))).toBe('cache');
		expect(() => build(decorator('@cache() class C {}'))).toThrow('attribute has no slot arguments');
	});
});
