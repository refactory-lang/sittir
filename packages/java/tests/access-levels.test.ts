import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

type Item = { readonly $type: number; $render(): string };
type View = Iterable<Item> & { ofType(kind: unknown): View };
type Read = { readonly $path?: string } & Readonly<Record<string, unknown>>;

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

const at = (root: unknown, path: string): unknown => path.split('.').reduce<unknown>((under, segment) => (under as Record<string, unknown> | undefined)?.[segment], root);
const guardAt = (path: string) => at(language.is.portable, path) as (node: unknown) => boolean;
const squeezed = (text: string): string => text.replace(/\s+/g, ' ').trim();

describe.each(Object.entries(engines))("java's access levels, in %s storage", (_, engine) => {
	const firstMember = async (member: string) => {
		const parsed = engine.parse(`class C { ${member} }`);
		expect(parsed.$errors).toHaveLength(0);
		const runtime = await portableOn(engine);
		const file = runtime.read(parsed as never) as unknown as { readonly statements: readonly { readonly members: readonly Read[] }[] };
		expect(squeezed(runtime.rebuilt(file as never))).toContain(squeezed(member));
		return { read: file.statements[0]!.members[0]!, view: (parsed as unknown as { $query(): { readonly $descendants: View } }).$query().$descendants };
	};
	const selected = (view: View, path: string): string[] => [...view.ofType(at(language.kinds.portable, path))].map((node) => squeezed(node.$render()));

	it.each([
		['protected int x;', 'declaration.member.field', ''],
		['protected static void f() {}', 'declaration.member.method', '.static'],
		['protected C() {}', 'declaration.member.constructor', ''],
		['protected class D {}', 'declaration.type.class', '']
	])('%s is open to its subclasses and to its package: %s%s.protected.internal', async (member, kind, step) => {
		const { read, view } = await firstMember(member);
		expect(read.$path).toBe(`${kind}${step}.protected.internal`);
		for (const path of [`${kind}${step}.protected.internal`, `${kind}${step}.protected`]) {
			const [node] = view.ofType(at(language.kinds.portable, path));
			expect(guardAt(path)(node), path).toBe(true);
			expect(selected(view, path), path).toEqual([squeezed(member)]);
		}
		expect(at(language.is.portable, `${kind}${step}.private.protected`)).toBeUndefined();
	});

	it('reads no level where none is written', async () => {
		const { read, view } = await firstMember('int x;');
		expect(read.$path).toBe('declaration.member.field');
		expect(selected(view, 'declaration.member.field.protected')).toEqual([]);
	});

	it('writes the union as one word, and refuses the levels java has no word for', async () => {
		const { build } = await portableOn(engine);
		const field = (level: string) => String(build({ $path: `declaration.member.field${level}`, attributes: [], type: 'int', declarators: [{ $path: 'declaration.variable', name: 'x', dimensions: [] }] } as never));
		expect(squeezed(field('.protected.internal'))).toBe('protected int x;');
		for (const [level, refused] of [
			['.protected', 'java builds no declaration.member.field.protected'],
			['.private.protected', 'declaration.member.field takes private or protected, not both'],
			['.public.internal', 'declaration.member.field takes internal only after protected']
		] as const)
			expect(() => field(level), level).toThrow(refused);
	});
});
