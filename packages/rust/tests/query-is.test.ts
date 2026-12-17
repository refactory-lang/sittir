import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import rust from '../src/index.ts';
import { hooks } from '../src/api.ts';
import { queryModifiers } from '../src/portable/index.ts';
import { TSKindId } from '../src/types.ts';

const rs = await createEngine(rust);

const SOURCE = 'async fn a() {}\nfn b() {}\nconst fn c() {}\nasync unsafe fn d() {}\n';

type Node = { readonly $_layout: { readonly at: { readonly $span: { readonly start: number; readonly end: number } } } };
const textOf = (node: unknown): string => {
	const { start, end } = (node as Node).$_layout.at.$span;
	return SOURCE.slice(start, end);
};
const nameOf = (fn: unknown): string => textOf((fn as { name(): unknown }).name());

describe('c.is(modifier) in a where condition', () => {
	const fns = () => rs.parse(SOURCE).$query().$descendants.ofType(rs.kinds.FunctionItem);

	it('selects the nodes that carry the modifier, and its negation the others', () => {
		expect([...fns().where((c) => c.is('async'))].map(nameOf)).toEqual(['a', 'd']);
		expect([...fns().where((c) => c.is('async').not())].map(nameOf)).toEqual(['b', 'c']);
		expect([...fns().where((c) => c.is('async').and(c.is('unsafe')))].map(nameOf)).toEqual(['d']);
		expect([...fns().where((c) => c.is('const').or(c.name.eq('b')))].map(nameOf)).toEqual(['b', 'c']);
	});

	it("selects natively what the read holds: each function's keyword slots", () => {
		const holds = (fn: unknown, flag: string): boolean => (fn as Readonly<Record<string, () => unknown>>)[flag]!() === true;
		for (const flag of ['async', 'const', 'unsafe'] as const) {
			const reference = [...fns()].filter((fn) => holds(fn, flag)).map(nameOf);
			expect([...fns().where((c) => c.is(flag))].map(nameOf)).toEqual(reference);
		}
	});

	it('pushes the modifier\'s plan down with the kind', () => {
		const { root: data, tree: native } = rs.diagnostics.parseAndRead(SOURCE);
		const steps: { kinds?: readonly number[]; plan?: unknown }[] = [];
		const query = (native as { query?: { descendants(step: { kinds?: readonly number[]; plan?: unknown }): unknown } }).query!;
		const walk = query.descendants;
		query.descendants = (step) => {
			steps.push(step);
			return walk(step);
		};
		const found = [...hooks.wrap(data, native).$query().$descendants.ofType(rs.kinds.FunctionItem).where((c) => c.is('const'))];
		expect(found).toHaveLength(1);
		expect(steps).toContainEqual(expect.objectContaining({ kinds: [TSKindId.FunctionItem], plan: queryModifiers[TSKindId.FunctionItem]!['const'] }));
	});

	it('refuses a modifier the kind does not declare, naming the kind', () => {
		const loose = (c: unknown) => c as { is(flag: string): never };
		expect(() => [...fns().where((c) => loose(c).is('mutable'))]).toThrow(/function_item declares no modifier mutable/);
	});

	it('reads a method\'s static from its own parameter list: neither a self nor a typed self receiver', () => {
		const METHODS = 'struct S;\nimpl S {\n    fn a() {}\n    fn b(&self) {}\n    fn c(self: Box<Self>) {}\n}\ntrait T {\n    fn d();\n    fn e(&self);\n}\n';
		const nodes = () => rs.parse(METHODS).$query().$descendants;
		const spelled = (node: unknown): string => {
			const { start, end } = (node as Node).$_layout.at.$span;
			return METHODS.slice(start, end);
		};
		expect([...nodes().ofType(rs.kinds.MethodDeclaration).where((c) => c.is('static'))].map(spelled)).toEqual(['fn a() {}']);
		expect([...nodes().ofType(rs.kinds.MethodDeclaration).where((c) => c.is('static').not())].map(spelled)).toEqual(['fn b(&self) {}', 'fn c(self: Box<Self>) {}']);
		expect([...nodes().ofType(rs.kinds.SignatureMethodDeclaration).where((c) => c.is('static'))].map(spelled)).toEqual(['fn d();']);
	});

	it('refuses static on a function, which declares no such modifier', () => {
		const loose = (c: unknown) => c as { is(flag: string): never };
		expect(() => [...fns().where((c) => loose(c).is('static'))]).toThrow(/function_item declares no modifier static/);
	});

	it('checks a modifier before the view\'s kinds are known by the modifiers the grammar declares, and runs it per kind', () => {
		const all = () => rs.parse(SOURCE).$query().$descendants as unknown as { where(c: (r: { is(flag: string): unknown }) => unknown): Iterable<unknown> };
		expect(() => all().where((c) => c.is('nope'))).toThrow(/no kind of this grammar declares the modifier nope/);
		expect(() => all().where((c) => c.is('async'))).not.toThrow();
	});
});
