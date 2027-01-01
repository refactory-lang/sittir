import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import python from '../src/index.ts';

const STORAGES = ['arena', 'object'] as const;
const runtimes = await Promise.all(
	STORAGES.map(async (nodeStorage) => {
		const engine = await sharedEngine(() => createEngine(python, { api: 'strict', nodeStorage }));
		return { nodeStorage, engine, runtime: await portableOn(engine) };
	})
);

describe.each(runtimes)('the attributes of a python declaration, in $nodeStorage storage', ({ engine, runtime }) => {
	const read = (source: string) => (runtime.read(engine.parse(source)) as { readonly statements: readonly Readonly<Record<string, unknown>>[] }).statements[0]!;

	it.each([
		['def f():\n    pass\n', 0],
		['@d\ndef f():\n    pass\n', 1],
		['class A:\n    pass\n', 0],
		['@d\n@e\nclass A:\n    pass\n', 2]
	])('reads those of %j as a list, and builds it back', (source, count) => {
		const structure = read(source);
		expect(structure.attributes).toHaveLength(count);
		expect(String(engine.render(runtime.build(structure as never) as never)).trimEnd()).toBe(source.trimEnd());
	});

	it('reads those of an undecorated method as none', () => {
		expect((read('class A:\n    def m(self): pass\n').members as readonly unknown[])[0]).toMatchObject({ $path: 'declaration.member.method', attributes: [] });
	});
});
