import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { accessorsOf, compareNames, formatNamesComparison, namesDiffer, namesIn, publicNamesOf, runComparePublicNames, type PublicNames } from '../src/compare/public-names.ts';

const names = (over: Partial<PublicNames>): PublicNames => ({ kinds: [], build: [], strictBuild: [], guards: [], callable: { build: [], strictBuild: [] }, accessors: {}, ...over });

describe('the accessors of a generated types file', () => {
	it('reads each exported interface’s no-argument members and what they return', () => {
		const source = 'export interface Holder { readonly $type: 1; readonly name: () => Identifier; readonly body: () =>\n Block | undefined; readonly with: (v: number) => Holder }\ninterface Local { readonly x: () => number }';
		expect(accessorsOf(source)).toEqual({ Holder: [{ name: 'name', returns: 'Identifier' }, { name: 'body', returns: 'Block | undefined' }] });
	});
});

describe('the public names of a checkout', () => {
	it('reads kinds, builders with their forms, guards and accessors without an engine', async () => {
		const read = await publicNamesOf(join(import.meta.dirname, '..', '..', '..'), 'rust');
		expect(read.kinds).toContain('FunctionItem');
		expect(read.build).toContain('functionItem');
		expect(read.strictBuild.length).toBeGreaterThan(0);
		expect(read.guards.length).toBeGreaterThan(0);
		expect(read.accessors['FunctionItem']!.map((accessor) => accessor.name)).toContain('returnType');
	});
});

describe('the members of a builder namespace', () => {
	const build = (): void => {};

	it('lists a name at any depth', () => {
		const deep = { a: { b: { c: { d: { e: { f: { g: build } } } } } } };
		expect(namesIn(deep).callable).toEqual(['a.b.c.d.e.f.g']);
	});

	it('lists builders named like a property a function already has', () => {
		const specifier = Object.defineProperties(() => {}, {
			arguments: { value: build, enumerable: true },
			name: { value: build, enumerable: true }
		});
		expect(namesIn({ specifier }).callable).toEqual(['specifier', 'specifier.arguments', 'specifier.name']);
		expect(namesIn({ type: { constructor: build } }).all).toEqual(['type', 'type.constructor']);
	});
});

describe('comparing the public names of two trees', () => {
	const base = names({
		kinds: ['A', 'B'],
		build: ['a', 'a.form'],
		callable: { build: ['a', 'a.form'], strictBuild: [] },
		accessors: { A: [{ name: 'x', returns: 'X' }, { name: 'y', returns: 'Y' }], B: [{ name: 'x', returns: 'X' }], Gone: [] }
	});
	const head = names({
		kinds: ['A', 'C'],
		build: ['a'],
		callable: { build: [], strictBuild: [] },
		accessors: { A: [{ name: 'x', returns: 'X | undefined' }, { name: 'z', returns: 'Z' }], B: [{ name: 'x', returns: 'X' }], New: [] }
	});

	it('lists what went and came in each group, and per kind', () => {
		const comparison = compareNames(base, head);
		expect(comparison.names.kinds).toEqual({ removed: ['B'], added: ['C'] });
		expect(comparison.names.build).toEqual({ removed: ['a.form'], added: [] });
		expect(comparison.calls.build).toEqual({ noLongerCallable: ['a'], nowCallable: [] });
		expect(comparison.goneKinds).toEqual(['Gone']);
		expect(comparison.newKinds).toEqual(['New']);
		expect(comparison.accessors).toEqual([{ removed: ['y'], added: ['z'], kinds: ['A'] }]);
		expect(comparison.returns).toEqual(['A.x: X → X | undefined']);
		expect(formatNamesComparison('toy', comparison, 5)).toContain('accessors y → z on 1: A');
	});

	it('lists an accessor that keeps its name and returns another type', () => {
		const before = names({ accessors: { A: [{ name: 'name', returns: 'Identifier | Metavariable' }] } });
		const after = names({ accessors: { A: [{ name: 'name', returns: 'Identifier' }] } });
		const comparison = compareNames(before, after);
		expect(comparison.returns).toEqual(['A.name: Identifier | Metavariable → Identifier']);
		expect(namesDiffer(comparison)).toBe(true);
	});

	it('says so when nothing differs', () => {
		const same = compareNames(base, base);
		expect(namesDiffer(same)).toBe(false);
		expect(formatNamesComparison('toy', same, 5)).toBe('toy: the same public names');
	});

	it('takes checkouts, not git refs', async () => {
		await expect(runComparePublicNames({ grammars: ['regex'], base: 'HEAD', limit: 5 })).rejects.toThrow('give the path of one, not a git ref');
	});
});
