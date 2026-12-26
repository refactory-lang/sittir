import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Engine } from '@sittir/types';
import rust, { type RustAPI } from '../../rust/src/index.ts';
import { isDataKey } from '../src/node-data.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const SOURCE = '// lead\nfn f(a: [u8; 4]) {\n    g(a);\n    (a, b);\n}\n';
const FUNCTION_SETTERS = ['visibilityModifier', 'defaultness', 'const', 'async', 'unsafe', 'extern', 'name', 'typeParameters', 'parameters', 'returnType', 'whereClause', 'body'];
const DISPOSED = 'engine disposed; render it with engine.render(node)';
const detached = (member: string): string => `${member} was called without its node; call it on its node: node.${member}(…)`;
const noSides = (kind: string): string => `trivia: ${kind} holds no comments: a comment and the nodes it is made of hold none`;

describe.each(['object', 'arena'] as const)('the edit members of a node, in %s storage', (nodeStorage) => {
	let engine: Engine<RustAPI>;
	beforeAll(async () => {
		engine = await rust.createEngine({ nodeStorage });
	});
	afterAll(() => engine.dispose());

	const text = (node: unknown): string => String(engine.render(node as never));
	const parts = (root: any): any => {
		const fn = root.statements()[0];
		const [statement, tuple] = fn.body().statements();
		const wrapper = statement.content();
		return { root, fn, call: wrapper.expression(), wrapper, array: fn.parameters()[0].type(), list: tuple.content().expression(), name: fn.name() };
	};
	const parsed = (): any => parts(engine.parse(SOURCE));
	const built = (): any => {
		const build = engine.build as any;
		const fn = build.functionItem({
			name: 'f',
			parameters: [build.parameter({ name: 'a', type: build.arrayType({ element: 'u8', length: '4' }) })],
			body: build.block({ statements: [build.expressionStatement(build.callExpression({ function: 'g', arguments: ['a'] })), build.expressionStatement(build.tupleExpression(build.identifier('a'), build.identifier('b')))] })
		});
		return parts(build.sourceFile({ statements: [fn] }));
	};

	describe.each([
		['read from source', parsed],
		['built', built]
	] as const)('of nodes %s', (_origin, nodes) => {
		it.each([
			['name', 'fn', FUNCTION_SETTERS],
			['arguments', 'call', ['function', 'arguments']],
			['length', 'array', ['element', 'length']]
		] as const)('gives $withEdits to a kind with a setter called %s, and keeps $with the object of its setters', (setter, which, setters) => {
			const node = nodes()[which];
			const before = text(node);
			expect(typeof node.$with).toBe('object');
			expect(typeof node.$withEdits).toBe('function');
			expect(Object.keys(node.$with)).toEqual(setters);
			expect(Object.entries(node.$with).map(([key, value]) => [key, typeof value])).toEqual(setters.map((key) => [key, 'function']));
			for (const key of setters) expect(key in node.$with).toBe(true);
			expect('apply' in node.$with).toBe(false);
			expect(Object.keys({ ...node.$with })).toEqual(setters);
			const build = engine.build as any;
			const given = (): unknown => (setter === 'name' ? build.identifier('h') : setter === 'arguments' ? build.identifier('b') : build.integerLiteral('8'));
			const set = node.$with[setter](given());
			expect(text({ ...node.$with }[setter](given()))).toBe(text(set));
			const written = node.$withEdits((draft: any) => {
				if (setter === 'arguments') draft.arguments = [given()];
				else if (setter === 'name') draft.name = 'h';
				else draft.length = given();
			});
			expect(text(written)).toBe(text(set));
			expect(text(written)).not.toBe(before);
			expect(text(node)).toBe(before);
		});

		it('returns the same node from a $withEdits callback that writes nothing', () => {
			const { fn } = nodes();
			expect(fn.$withEdits(() => undefined)).toBe(fn);
			expect(fn.$withEdits((draft: any) => void draft.name)).toBe(fn);
		});

		it("changes the holder's tree through $update, which returns nothing", () => {
			const { root, fn } = nodes();
			expect(fn.$update((draft: any) => void (draft.name = 'h'))).toBeUndefined();
			expect(text(root)).toContain('fn h(a: [u8; 4])');
		});

		it('gives a leaf $update, which changes the node that holds it, and neither $with, $withEdits nor $trivia.with', () => {
			const { root, name } = nodes();
			expect('$with' in name).toBe(false);
			expect('$withEdits' in name).toBe(false);
			expect(name.$trivia.with).toBeUndefined();
			expect(typeof name.$update).toBe('function');
			expect(name.$update((draft: any) => draft.$trivia.with({ leading: ['/* c */'] }))).toBeUndefined();
			expect(text(root)).toContain('fn /* c */ f(');
		});

		it('returns the same node from $trivia.with when it is given no side', () => {
			const { root, fn, wrapper, list } = nodes();
			for (const node of [fn, wrapper, list, root, fn.body()]) {
				expect(node.$trivia.with({})).toBe(node);
				expect(node.$trivia.with({ leading: undefined, trailing: undefined })).toBe(node);
			}
		});

		it.each(['fn', 'wrapper', 'list', 'root'] as const)('returns a changed copy from $trivia.with on a %s, and leaves the node as it was', (which) => {
			const node = nodes()[which];
			const before = text(node);
			const commented = node.$trivia.with({ leading: ['/* x */'] });
			expect(commented).not.toBe(node);
			expect(text(commented)).toContain('/* x */');
			expect(text(node)).toBe(before);
			const cleared = commented.$trivia.with({ leading: [] });
			expect(cleared).not.toBe(commented);
			expect(text(cleared)).not.toContain('/* x */');
		});

		it('refuses a member called without its node, with the text of every other member', () => {
			const { fn } = nodes();
			const { $update: update, $withEdits: copy } = fn;
			const { with: sides } = fn.$trivia;
			const { name } = fn.$with;
			expect(() => update((draft: any) => void (draft.name = 'h'))).toThrow(detached('$update'));
			expect(() => copy((draft: any) => void (draft.name = 'h'))).toThrow(detached('$withEdits'));
			expect(() => sides({ leading: ['/* x */'] })).toThrow(detached('$trivia.with'));
			expect(() => name('h')).toThrow(detached('$with.name'));
		});
	});

	it('sets and clears the inner side of an empty node through $trivia.with', () => {
		const block = (engine.parse('fn f() { /* in */ }\n') as any).statements()[0].body();
		const emptied = block.$trivia.with({ inner: [] });
		expect(text(emptied)).not.toContain('/* in */');
		expect(text(emptied.$trivia.with({ inner: ['/* back */'] }))).toContain('/* back */');
		expect(text(block)).toContain('/* in */');
	});

	it('refuses sides on a draft of a comment and of the text in it, read or built', () => {
		const source = '// one\n/// two\nfn a() {}\n';
		const root = engine.parse(source) as any;
		const [line, doc] = root.statements()[0].$trivia.leading();
		expect(() => line.$update((draft: any) => draft.$trivia.with({ leading: ['// x'] }))).toThrow(noSides('line_comment'));
		expect(() => line.$withEdits((draft: any) => draft.$trivia.with({ trailing: [] }))).toThrow(noSides('line_comment'));
		expect(() => doc.$withEdits((draft: any) => draft.content.doc.$trivia.with({ leading: ['/* x */'] }))).toThrow(noSides('doc_comment'));
		expect(text(root)).toBe(source);
		const made = (engine.build as any).lineComment.docOuter(' hello');
		expect(() => made.$withEdits((draft: any) => draft.content.doc.$trivia.with({ leading: ['/* x */'] }))).toThrow(noSides('doc_comment'));
		const rewritten = (draft: any, build: any): void => {
			draft.content.doc = build.docComment(' hi');
			draft.content.doc.$trivia.with({ leading: [] });
		};
		expect(() => made.$withEdits(rewritten)).toThrow(noSides('doc_comment'));
	});

	it('refuses $update, $withEdits and $trivia.with once the engine is disposed, with the text the other calls give', async () => {
		const other = await rust.createEngine({ nodeStorage });
		const { fn, name } = parts(other.parse(SOURCE));
		other.dispose();
		expect(() => fn.$render()).toThrow(DISPOSED);
		expect(() => fn.$update((draft: any) => void (draft.name = 'h'))).toThrow(DISPOSED);
		expect(() => fn.$withEdits((draft: any) => void (draft.name = 'h'))).toThrow(DISPOSED);
		expect(() => fn.$withEdits(() => undefined)).toThrow(DISPOSED);
		expect(() => fn.$trivia.with({ leading: ['/* x */'] })).toThrow(DISPOSED);
		expect(() => fn.$trivia.with({})).toThrow(DISPOSED);
		expect(() => name.$update((draft: any) => draft.$trivia.with({ leading: [] }))).toThrow(DISPOSED);
	});

	it.each([
		['read from source', parsed],
		['built', built]
	] as const)('refuses a $withEdits on a root %s that writes nothing and releases the root in its callback', (_origin, nodes) => {
		const { root } = nodes();
		expect(() => root.$withEdits(() => engine.release(root))).toThrow('was released');
	});

	it('takes $update and $withEdits for members and not for data', () => {
		const { fn } = built();
		expect(isDataKey('$update')).toBe(false);
		expect(isDataKey('$withEdits')).toBe(false);
		const copy = Object.fromEntries(Object.entries(fn).filter(([key]) => isDataKey(key)));
		expect(copy).not.toHaveProperty('$update');
		expect(copy).not.toHaveProperty('$withEdits');
		expect(copy).not.toHaveProperty('$with');
	});
});
