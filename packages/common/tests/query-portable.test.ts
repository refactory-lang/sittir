import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import python from '@semmetree/python';
import rust from '@semmetree/rust';
import typescript from '@semmetree/typescript';
import { createEngine } from '../src/create-engine.ts';
import { portableOn } from '../src/testing.ts';
import { readPortableReadTable } from '../../codegen/src/grammars.ts';
import { identityOf } from './support/occurrences.ts';

type Node = { readonly $type: number; readonly $_layout: { readonly at: { readonly $span: { readonly start: number; readonly end: number } } }; $render(): string };
type Item = Node | number;
type View = Iterable<Item> & {
	ofType(kind: unknown): View;
	filter(predicate: (item: Item) => unknown): View;
	map(fn: (item: Item) => unknown): View;
	where(condition: (slots: Record<string, { eq(text: string): unknown }>) => unknown): View;
};
type Parser = { parse(source: string): unknown };
type Guard = (value: unknown) => boolean;

const [rsKinds, pyKinds, tsKinds] = [rust.kinds.portable, python.kinds.portable, typescript.kinds.portable];
const descendants = (engine: Parser, source: string): View =>
	(engine.parse(source) as { $query(): { readonly $descendants: View } }).$query().$descendants;
const kindOf = (item: Item): number => (typeof item === 'number' ? item : item.$type);
const texts = (view: View): string[] => [...view].map((item) => (typeof item === 'number' ? `#${item}` : item.$render()));
const reach = (root: unknown, path: string): unknown => path.split('.').reduce<unknown>((at, segment) => (at as Record<string, unknown>)[segment], root);
const source = (path: string): string => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

describe('ofType takes a portable kind', async () => {
	const rs = await createEngine(rust);
	const py = await createEngine(python);

	it('yields the nodes of the language that read as the path', () => {
		expect([...descendants(rs, 'fn f() {} struct S;').ofType(rsKinds.declaration.function)].map(kindOf)).toEqual([rs.kinds.FunctionItem]);
		expect([...descendants(py, 'def f(): pass\n').ofType(pyKinds.declaration.function)].map(kindOf)).toEqual([py.kinds.FunctionDefinition]);
	});

	it('reads a path its kinds do not decide by the node', () => {
		const view = descendants(rs, 'use a; pub use b;');
		expect(texts(view.ofType(rsKinds.statement.import))).toEqual(['use a;', 'pub use b;']);
		expect(texts(view.ofType(rsKinds.statement.import.public))).toEqual(['pub use b;']);
	});

	it('compiles a later where for the kinds the path reads', () => {
		const view = descendants(rs, 'fn f() {} fn g() {}').ofType(rsKinds.declaration.function);
		expect(texts(view.where((slots) => slots.name!.eq('g')))).toEqual(['fn g() {}']);
	});

	it('yields nothing for a path the language does not read, which its kinds lack', () => {
		expect(texts(descendants(py, 'import a\n').ofType(rsKinds.statement.import.public))).toEqual([]);
		expect(reach(pyKinds, 'statement.import')).not.toHaveProperty('public');
	});

	it('yields nothing for a value whose path is not a vocabulary path', () => {
		expect(texts(descendants(rs, 'fn f() {}').ofType({ $path: 'nope' }))).toEqual([]);
	});

	it('refuses a kind name', () => {
		expect(() => descendants(rs, 'fn f() {}').ofType('function_item')).toThrow(/ofType takes a kind id/);
	});
});

describe('a guard and ofType read a python method without its decorators', async () => {
	const py = await createEngine(python, { api: 'strict' });
	const runtime = await portableOn(py);
	const { member } = pyKinds.declaration;

	it.each([
		['@staticmethod', 'def m(a): pass', 'declaration.member.method.static', pyKinds.declaration.function, member.method],
		['@classmethod', 'def m(cls): pass', 'declaration.member.method.class', pyKinds.declaration.function, member.method],
		['@property', 'def m(self): pass', 'declaration.member.accessor.getter', member.method, member.accessor],
		['@m.setter', 'def m(self, v): pass', 'declaration.member.accessor.setter', member.method, member.accessor]
	])('%s: a read gives %3$s, and a guard and a query what the def alone says', (decorator, method, read, alone, decorated) => {
		const text = `class A:\n    ${decorator}\n    ${method}\n`;
		const file = runtime.read(py.parse(text)) as { readonly statements: readonly { readonly members: readonly { readonly $path: string }[] }[] };
		expect(file.statements[0]!.members.map(({ $path }) => $path)).toEqual([read]);
		const view = descendants(py, text);
		const [node] = [...view.ofType(py.kinds.MethodDeclaration)];
		expect([...view.ofType(alone)].map(kindOf)).toEqual([py.kinds.MethodDeclaration]);
		expect([...view.ofType(decorated)]).toEqual([]);
		const guardAt = (path: string): Guard => reach(python.is.portable, path) as Guard;
		expect(guardAt((alone as { readonly $path: string }).$path)(node)).toBe(true);
		expect(guardAt(read)(node)).toBe(false);
	});
});

