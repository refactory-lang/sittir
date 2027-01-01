import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import java from '../src/index.ts';

const STORAGES = ['arena', 'object'] as const;
const runtimes = await Promise.all(
	STORAGES.map(async (nodeStorage) => {
		const engine = await sharedEngine(() => createEngine(java, { api: 'strict', nodeStorage }));
		return { nodeStorage, engine, runtime: await portableOn(engine) };
	})
);

describe.each(runtimes)('an empty list in the portable api, in $nodeStorage storage', ({ engine, runtime }) => {
	const read = (source: string) => (runtime.read(engine.parse(source)) as { readonly statements: readonly Readonly<Record<string, unknown>>[] }).statements[0]!;

	it.each([
		['enum E {}', []],
		['enum E { ; }', []],
		['enum E { A }', ['A']],
		['enum E { ; int x; }', ['x']],
		['enum E { A; int x; }', ['A', 'x']]
	])('reads the members of %s', (source, names) => {
		const members = read(source).members as readonly { readonly name?: string; readonly declarators?: readonly { readonly name: string }[] }[];
		expect(members.map((member) => member.name ?? member.declarators?.[0]?.name)).toEqual(names);
	});

	it('builds an enum without members from what it read', () => {
		const structure = read('enum E {}');
		expect(String(engine.render(runtime.build(structure as never) as never)).replace(/\s+/g, ' ').trim()).toBe('enum E {}');
	});

	it('reads type parameters that are left out as none', () => {
		expect(read('class A {}').typeParameters).toEqual([]);
		expect(read('class A<T> {}').typeParameters).toHaveLength(1);
	});
});
