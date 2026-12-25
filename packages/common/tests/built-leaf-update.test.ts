import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Engine } from '@sittir/types';
import rust, { type RustAPI } from '../../rust/src/index.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const GONE = '$update: the place this leaf was first put in is gone, by a release or another edit of its tree: update the node that holds it, node.$update((draft) => …)';
const UNPLACED = 'identifier holds no comments until it is placed: put it in a node first';

describe.each(['object', 'arena'] as const)('a leaf built on its own, in %s storage', (nodeStorage) => {
	let engine: Engine<RustAPI>;
	let build: any;
	beforeAll(async () => {
		engine = await rust.createEngine({ nodeStorage });
		build = engine.build;
	});
	afterAll(() => engine.dispose());

	const text = (node: unknown): string => String(engine.render(node as never));
	const rename = (to: string) => (draft: any) => void (draft.text = to);
	const comment = (entry: string) => (draft: any) => void draft.$trivia.with({ leading: [entry] });
	const parameter = (name: unknown, type: unknown = 'T'): any => build.parameter({ name, type });
	const leafOf = (part: unknown): unknown => (typeof part === 'string' ? build.identifier(part) : part);
	const tupleOf = (...parts: unknown[]): any => build.tupleExpression(...parts.map(leafOf));
	const statementOf = (expression: unknown): any => build.expressionStatement(expression);
	const fnOf = (...parameters: unknown[]): any => build.functionItem({ name: 'f', parameters, body: build.block() });

	describe('placed once', () => {
		it('changes its place and itself through $update, which returns nothing', () => {
			const id = build.identifier('x');
			const fn = fnOf(parameter(id));
			expect(id.$update(rename('y'))).toBeUndefined();
			expect(text(fn)).toBe('fn f(y: T) {}');
			expect(id.$text()).toBe('y');
			expect(id.$render()).toBe('y');
			expect(String(id)).toBe('y');
		});

		it('goes on changing both after an $update of its own', () => {
			const id = build.identifier('x');
			const fn = fnOf(parameter(id));
			for (const name of ['y', 'z', 'w']) {
				id.$update(rename(name));
				expect(text(fn)).toBe(`fn f(${name}: T) {}`);
				expect(id.$text()).toBe(name);
			}
		});

		it('reads in the draft what stands at its place', () => {
			const id = build.identifier('x');
			const fn = fnOf(parameter(id));
			id.$update((draft: any) => {
				expect(draft.$type).toBe(rust.kinds.Identifier);
				expect(draft.text).toBe('x');
				draft.text += '1';
				expect(draft.text).toBe('x1');
			});
			expect(text(fn)).toBe('fn f(x1: T) {}');
		});

		it.each([
			['a slot of a node placed in another', (id: unknown) => [fnOf(parameter(id)), 'fn f(x: T) {}'] as const],
			['a slot of a node that stands alone', (id: unknown) => [parameter(id), 'x: T'] as const],
			['an item of a list', (id: unknown) => [statementOf(tupleOf('a', id, 'b')), '(a, x, b);'] as const],
			['an item of a list inside a list', (id: unknown) => [statementOf(tupleOf('c', tupleOf('a', id))), '(c, (a, x));'] as const]
		])('finds its place in %s', (_name, make) => {
			const id = build.identifier('x');
			const [node, printed] = make(id);
			expect(text(node)).toBe(printed);
			id.$update(rename('name2'));
			expect(text(node)).toBe(printed.replace(/\bx\b/, 'name2'));
		});

		it('follows its holder into the node the holder is placed in later', () => {
			const id = build.identifier('x');
			const param = parameter(id);
			id.$update(rename('y'));
			const fn = fnOf(param);
			id.$update(rename('z'));
			expect(text(fn)).toBe('fn f(z: T) {}');
			const file = build.sourceFile({ statements: [fn] });
			id.$update(rename('w'));
			expect(text(file)).toContain('fn f(w: T) {}');
		});

		it('follows a place it is given by a draft', () => {
			const fn = fnOf(parameter('a'));
			const id = build.identifier('x');
			fn.$update((draft: any) => void (draft.name = id));
			expect(text(fn)).toBe('fn x(a: T) {}');
			id.$update(rename('y'));
			expect(text(fn)).toBe('fn y(a: T) {}');
		});

		it('follows its place in a copy a $with setter or $withEdits makes', () => {
			const fn = fnOf(parameter('a'));
			const [set, drafted] = [build.identifier('x'), build.identifier('x')];
			const [byName, byDraft] = [fn.$with.name(set), fn.$withEdits((draft: any) => void (draft.name = drafted))];
			set.$update(rename('y'));
			drafted.$update(rename('z'));
			expect([fn, byName, byDraft].map(text)).toEqual(['fn f(a: T) {}', 'fn y(a: T) {}', 'fn z(a: T) {}']);
		});

		it('writes a comment into its place alone', () => {
			const id = build.identifier('x');
			const fn = fnOf(parameter(id));
			id.$update(comment('/* c */'));
			expect(text(fn)).toBe('fn f(/* c */ x: T) {}');
			expect(id.$render()).toBe('x');
			expect(text(fnOf(parameter(id)))).toBe('fn f(x: T) {}');
			id.$update(rename('y'));
			expect(text(fn)).toBe('fn f(/* c */ y: T) {}');
		});

		it('changes nothing when the callback throws, writes nothing or gives a text its kind refuses', () => {
			const id = build.identifier('x');
			const fn = fnOf(parameter(id));
			const failed = new Error('no');
			expect(() =>
				id.$update((draft: any) => {
					draft.text = 'y';
					throw failed;
				})
			).toThrow(failed);
			id.$update(() => undefined);
			for (const refused of ['1x', '', 'a b', 7]) expect(() => id.$update((draft: any) => void (draft.text = refused))).toThrow(/^identifier: text /);
			expect([text(fn), id.$text()]).toEqual(['fn f(x: T) {}', 'x']);
			id.$update(rename('y'));
			expect([text(fn), id.$text()]).toEqual(['fn f(y: T) {}', 'y']);
		});
	});

	describe('placed more than once', () => {
		it('changes its first place, and gives a later use the text it has then', () => {
			const T = build.identifier('T');
			const [one, two] = [fnOf(parameter(T)), fnOf(parameter(T))];
			T.$update(rename('U'));
			expect([one, two, fnOf(parameter(T))].map(text)).toEqual(['fn f(U: T) {}', 'fn f(T: T) {}', 'fn f(U: T) {}']);
		});

		it('takes the first place in a list it is given to twice', () => {
			const id = build.identifier('x');
			const statement = statementOf(tupleOf(id, id));
			id.$update(rename('y'));
			expect(text(statement)).toBe('(y, x);');
		});
	});

	describe('when its place is gone', () => {
		it.each([
			['its tree was released', (fn: any) => engine.release(fn)],
			['another edit changed the leaf there', (fn: any) => fn.parameters()[0].name().$update(rename('other'))],
			['another edit replaced it', (fn: any) => fn.$update((draft: any) => void (draft.parameters = [build.parameter({ name: 'b', type: 'B' })]))],
			['another edit changed the tree elsewhere', (fn: any) => fn.$update((draft: any) => void (draft.name = 'g'))]
		])('refuses $update after %s, and keeps its own text', (_name, end) => {
			const T = build.identifier('T');
			const fn = fnOf(parameter(T));
			end(fn);
			let ran = false;
			expect(() => T.$update(() => void (ran = true))).toThrow(GONE);
			expect(ran).toBe(false);
			expect([T.$text(), T.$render(), String(T)]).toEqual(['T', 'T', 'T']);
			const next = fnOf(parameter(T));
			expect(text(next)).toBe('fn f(T: T) {}');
			expect(() => T.$update(rename('U'))).toThrow(GONE);
			expect(text(next)).toBe('fn f(T: T) {}');
		});

		it('gives the text its last own $update left after its tree is released', () => {
			const T = build.identifier('T');
			const fn = fnOf(parameter(T));
			T.$update(rename('U'));
			engine.release(fn);
			expect(T.$text()).toBe('U');
			expect(text(fnOf(parameter(T)))).toBe('fn f(U: T) {}');
		});
	});

	describe('without a place', () => {
		it('changes itself through $update, and is placed as it is then', () => {
			const id = build.identifier('x');
			id.$update(rename('y'));
			expect(id.$text()).toBe('y');
			const fn = fnOf(parameter(id));
			id.$update(rename('z'));
			expect([text(fn), id.$text()]).toEqual(['fn f(z: T) {}', 'z']);
		});

		it('refuses a comment, with a change of its text too', () => {
			const id = build.identifier('x');
			expect(() => id.$update(comment('/* c */'))).toThrow(UNPLACED);
			expect(() =>
				id.$update((draft: any) => {
					draft.text = 'y';
					draft.$trivia.with({ leading: ['/* c */'] });
				})
			).toThrow(UNPLACED);
			expect(id.$text()).toBe('x');
		});

		it('has no place in a build that fails', () => {
			const id = build.identifier('x');
			expect(() =>
				build.functionItem({
					name: 'f',
					parameters: [parameter(id)],
					get body() {
						throw new Error('no body');
					}
				})
			).toThrow('no body');
			expect(() => tupleOf(id, {})).toThrow();
			const fresh = build.identifier('v');
			expect(() => tupleOf(fresh, {})).toThrow();
			const statement = statementOf(tupleOf(fresh, 'w'));
			fresh.$update(rename('y'));
			expect(text(statement)).toBe('(y, w);');
		});

		it('is refused in a list that stands alone, as every item of one is', () => {
			const id = build.identifier('x');
			const tuple = tupleOf(id, 'b');
			expect(() => id.$update(rename('y'))).toThrow('$update: this list stands alone');
			const statement = statementOf(tuple);
			id.$update(rename('y'));
			expect(text(statement)).toBe('(y, b);');
		});

		it('gets none from another engine, which copies it', async () => {
			const other = await rust.createEngine({ nodeStorage });
			const id = build.identifier('x');
			const there = other.build.parameter({ name: id, type: 'T' } as never);
			const here = parameter(id);
			id.$update(rename('y'));
			expect([String(other.render(there as never)), text(here), id.$text()]).toEqual(['x: T', 'y: T', 'y']);
			other.dispose();
		});
	});

	it('refuses $update while a callback edits its tree or itself, and while a build runs', () => {
		const id = build.identifier('x');
		const fn = fnOf(parameter(id));
		expect(() => fn.$update(() => id.$update(rename('y')))).toThrow('$update: a callback is editing this tree');
		expect(() => id.$update(() => id.$update(rename('y')))).toThrow('$update: a callback is editing this tree');
		const lone = build.identifier('v');
		expect(() => lone.$update(() => lone.$update(rename('y')))).toThrow('$update: a callback is editing this tree');
		const config = {
			name: 'g',
			get body() {
				id.$update(rename('y'));
				return build.block();
			}
		};
		expect(() => build.functionItem(config)).toThrow('$update called while a build is running');
		expect([text(fn), id.$text(), lone.$text()]).toEqual(['fn f(x: T) {}', 'x', 'v']);
	});

	it('has $update and no $with, $withEdits or $trivia', () => {
		const id = build.identifier('x');
		expect(typeof id.$update).toBe('function');
		for (const member of ['$with', '$withEdits', '$trivia', '$equals']) expect(member in id).toBe(false);
		expect(Object.keys(id)).toEqual(['$type', '$text']);
	});
});