describe('ofType takes a namespace as the guards do', async () => {
	const ts = await createEngine(typescript);
	const SOURCE = 'class A { x = 1; constructor() {} m() {} get g() { return 1; } static {} } class B {}';
	const guards = (typescript.is as unknown as { portable: { declaration: { member: Guard; type: Guard } } }).portable.declaration;

	it('selects the nodes the namespace guard holds for, on one tree', () => {
		const view = descendants(ts, SOURCE);
		const all = [...view];
		expect([...view.ofType(tsKinds.declaration.member)].map((item) => identityOf(item))).toEqual(all.filter(guards.member).map((item) => identityOf(item)));
		expect([...view.ofType(tsKinds.declaration.type)].map((item) => identityOf(item))).toEqual(all.filter(guards.type).map((item) => identityOf(item)));
	});

	it('selects the members of a type body and not the types', () => {
		const view = descendants(ts, SOURCE);
		expect(texts(view.ofType(tsKinds.declaration.member))).toEqual(['x = 1', 'constructor() {}', 'm() {}', 'get g() { return 1; }', 'static {}']);
		expect(texts(view.ofType(tsKinds.declaration.type)).map((text) => text.slice(0, 7))).toEqual(['class A', 'class B']);
	});
});

describe('an alias reads as its target in a language that holds it', async () => {
	const rs = await createEngine(rust);
	const ts = await createEngine(typescript);
	const py = await createEngine(python);
	const guardIn = (language: object, path: string): Guard => reach((language as { readonly is: { readonly portable: object } }).is.portable, path) as Guard;
	const first = (view: View): Item => [...view][0]!;

	it('holds for the target where the language holds the alias', () => {
		const view = descendants(rs, 'fn f() { if a {} }');
		const node = first(view.ofType(rsKinds.statement.if));
		expect(texts(view.ofType(rsKinds.expression.if))).toEqual(['if a {}']);
		expect(guardIn(rust, 'expression.if')(node)).toBe(true);
		expect(guardIn(rust, 'expression')(node)).toBe(true);
	});

	it('has no place in a language that lacks the alias', () => {
		const node = first(descendants(ts, 'if (a) {}').ofType(tsKinds.statement.if));
		expect(texts(descendants(ts, 'if (a) {}').ofType(rsKinds.expression.if))).toEqual([]);
		expect(tsKinds.expression).not.toHaveProperty('if');
		expect(guardIn(typescript, 'expression')(node)).toBe(false);
	});

	it('covers what lies beneath its target', () => {
		const node = first(descendants(rs, 'fn f() { unsafe {} }').ofType(rsKinds.statement.block.unsafe));
		expect(guardIn(rust, 'statement.block')(node)).toBe(true);
		expect(guardIn(rust, 'expression.block')(node)).toBe(true);
	});

	it('reaches through an alias of a namespace that holds another alias', () => {
		const number = first(descendants(py, 'x = 1\n').ofType(pyKinds.literal.number.integer));
		expect(guardIn(python, 'statement')(number)).toBe(true);
		expect(guardIn(python, 'type')(number)).toBe(true);
		const tsNumber = first(descendants(ts, 'x = 1;').ofType(tsKinds.literal.number));
		expect(guardIn(typescript, 'statement')(tsNumber)).toBe(true);
	});

	it('is a node of the kinds with no path of its own', () => {
		expect((rsKinds.expression.if as unknown as { $namespace: string }).$namespace).toBe('expression.if');
		expect((rsKinds.expression.if as unknown as { $path?: string }).$path).toBeUndefined();
	});
});

describe('ofType selects an element by the kind it reads as', async () => {
	const rs = await createEngine(rust);
	const SOURCE = 'const X: bool = true; fn f(x: u8) -> bool { false }';
	const constType = (): View => {
		const item = [...descendants(rs, SOURCE).ofType(rs.kinds.ConstItem)][0] as unknown as { $query(): { readonly type: View } };
		return item.$query().type;
	};

	it('selects a keyword leaf of a walk by its keyword id', () => {
		expect([...descendants(rs, SOURCE).ofType(rs.kinds.TrueKeyword)]).toEqual([rs.kinds.TrueKeyword]);
		expect([...descendants(rs, SOURCE).ofType(rsKinds.literal.boolean)]).toEqual([rs.kinds.TrueKeyword, rs.kinds.FalseKeyword]);
	});

	it('selects a keyword leaf a slot holds', () => {
		expect([...constType()]).toEqual([rs.kinds.BoolKeyword]);
		expect([...constType().ofType(rs.kinds.BoolKeyword)]).toEqual([rs.kinds.BoolKeyword]);
		expect([...constType().ofType(rsKinds.type.primitive.boolean)]).toEqual([rs.kinds.BoolKeyword]);
	});

	it('selects an enum kind or a supertype by its members, as the guards hold for them', () => {
		const ids = (kind: number) => [...descendants(rs, SOURCE).ofType(kind)].map(kindOf);
		expect(ids(rs.kinds.BooleanLiteral)).toEqual([rs.kinds.TrueKeyword, rs.kinds.FalseKeyword]);
		expect(ids(rs.kinds.Literal)).toEqual([rs.kinds.TrueKeyword, rs.kinds.FalseKeyword]);
		expect(ids(rs.kinds.Expression)).toEqual(expect.arrayContaining([rs.kinds.TrueKeyword, rs.kinds.FalseKeyword]));
		expect(ids(rs.kinds.Type).filter((kind) => kind === rs.kinds.BoolKeyword)).toEqual([rs.kinds.BoolKeyword, rs.kinds.BoolKeyword]);
		const is = rust.is as unknown as Record<string, Guard>;
		expect([is.booleanLiteral!(rs.kinds.TrueKeyword), is.literal!(rs.kinds.TrueKeyword), is.expression!(rs.kinds.TrueKeyword), is.type!(rs.kinds.BoolKeyword)]).toEqual([true, true, true, true]);
	});

	it('selects a keyword leaf after an opaque step', () => {
		const late = () => descendants(rs, SOURCE).filter(() => true);
		expect([...late().ofType(rs.kinds.TrueKeyword)]).toEqual([rs.kinds.TrueKeyword]);
		expect([...late().ofType(rsKinds.literal.boolean)]).toEqual([rs.kinds.TrueKeyword, rs.kinds.FalseKeyword]);
	});
});

