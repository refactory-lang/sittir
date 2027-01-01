import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

const withoutSpace = (text: string): string => text.replace(/\s+/g, '');

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

const PATH = 'declaration.member.method.signature';

describe.each(Object.entries(engines))('an annotation element reads as a method signature without parameters, in %s storage', (_, engine) => {
	const declarationOf = (source: string) => {
		const parsed = engine.parse(source);
		expect(parsed.$errors).toHaveLength(0);
		return [...parsed.$query().$descendants.ofType((engine.kinds as unknown as Record<string, number>).AnnotationTypeDeclaration as never)][0];
	};

	it.each([
		['', PATH],
		['public ', `${PATH}.public`],
		['abstract ', `${PATH}.abstract`],
		['public abstract ', `${PATH}.abstract.public`]
	])('"%sint x();" reads as %s with an empty list', async (modifiers, path) => {
		const runtime = await portableOn(engine);
		const read = runtime.read(declarationOf(`@interface A { ${modifiers}int x(); }`) as never) as { readonly members: readonly Record<string, unknown>[] };
		expect(read.members).toHaveLength(1);
		expect(read.members[0]).toMatchObject({ $path: path, name: 'x', parameters: [] });
	});

	it('builds back in place, a default value beside it or not', async () => {
		const runtime = await portableOn(engine);
		const source = '@interface A { int x() default 1; int y(); }';
		expect(withoutSpace(runtime.rebuilt(runtime.read(declarationOf(source) as never)))).toBe(withoutSpace(source));
	});

	it('builds with parameters left out, and refuses a parameter', async () => {
		const runtime = await portableOn(engine);
		const read = runtime.read(declarationOf('@interface A { int x(); }') as never) as { readonly members: readonly Record<string, unknown>[] };
		const { parameters: _parameters, ...bare } = read.members[0]!;
		expect(withoutSpace(runtime.rebuilt({ ...read, members: [bare] }))).toBe('@interfaceA{intx();}');
		const parameter = { $path: 'declaration.parameter', name: 'a', type: 'int' };
		expect(() => runtime.build({ ...read, members: [{ ...bare, parameters: [parameter] }] })).toThrow(PATH);
	});
});
