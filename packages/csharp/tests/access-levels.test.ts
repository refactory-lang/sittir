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

describe.each(Object.entries(engines))("C#'s access levels, in %s storage", (_, engine) => {
	const readOf = async (source: string) => {
		const parsed = engine.parse(source);
		expect(parsed.$errors).toHaveLength(0);
		const runtime = await portableOn(engine);
		const file = runtime.read(parsed as never) as unknown as { readonly statements: readonly (Read & { readonly members: readonly Read[] })[] };
		return { type: file.statements[0]!, rebuilt: squeezed(runtime.rebuilt(file as never)), view: (parsed as unknown as { $query(): { readonly $descendants: View } }).$query().$descendants };
	};
	const field = 'declaration.member.field';
	const levels = ['.protected.internal', '.private.protected', '.protected', '.public.internal', '.private'];

	it.each([
		['protected internal', '.protected.internal', ['.protected.internal', '.protected']],
		['internal protected', '.protected.internal', ['.protected.internal', '.protected']],
		['private protected', '.private.protected', ['.private.protected', '.private']],
		['protected private', '.private.protected', ['.private.protected', '.private']],
		['protected', '.protected', ['.protected']],
		['internal', '.public.internal', ['.public.internal']]
	])('%s reads %s, and only the levels it stands under hold for it', async (words, level, holding) => {
		const written = { 'internal protected': 'protected internal', 'protected private': 'private protected' }[words] ?? words;
		const { type, rebuilt, view } = await readOf(`class C { ${words} int x; }`);
		expect(type.members[0]!.$path).toBe(field + level);
		expect(rebuilt).toContain(`${written} int x;`);
		const [node] = view.ofType(at(language.kinds.portable, field));
		expect(levels.filter((under) => guardAt(field + under)(node)).sort()).toEqual([...holding].sort());
		expect(levels.filter((under) => [...view.ofType(at(language.kinds.portable, field + under))].length === 1).sort()).toEqual([...holding].sort());
	});

	it('reads a file-local type under private', async () => {
		const { type, rebuilt } = await readOf('file class C { }');
		expect(type.$path).toBe('declaration.type.class.private.file');
		expect(rebuilt).toContain('file class C');
	});
});
