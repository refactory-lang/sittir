import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime, scopeBuilders } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import python from '../src/index.ts';
import { portableBuild } from '../src/portable/build.ts';

const engine = await sharedEngine(() => createEngine(python, { api: 'strict' }));
const runtime = await portableRuntime(engine);
const generated = scopeBuilders(engine, portableBuild) as unknown as Record<string, unknown>;

type Structure = { readonly $path: string } & Readonly<Record<string, unknown>>;

const builds: Readonly<Record<string, (structure: Structure) => unknown>> = {
	interpreted: (structure) => runtime.build(structure as never),
	generated: (structure) => (structure.$path.split('.').reduce<unknown>((at, segment) => (at as Record<string, unknown>)[segment], generated) as (input: Structure) => unknown)(structure)
};

const emptied = (value: unknown, path: string, slot: string, stated: boolean, found: { count: number }): unknown => {
	if (Array.isArray(value)) return value.map((item) => emptied(item, path, slot, stated, found));
	if (typeof value !== 'object' || value === null) return value;
	const held = (value as Structure)[slot];
	if ((value as Structure).$path === path && Array.isArray(held) && held.length === 0) {
		found.count++;
		const { [slot]: _, ...rest } = value as Structure;
		return stated ? { ...rest, [slot]: [] } : rest;
	}
	return Object.fromEntries(Object.entries(value).map(([key, member]) => [key, emptied(member, path, slot, stated, found)]));
};

const holders = [
	['declaration.function', 'declaration.function', 'def f():\n', 'built', 'statements'],
	['declaration.member.method', 'declaration.member.method', 'class A:\n    def f(self):\n', 'not generated', 'statements'],
	['declaration.member.method.special', 'declaration.member.method.special', 'class A:\n    def __eq__(self, other):\n', 'not generated', 'statements'],
	['declaration.member.constructor', 'declaration.member.constructor', 'class A:\n    def __init__(self):\n', 'built', 'statements'],
	['declaration.member.property.getter', 'declaration.member.property.getter', 'class A:\n    @property\n    def x(self):\n', 'not generated', 'statements'],
	['declaration.member.property.setter', 'declaration.member.property.setter', 'class A:\n    @x.setter\n    def x(self, value):\n', 'not generated', 'statements'],
	['statement.if', 'statement.if', 'if x:\n', 'built', 'statements'],
	["an elif's statement.if", 'statement.if', 'if x:\n    pass\nelif y:\n', 'built', 'statements'],
	["an else, the if's alternative", 'statement.if', 'if x:\n    pass\nelse:\n', 'built', 'alternative'],
	['statement.loop.while', 'statement.loop.while', 'while x:\n', 'built', 'statements'],
	['statement.loop.for_each', 'statement.loop.for_each', 'for a in b:\n', 'built', 'statements']
] as const;

const cases = holders.flatMap(([label, path, source, generatedOutcome, slot]) =>
	Object.keys(builds).flatMap((build) =>
		(slot === 'alternative' ? (['none stated'] as const) : (['no statements', 'none stated'] as const)).map(
			(given) => [label, build, given, path, source, build === 'generated' ? generatedOutcome : 'built', slot] as const
		)
	)
);

describe('a python suite holder with no statements builds the empty suite', () => {
	it.each(cases)('%s, through the %s build from %s', (_, build, given, path, source, outcome, slot) => {
		const [top] = (runtime.read(engine.parse(source)) as unknown as { readonly statements: readonly Structure[] }).statements;
		const found = { count: 0 };
		const structure = emptied(top, path, slot, given === 'none stated', found) as Structure;
		expect(found.count, 'one holder with an empty suite').toBe(1);
		if (outcome === 'not generated') {
			expect(() => builds[build]!(structure)).toThrow(/ is not generated$/);
			return;
		}
		const rendered = String(engine.render(builds[build]!(structure) as never));
		expect(rendered).toBe(source);
		const reparsed = engine.parse(rendered).$query().$descendants;
		expect(Array.from(reparsed.ofType(python.kinds.SuiteEmpty))).toHaveLength(1);
		expect(Array.from(reparsed.ofType(python.kinds.SuiteBlock))).toHaveLength(source.includes('    pass\n') ? 1 : 0);
	});

	it('builds a doc beside no statements as the block holding the doc, as the doc alone builds', () => {
		const function_ = { $path: 'declaration.function', name: 'f', parameters: [], doc: 'd' };
		const beside = runtime.build({ $path: 'declaration.function', name: 'f', parameters: [], statements: [], doc: 'd' } as never) as unknown as { body(): { $type: number } };
		expect(beside.body().$type).toBe(python.kinds.SuiteBlock);
		expect(String(engine.render(beside as never))).toBe(String(engine.render(runtime.build(function_ as never) as never)));
	});
});
