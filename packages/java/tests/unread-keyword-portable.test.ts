import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

describe.each(Object.entries(engines))('a modifier no claim reads, in %s storage', (_, engine) => {
	const readOf = async (source: string, kind: string) => {
		const parsed = engine.parse(source);
		expect(parsed.$errors).toHaveLength(0);
		const node = [...parsed.$query().$descendants.ofType((engine.kinds as unknown as Record<string, number>)[kind] as never)][0]!;
		const runtime = await portableOn(engine);
		const read = runtime.read(node as never) as Record<string, unknown>;
		return { read, rebuilt: () => runtime.rebuilt(runtime.read(parsed as never) as never) };
	};

	it.each([
		['interface I { transient int X = 1; }', 'ConstantDeclaration', 'transient int X = 1'],
		['class C { synchronized int x; }', 'FieldDeclaration', 'synchronized int x'],
		['native class C {}', 'ClassDeclaration', 'native class C']
	])('keeps the node of %s, so the keyword is not lost', async (source, kind, keyword) => {
		const { read, rebuilt } = await readOf(source, kind);
		expect(read).not.toHaveProperty('$path');
		expect(rebuilt().replace(/\s+/g, ' ')).toContain(keyword);
	});

	it.each([
		['interface I { public static final int X = 1; }', 'ConstantDeclaration', 'declaration.constant.public'],
		['class C { private volatile int x; }', 'FieldDeclaration', 'declaration.member.field.private'],
		['public abstract class C {}', 'ClassDeclaration', 'declaration.type.class.public']
	])('reads %s by its path: a claim reads or drops each of its modifiers', async (source, kind, path) => {
		expect((await readOf(source, kind)).read).toMatchObject({ $path: path });
	});
});