describe.each(['object', 'arena'] as const)('the text of a leaf in a draft, in %s storage', (nodeStorage) => {
	let engine: Engine<RustAPI>;
	beforeAll(async () => {
		engine = await rust.createEngine({ nodeStorage });
	});
	afterAll(() => engine.dispose());

	const text = (node: unknown): string => String(engine.render(node as never));
	const parsed = (source: string): any => engine.parse(source);

	it('is written in place, and keeps the comments and blanks beside the leaf', () => {
		const root = parsed('fn /* a */ f /* b */(x:  T) {}\n');
		const fn = (): any => root.statements()[0];
		fn().$update((draft: any) => void (draft.name.text = 'g'));
		expect(text(root)).toBe('fn /* a */ g /* b */(x:  T) {}\n');
		fn().name().$update((draft: any) => void (draft.text += '2'));
		expect(text(root)).toBe('fn /* a */ g2 /* b */(x:  T) {}\n');
	});

	it('is written together with a comment beside the leaf', () => {
		const root = parsed('fn f(x: T) {}\n');
		root.statements()[0].parameters()[0].type().$update((draft: any) => {
			draft.text = 'U';
			draft.$trivia.with({ trailing: ['/* t */'] });
		});
		expect(text(root)).toBe('fn f(x: U /* t */) {}\n');
	});

	it('is written for an item of a list and in a copy', () => {
		const tuple = parsed('fn f() { (a, /* k */ b, c); }\n').statements()[0].body().statements()[0].content().expression();
		const copy = tuple.$withEdits((draft: any) => void (draft[1].text = 'd'));
		expect(text(copy)).toBe('(a, /* k */ d, c)');
		expect(text(tuple)).toBe('(a, /* k */ b, c)');
	});

	it('writes nothing when it is the text the leaf has', () => {
		const root = parsed('fn f() {}\n');
		const fn = root.statements()[0];
		fn.$update((draft: any) => void (draft.name.text = 'f'));
		expect(fn.name().$text()).toBe('f');
		expect(fn.$withEdits((draft: any) => void (draft.name.text = 'f'))).toBe(fn);
	});

	it('is refused for a node made of parts, with the parts to write', () => {
		const root = parsed('fn f() { 1u8; }\n');
		const literal = (): any => root.statements()[0].body().statements()[0].content().expression();
		const parts = 'its text is made of its parts, so write those: draft.content, draft.suffix';
		expect(() => literal().$update((draft: any) => void (draft.text = '2'))).toThrow(parts);
		expect(() => root.statements()[0].$update((draft: any) => void (draft.text = 'x'))).toThrow('function_item: its text is made of its parts');
		literal().$update((draft: any) => {
			expect(draft.text).toBeUndefined();
			draft.content = '2';
		});
		expect(text(root)).toContain('2u8;');
	});

	it.fails('keeps the blank after a comment on one side when the other side or the text changes', () => {
		const root = parsed('fn /* a */ f /* b */ (x: T) {}\n');
		root.statements()[0].name().$update((draft: any) => {
			draft.text = 'g';
			draft.$trivia.with({ leading: ['/* z */'] });
		});
		expect(text(root)).toBe('fn /* z */ g /* b */ (x: T) {}\n');
	});

	it("is checked by the kind's builder", () => {
		const root = parsed('fn f() {}\n');
		expect(() => root.statements()[0].$update((draft: any) => void (draft.name.text = '1'))).toThrow(/^identifier: text /);
		expect(text(root)).toBe('fn f() {}\n');
	});
});
