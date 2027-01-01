import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

type Read = { readonly $path: string; readonly [slot: string]: unknown };

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};
const P = language.kinds.portable;
const string = (text: string) => ({ $path: 'literal.string', elements: [text] });

describe.each(Object.entries(engines))('a TypeScript import, in %s storage', (_, engine) => {
	const runtime = portableOn(engine);
	const statementOf = async (source: string) => ((await runtime).read(engine.parse(source) as never) as unknown as { readonly statements: readonly Read[] }).statements[0]!;
	const rebuilt = async (read: unknown) => String(engine.render((await runtime).build(read as never) as never)).trimEnd();
	const found = (source: string, path: unknown) => [...engine.parse(source).$query().$descendants.ofType(path as never)].map((node) => (typeof node === 'number' ? node : (node as { $render(): string }).$render()));

	it('finds `import(…)` as the one call it is, and no bare word', () => {
		expect(found("import('m'); f(1);", P.expression.call)).toEqual(["import('m')", 'f(1)']);
		expect(found("import('m'); f(1);", P.expression.call.import)).toEqual(["import('m')"]);
	});

	it.each([
		['import("m");', [string('m')]],
		['import("m", { with: { type: "json" } });', [string('m'), { $path: 'expression.collection.object' }]]
	])('reads %s by its arguments, with no callee, and builds it back', async (source, args) => {
		const call = await statementOf(source);
		expect(call).toMatchObject({ $path: 'expression.call.import', arguments: args });
		expect(call).not.toHaveProperty('callee');
		expect(await rebuilt(call)).toBe(source.slice(0, -1));
	});

	it.each([
		['import j from "m" with { type: "json" };', ['import j from "m" with { type: "json" };', 1]],
		['import j from "m" assert { type: "json" };', ['import j from "m" with { type: "json" };', 1]],
		['import j from "m" with {};', ['import j from "m";', 0]],
		['import j from "m";', ['import j from "m";', 0]]
	] as const)('reads the attributes of %s as a list on the statement', async (source, [text, count]) => {
		const read = await statementOf(source);
		expect(read.$path).toBe('statement.import');
		expect(read.attributes).toHaveLength(count);
		for (const attribute of read.attributes as readonly Read[]) expect(attribute).toMatchObject({ $path: 'element.pair', key: 'type', value: string('json') });
		expect(await rebuilt(read)).toBe(text);
	});
});