describe('ofType holds only for an element of the view\'s language, as the guards do', async () => {
	const rs = await createEngine(rust);
	const ts = await createEngine(typescript);
	const foreign = [...descendants(ts, source('packages/common/src/portable/project-values.ts'))].filter((item) => typeof item !== 'number');
	const name = new Map(Object.entries(rs.kinds as unknown as Record<string, unknown>).flatMap(([kind, id]) => (typeof id === 'number' ? [[id, kind] as const] : [])));
	const mapped = (to: Item): View => descendants(rs, 'fn f() {}').map(() => to);

	it('rejects a node of another language whose kind id the view\'s kind would accept', () => {
		const is = rust.is as unknown as Record<string, Guard> & { readonly portable: object };
		const tried: string[] = [];
		const taken: string[] = [];
		for (const [path, { ids }] of Object.entries(readPortableReadTable('rust')!.paths)) {
			const node = foreign.find((item) => ids.includes(kindOf(item)));
			if (node === undefined) continue;
			const kind = name.get(kindOf(node))!;
			const guard = is[`${kind[0]!.toLowerCase()}${kind.slice(1)}`];
			tried.push(path);
			if (guard?.(node) || (reach(is.portable, path) as Guard)(node)) taken.push(`is ${path}`);
			if ([...mapped(node).ofType(kindOf(node)), ...mapped(node).ofType(reach(rsKinds, path))].length > 0) taken.push(`ofType ${path}`);
		}
		expect(tried.length).toBeGreaterThan(0);
		expect(taken).toEqual([]);
	});
});

describe('ofType keeps exactly what the language guard holds for', () => {
	const CORPUS = [
		['rust', rust, 'rust/crates/semmetree-core/src/types.rs'],
		['python', python, 'docs/superpowers/probes/2026-10-13-node-flags/census.py'],
		['typescript', typescript, 'packages/common/src/portable/project-values.ts']
	] as const;

	it.each(CORPUS)('%s: every path the language reads, over every descendant', async (name, language, file) => {
		const engine = await createEngine(language as typeof rust);
		const { is, kinds } = language as unknown as { readonly is: { readonly portable: object }; readonly kinds: { readonly portable: object } };
		const view = descendants(engine, source(file));
		const all = [...view];
		const disagreements: string[] = [];
		for (const path of Object.keys(readPortableReadTable(name)!.paths)) {
			const selected = [...view.ofType(reach(kinds.portable, path))].map((item) => identityOf(item));
			const held = all.filter(reach(is.portable, path) as Guard).map((item) => identityOf(item));
			if (JSON.stringify(selected) !== JSON.stringify(held)) disagreements.push(`${path}: ofType ${selected.length}, guard ${held.length}`);
		}
		expect(disagreements).toEqual([]);
	});

	it.each(CORPUS)('%s: every kind id, over every descendant', async (name, language, file) => {
		const engine = await createEngine(language as typeof rust);
		const { membership } = (await import(`../../${name}/src/api.ts`)).hooks as { membership: { isMember(kind: number, type: number): boolean } };
		const view = descendants(engine, source(file));
		const all = [...view];
		const disagreements: string[] = [];
		for (const kind of Object.values(engine.kinds as Record<string, unknown>).filter((value): value is number => typeof value === 'number')) {
			const selected = [...view.ofType(kind)].map((item) => identityOf(item));
			const held = all.filter((item) => membership.isMember(kind, kindOf(item))).map((item) => identityOf(item));
			if (JSON.stringify(selected) !== JSON.stringify(held)) disagreements.push(`${engine.trivia.kindName(kind)}: ofType ${selected.length}, guard ${held.length}`);
		}
		expect(disagreements).toEqual([]);
	});
});
