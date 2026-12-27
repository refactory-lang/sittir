import { setImmediate as nextTurn } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Engine } from '@sittir/types';
import { recordOf } from '@sittir/common/utils';
import { dataOf } from '../src/handle.ts';
import rust, { type RustAPI } from '../../rust/src/index.ts';
import typescript from '../../typescript/src/index.ts';
import { promiseLike } from './support/promise-like.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Callback = (draft: any, build: any) => unknown;

const EXPIRED = 'this node was read before an edit changed its tree: read it again from its root';
const BEING_EDITED = '$update: a callback is editing this tree';
const FILE = '// top\nfn f(a: A, b: B) { g(x); g(x); }\n\n// two\nfn h() {}\n';

const update = (node: any, callback: Callback): void => node.$update(callback);
const edited = (node: any, callback: Callback): any => node.$withEdits(callback);
const renamed =
	(name: string): Callback =>
	(draft) =>
		void (draft.name = name);
const secondCall = (root: any): any => root.statements()[0].body().statements()[1].content().expression();
const commentOver = (node: any): any => node.$trivia.leading().find((entry: unknown) => typeof entry === 'object');
const outcome = (run: () => unknown): unknown => {
	try {
		return run();
	} catch (error) {
		return (error as Error).message;
	}
};

describe.each(['object', 'arena'] as const)('$update in %s storage', (nodeStorage) => {
	let engine: Engine<RustAPI>;
	let away: Engine<RustAPI>;
	let build: any;
	beforeAll(async () => {
		[engine, away] = await Promise.all([rust.createEngine({ nodeStorage }), rust.createEngine({ nodeStorage })]);
		({ build } = engine);
	});
	afterAll(() => [engine, away].forEach((made) => made.dispose()));

	const parse = (source: string): any => engine.parse(source);
	const text = (node: unknown): string => String(engine.render(node as never));

	it('changes the tree its root holds, and returns nothing', () => {
		const root = parse('fn foo(a: i32, b: i32) {}');
		const returned = root.statements()[0].$update((draft: any) => draft.parameters.reverse());
		expect([returned, text(root)]).toEqual([undefined, 'fn foo(b: i32, a: i32) {}']);
	});

	const selections: readonly (readonly [title: string, pick: (root: any) => any, callback: Callback, file: string])[] = [
		['the root', (root) => root, (draft) => draft.statements.reverse(), '// two\nfn h() {}\n\n// top\nfn f(a: A, b: B) { g(x); g(x); }\n'],
		['a statement', (root) => root.statements()[1], renamed('z'), FILE.replace('fn h', 'fn z')],
		['an item of a list', (root) => root.statements()[0].parameters()[1], renamed('z'), FILE.replace('b: B', 'z: B')],
		['the second of two equal statements', (root) => secondCall(root), (draft, builders) => void (draft.function = builders.identifier('k')), FILE.replace('g(x); }', 'k(x); }')],
		['a block', (root) => root.statements()[0].body(), (draft) => draft.statements.pop(), FILE.replace('{ g(x); g(x); }', '{\n    g(x);\n}')],
		['a comment', (root) => commentOver(root.statements()[1]), (draft) => void (draft.content = engine.build.lineComment(' new' as never).content()), FILE.replace('// two', '// new')]
	];

	it.each(selections)('changes %s where it stands, as the same edit of it through $with does', (_, pick, callback, file) => {
		const [root, other] = [parse(FILE), parse(FILE)];
		update(pick(root), callback);
		expect(text(root)).toBe(file);
		expect(text(pick(root))).toBe(text(edited(pick(other), callback)));
		expect(text(other)).toBe(FILE);
	});

	it('changes the comments of a word where it stands', () => {
		const root = parse(FILE);
		update(root.statements()[0].name(), (draft) => draft.$trivia.with({ leading: ['/* n */'] }));
		update(root.statements()[0].name(), (draft) => draft.$trivia.with({ trailing: ['/* t */'] }));
		update(root.statements()[1], renamed('z'));
		expect(text(root)).toBe(FILE.replace('fn f', 'fn /* n */ f /* t */').replace('fn h', 'fn z'));
	});

	it('changes the comments of a leaf where it stands in what was built', () => {
		const call = build.callExpression({ function: build.identifier('x'), arguments: build.arguments() });
		update(call.function(), (draft) => draft.$trivia.with({ leading: ['/* n */'] }));
		expect(text(call)).toBe('/* n */ x()');
	});

	it('changes what a query found, from the root, from a node inside it and from another hit', () => {
		const second = (root: any): any => root.$query().$descendants.ofType(rust.kinds.Parameter).at(1);
		const inside = (root: any): any => root.statements()[0].$query().$descendants.ofType(rust.kinds.Parameter).at(1);
		const nested = (root: any): any => root.$query().$descendants.ofType(rust.kinds.FunctionItem).at(0).$query().$descendants.ofType(rust.kinds.Parameter).where((slots: any) => slots.name.eq('b')).at(0);
		for (const find of [second, inside, nested]) {
			const root = parse(FILE);
			update(find(root), renamed('z'));
			expect(text(root)).toBe(FILE.replace('b: B', 'z: B'));
		}
	});

	it('changes the one of two equal nodes a query found', () => {
		const root = parse(FILE);
		const calls = [...root.$query().$descendants.ofType(rust.kinds.CallExpression)] as any[];
		expect(calls.map(text)).toEqual(['g(x)', 'g(x)']);
		update(calls[1], (draft, builders) => void (draft.function = builders.identifier('k')));
		expect(text(root)).toBe(FILE.replace('g(x); }', 'k(x); }'));
	});

	it('gives a query begun before a change no way into the tree the change made', () => {
		const root = parse(FILE);
		const before = [...parse(FILE).$query().$descendants.ofType(rust.kinds.Identifier)].map((name: any) => name.$text());
		const saved = root.$query();
		const names = saved.$descendants.ofType(rust.kinds.Identifier);
		const begun = names[Symbol.iterator]();
		const first = begun.next().value;
		update(root.statements()[1], renamed('z'));
		if (nodeStorage === 'arena') for (const read of [() => [...begun], () => [...names], () => saved.$children.at(0)]) expect(read).toThrow(EXPIRED);
		else {
			const [rest, again] = [[...begun], [...names]] as any[][];
			expect([[first, ...rest!], again!].map((found) => found.map((name) => name.$text()))).toEqual([before, before]);
			for (const old of [first, ...rest!, ...again!]) expect(() => update(old, vi.fn())).toThrow(EXPIRED);
		}
		expect(text(root)).toBe(FILE.replace('fn h', 'fn z'));
	});

	it('changes what was built, a result of $with and what they hold, and leaves what they were made from', () => {
		const made = build.functionItem({ name: 'f', parameters: [build.parameter({ name: 'a', type: 'A' })] });
		update(made.parameters()[0], renamed('z'));
		update(made, renamed('g'));
		expect(text(made)).toBe('fn g(z: A) {}');
		const root = parse(FILE);
		for (const result of [root.statements()[0].$with.name(build.identifier('made')), edited(root.statements()[0], renamed('made'))]) {
			update(result.parameters()[0], renamed('z'));
			expect(text(result)).toBe('// top\nfn made(z: A, b: B) { g(x); g(x); }');
		}
		expect(text(root)).toBe(FILE);
	});

	it('changes a tree again and again', () => {
		const root = parse(FILE);
		for (let n = 0; n < 100; n++) update(root.statements()[n % 2], renamed(`n${n}`));
		expect(text(root)).toBe(FILE.replace('fn f', 'fn n98').replace('fn h', 'fn n99'));
	});

	const attempts: readonly (readonly [title: string, callback: Callback, refusal: string | undefined])[] = [
		['writes nothing', (draft) => [draft.name.text, draft.parameters.push(), draft.parameters.splice(1, 0)], undefined],
		[
			'throws',
			(draft) => {
				draft.name = 'z';
				draft.parameters.pop();
				throw new Error('stop');
			},
			'stop'
		],
		['leaves a list with a hole', (draft) => void delete draft.parameters[0], 'has no item at 0'],
		['returns a promise', (draft) => ((draft.name = 'z'), Promise.resolve()), 'a draft callback is synchronous; it returned a promise'],
		['returns a function that is a promise', (draft) => ((draft.name = 'z'), promiseLike(() => 42)), 'a draft callback is synchronous; it returned a promise'],
		['returns a list that is a promise', (draft) => ((draft.name = 'z'), promiseLike([])), 'a draft callback is synchronous; it returned a promise']
	];

	it.each(attempts)('keeps the tree, its views and its read when the callback %s', (_, callback, refusal) => {
		const root = parse(FILE);
		const statements = root.statements();
		const name = statements[0].name();
		if (refusal === undefined) update(statements[0], callback);
		else expect(() => update(statements[0], callback)).toThrow(refusal);
		expect(text(root)).toBe(FILE);
		expect(root.statements()).toBe(statements);
		expect(statements[0].name()).toBe(name);
		expect([...root.$query().$descendants.ofType(rust.kinds.FunctionItem)].map((fn: any) => fn.name().$text())).toEqual(['f', 'h']);
		expect(root.$snapshot()).toEqual(parse(FILE).$snapshot());
		update(statements[0], renamed('z'));
		expect(text(root)).toBe(FILE.replace('fn f', 'fn z'));
	});

	it.runIf(nodeStorage === 'object')('reads what it left alone no second time, however often the tree is changed', () => {
		const root: any = engine.parse('fn a() {}\nfn b() {}\nfn c() {}\n');
		const read = (): object[] => root.statements().map((item: object) => dataOf(item));
		const [, ...before] = read();
		for (const name of ['x', 'y']) {
			update(root.statements()[0], renamed(name));
			const [, ...after] = read();
			expect(after.map((data, at) => data === before[at])).toEqual([true, true]);
		}
		expect(String(root)).toBe('fn y() {}\nfn b() {}\nfn c() {}\n');
	});

	it('ends the views of the tree it changed: none updates it, and in arena storage none reads', () => {
		const root = parse(FILE);
		const [changed, kept] = root.statements();
		const [parameter, name] = [changed.parameters()[0], kept.name()];
		const found = root.$query().$descendants.ofType(rust.kinds.Parameter).at(1);
		update(changed, renamed('z'));
		const callback = vi.fn();
		for (const old of [changed, kept, parameter, name, found]) expect(() => update(old, callback)).toThrow(EXPIRED);
		expect(callback).not.toHaveBeenCalled();
		if (nodeStorage === 'arena') {
			const reads = [() => changed.name(), () => kept.body(), () => parameter.name(), () => found.name(), () => name.$text(), () => text(kept), () => kept.$trivia.leading(), () => name.$trivia.leading(), () => kept.$query(), () => kept.$snapshot(), () => kept.$with.name(build.identifier('q')), () => edited(kept, renamed('q')), () => build.sourceFile({ statements: [kept] })];
			for (const [at, read] of reads.entries()) expect(read, String(at)).toThrow(EXPIRED);
		} else expect([changed.name().$text(), parameter.name().$text(), found.name().$text(), name.$text(), text(kept)]).toEqual(['f', 'a', 'b', 'h', '// two\nfn h() {}']);
		const [again, unchanged] = root.statements();
		expect([again.name().$text(), unchanged.name().$text(), unchanged === kept, unchanged === root.statements()[1]]).toEqual(['z', 'h', false, true]);
	});

	it('refuses to update a tree a callback is editing, through every view of it, and updates any other', () => {
		const root = parse(FILE);
		const [fn, other] = root.statements();
		const nested = vi.fn();
		const refuses = (): void => {
			for (const view of [fn, root, other, fn.parameters()[0], fn.name()]) expect(() => update(view, nested)).toThrow(BEING_EDITED);
		};
		edited(fn, refuses);
		const [second, third] = [parse('fn s() {}'), away.parse('fn t() {}') as any];
		update(fn, (draft) => {
			draft.name = 'z';
			refuses();
			edited(other, refuses);
			update(second.statements()[0], renamed('near'));
			update(third.statements()[0], renamed('far'));
			refuses();
		});
		expect(nested).not.toHaveBeenCalled();
		expect([text(root), text(second), String(away.render(third))]).toEqual([FILE.replace('fn f', 'fn z'), 'fn near() {}', 'fn far() {}']);
	});

	it('leaves a result of $with made before it, comments beside its keywords included', () => {
		const root = parse('async /* a */ fn f() {}\nfn h() {}\n');
		const made = root.statements()[0].$with.name(build.identifier('made'));
		update(root.statements()[0], renamed('z'));
		expect([text(made), text(root)]).toEqual(['async /* a */ fn made() {}', 'async /* a */ fn z() {}\nfn h() {}\n']);
	});

	it.each([
		['$with', edited],
		['$update', update]
	] as const)('refuses in %s what was placed from a tree that then changed, unless something else took its place', (_, edit) => {
		const donors = (): { readonly fn: any; readonly item: any } => {
			const fn = parse('fn d(p: P) {}').statements()[0];
			return { fn, item: fn.parameters()[0] };
		};
		const target = (): any => parse('fn f(a: A) {}').statements()[0];
		const placing: readonly ((draft: any, builders: any, item: any) => void)[] = [
			(draft, _build, item) => void (draft.parameters[0] = item),
			(draft, builders, item) => draft.parameters.push(builders.parameter({ name: 'n', type: item.type() }))
		];
		for (const place of placing) {
			const { fn, item } = donors();
			const placed: Callback = (draft, builders) => {
				place(draft, builders, item);
				update(fn, renamed('e'));
			};
			expect(() => edit(target(), placed)).toThrow(EXPIRED);
		}
		const { fn, item } = donors();
		edit(target(), (draft, builders) => {
			draft.parameters[0] = item;
			draft.parameters[0] = builders.parameter({ name: 'x', type: 'X' });
			update(fn, renamed('e'));
		});
	});

	it('takes a node from the tree it changes and from another, and leaves the other', () => {
		const [root, donors] = [parse(FILE), parse('fn d(p: P) {}')];
		update(root.statements()[1], (draft) => draft.parameters.push(root.statements()[0].parameters()[0], donors.statements()[0].parameters()[0]));
		expect([text(root), text(donors)]).toEqual([FILE.replace('fn h()', 'fn h(a: A, p: P)'), 'fn d(p: P) {}']);
	});

	it('leaves what it changes to the scope that holds it', () => {
		const outer = parse(FILE);
		const own = build.functionItem({ name: 'f' });
		let released: any;
		{
			using _scope = engine.scope();
			update(outer.statements()[0], renamed('z'));
			update(own, renamed('k'));
			released = build.functionItem({ name: 'f' });
			update(released, renamed('r'));
		}
		expect([text(outer), text(own)]).toEqual([FILE.replace('fn f', 'fn z'), 'fn k() {}']);
		expect(() => update(released, renamed('again'))).toThrow('was released');
		if (nodeStorage === 'object') expect(text(released)).toBe('fn r() {}');
		update(own, renamed('again'));
		expect(text(own)).toBe('fn again() {}');
	});

	it.each([
		['built', () => build.functionItem({ name: 'f', parameters: [build.parameter({ name: 'a', type: build.identifier('A') })], body: build.block() }), (root: any) => root.parameters()[0]],
		['parsed', () => parse('fn f(a: A) {}\n'), (root: any) => root.statements()[0].parameters()[0]]
	])('is refused through a child of a %s tree that was released, which object storage reads on', (_, make, childOf) => {
		const root = make();
		const child = childOf(root);
		engine.release(root);
		let called = false;
		expect(() => update(child, () => void (called = true))).toThrow('was released');
		expect(called).toBe(false);
		if (nodeStorage === 'arena') return void expect(() => text(child)).toThrow('was released');
		expect(text(child)).toBe('a: A');
		expect(() => update(childOf(root), renamed('z'))).toThrow('was released');
		expect(text(root).trim()).toBe('fn f(a: A) {}');
	});

	it.each<[way: string, change: (root: any) => void]>([
		['through what it holds', (root) => update(root.statements()[0], renamed('z'))],
		['through what it holds, and is read again', (root) => (update(root.statements()[0], renamed('z')), root.statements())],
		['itself', (root) => update(root, (draft) => void (draft.statements[0].name = 'z'))]
	])('leaves the root what its parse reported, and none of what reads its text, where it is changed %s', (_, change) => {
		const root = parse('fn f() {}\n@@\nfn h() {}\n');
		const errors = root.$errors;
		expect(errors).toHaveLength(1);
		change(root);
		expect(root.$errors).toEqual(errors);
		expect(() => root.$query()).toThrow('this node holds no parsed tree');
		expect(() => root.$snapshot()).toThrow('this node holds no parsed tree');
	});

	it('makes a node with none of what the parse reported', () => {
		const root = parse('fn f() {}\n@@\nfn h() {}\n');
		expect([root.$with.statements(root.statements()[0]), edited(root, (draft) => draft.statements.pop())].map((made) => made.$errors)).toEqual([undefined, undefined]);
		expect(root.$errors).toHaveLength(1);
	});

	const operations: Readonly<Record<string, (root: any) => unknown>> = {
		'engine.render': text,
		'$render()': (root) => String(root.$render()),
		'toString()': (root) => String(root),
		'an accessor': (root) => root.statements().map(text),
		'$has()': (root) => [root.$has?.('shebang'), root.shebang()],
		'$trivia.leading()': (root) => root.$trivia.leading(),
		'a direct setter': (root) => text(root.$with.statements(root.statements()[1])),
		'a $with callback': (root) => text(edited(root, (draft) => draft.statements.pop())),
		'an $update of the root': (root) => (update(root, (draft) => draft.statements.pop()), text(root)),
		'an $update of what it holds': (root) => (update(root.statements()[1], renamed('y')), text(root)),
		'a comment over it': (root) => (update(root, (draft) => draft.$trivia.with({ trailing: ['// end'] })), text(root)),
		'$equals()': (root) => [root.$equals(root), root.$equals(root.statements()[0])],
		'$engine()': (root) => root.$engine() === engine,
		'$query() of what it holds': (root) => outcome(() => [...root.statements()[1].$query().$descendants].length),
		'$snapshot() of what it holds': (root) => outcome(() => root.statements()[1].$snapshot()),
		'a release': (root) => (engine.release(root), String(outcome(() => text(root))).replace(/\d+/g, 'n'))
	};

	it.each(Object.entries(operations))('answers %s first after a change as the $with result does', (_, operation) => {
		const changed = parse(FILE);
		update(changed.statements()[0], renamed('z'));
		const made = edited(parse(FILE), (draft) => void (draft.statements[0].name = 'z'));
		expect(operation(changed)).toEqual(operation(made));
	});

	it('names the same node by two current views alone', () => {
		const root = parse(FILE);
		const [first, second] = root.statements();
		update(first, renamed('z'));
		const [changed, unchanged] = root.statements();
		expect([root.$equals(root), changed.$equals(root.statements()[0]), unchanged.$equals(root.statements()[1]), changed.$equals(first), first.$equals(changed), first.$equals(first)]).toEqual([true, true, true, false, false, true]);
		expect([unchanged.$equals(second), second.$equals(unchanged)]).toEqual(nodeStorage === 'object' ? [true, true] : [false, false]);
	});

	it('refuses an item of a list that stands alone, updates the list, and updates the same item inside a tree', () => {
		const found = (): any => parse('fn f() { g(a, b); }').$query().$descendants.ofType(rust.kinds.Arguments).at(0);
		const list = edited(found(), (draft, builders) => draft.push(builders.identifier('c')));
		const comment: Callback = (draft) => draft.$trivia.with({ leading: ['/* n */'] });
		expect(() => update(list[0], comment)).toThrow('$update: this list stands alone, and its items have no way back to it');
		update(list, (draft) => draft.reverse());
		expect(text(list)).toBe('(c, b, a)');
		const root = parse('fn f() { g(a, b); }');
		update(root.statements()[0].body().statements()[0].content().expression().arguments()[1], comment);
		expect(text(root)).toBe('fn f() { g(a, /* n */ b); }');
	});

	it('reads a built comment back from a word of what was placed, in a tree and in a list that stands alone', () => {
		const commented = (): any => {
			const item = build.parameter({ name: 'n', type: 'N' });
			item.name().$update((draft: any) => {
				draft.$trivia.with({ leading: [build.blockComment(build.blockCommentRegular(' c '))] });
			});
			return item;
		};
		const comments = (item: any): readonly string[] => item.name().$trivia.leading().map((entry: any) => String(entry.$render()));
		const fn = parse('fn f(a: A) {}').statements()[0].$with.parameters(commented());
		expect([comments(fn.parameters()[0]), text(fn)]).toEqual([['/* c */'], 'fn f(/* c */ n: N) {}']);
		const found = parse('fn f() { g(a, b); }').$query().$descendants.ofType(rust.kinds.Arguments).at(0);
		const call = build.callExpression({ function: build.identifier('k'), arguments: build.arguments() });
		call.function().$update((draft: any) => {
			draft.$trivia.with({ leading: [build.blockComment(build.blockCommentRegular(' c '))] });
		});
		const list = edited(found, (draft) => draft.push(call));
		expect([list[2].function().$trivia.leading().map((entry: any) => String(entry.$render())), text(list)]).toEqual([['/* c */'], '(a, b, /* c */ k())']);
	});

	it('keeps the kind of a root whose form it changes, and shows the change through every reference to it', async () => {
		using ts: any = await typescript.createEngine({ nodeStorage });
		const root = ts.parse('x = 1.5e-3;\n');
		const number = (): any => root.statements()[0].expression().right();
		const made = number().$with.fraction('25');
		const other = edited(made, () => undefined);
		update(made, (draft) => void (draft.exponent = undefined));
		expect([other === made, String(other), other.exponent(), other.marker(), other.$type]).toEqual([true, '1.25', undefined, undefined, typescript.kinds.NumberFloatPoint]);
		update(number(), (draft) => void (draft.exponent = undefined));
		expect([String(root), number().exponent(), number().$type]).toEqual(['x = 1.5;\n', undefined, typescript.kinds.NumberFloatPoint]);
	});
});

type Donor = 'a built node' | 'a result of $with' | 'a parsed node';
type Holder = 'a setter' | '$with' | '$update' | 'a builder';

describe.each(['object', 'arena'] as const)('a node and the tree it was placed in, in %s storage', (nodeStorage) => {
	let engine: Engine<RustAPI>;
	let build: any;
	beforeAll(async () => {
		engine = await rust.createEngine({ nodeStorage });
		({ build } = engine);
	});
	afterAll(() => engine.dispose());

	const flat = (node: unknown): string => String(node).replace(/\s+/g, ' ').trim();
	const file = (source = 'fn z() {}\n'): any => engine.parse(source as never);
	const parameter = (name: string): any => build.parameter({ name, type: build.identifier('T') });
	const functionOf = (name: string, ...parameters: unknown[]): any => build.functionItem({ name, parameters, body: build.block() });

	const donors: Readonly<Record<Donor, () => { readonly node: any; readonly from: any }>> = {
		'a built node': () => {
			const node = functionOf('k', parameter('a'));
			return { node, from: node };
		},
		'a result of $with': () => {
			const node = file('fn g(a: T) {}\n').statements()[0].$with.name(build.identifier('k'));
			return { node, from: node };
		},
		'a parsed node': () => {
			const from = file('fn k(a: T) {}\n');
			return { node: from.statements()[0], from };
		}
	};
	const holders: Readonly<Record<Holder, (node: unknown) => any>> = {
		'a setter': (node) => file().$with.statements(node),
		$with: (node) => edited(file(), (draft) => void (draft.statements[0] = node)),
		$update: (node) => {
			const root = file();
			update(root, (draft) => void (draft.statements[0] = node));
			return root;
		},
		'a builder': (node) => build.sourceFile({ statements: [node] })
	};
	const changes: Readonly<Record<string, readonly [change: (root: any) => void, after: string]>> = {
		'a child of it': [(root) => update(root.statements()[0].parameters()[0], renamed('n')), 'fn k(n: T) {}'],
		it: [(root) => update(root.statements()[0], renamed('n')), 'fn n(a: T) {}'],
		'the root': [(root) => update(root, (draft) => void (draft.statements[0].name = 'n')), 'fn n(a: T) {}'],
		'the root, which drops it': [(root) => update(root, (draft) => void draft.statements.pop()), '']
	};
	const holds = Object.keys(holders) as Holder[];
	const refused = (node: unknown): void => {
		const callback = vi.fn();
		expect(() => update(node, callback)).toThrow(EXPIRED);
		expect(callback).not.toHaveBeenCalled();
	};

	for (const [donor, holder] of (['a built node', 'a result of $with'] as const).flatMap((donor) => holds.map((holder) => [donor, holder] as const))) {
		it(`makes ${donor} its place in the tree ${holder} put it in, which an update through it changes once`, () => {
			const { node } = donors[donor]();
			const root = holders[holder](node);
			expect([root.statements()[0].$equals(node), node.$equals(root.statements()[0])]).toEqual([true, true]);
			update(node, renamed('n'));
			expect(flat(root)).toBe('fn n(a: T) {}');
			refused(node);
		});

		for (const [through, [change, after]] of Object.entries(changes)) {
			it(`makes ${donor} a view of what was there once the tree ${holder} put it in is updated through ${through}`, () => {
				const { node } = donors[donor]();
				const root = holders[holder](node);
				change(root);
				expect(flat(root)).toBe(after);
				refused(node);
			});
		}
	}

	for (const holder of holds) {
		it(`leaves the tree ${holder} placed a parsed node in as it was when the node is updated`, () => {
			const { node, from } = donors['a parsed node']();
			const root = holders[holder](node);
			update(node, renamed('n'));
			expect([flat(from), flat(root)]).toEqual(['fn n(a: T) {}', 'fn k(a: T) {}']);
		});

		for (const [through, [change, after]] of Object.entries(changes)) {
			it(`leaves a parsed node as it was when the tree ${holder} placed it in is updated through ${through}`, () => {
				const { node, from } = donors['a parsed node']();
				const root = holders[holder](node);
				change(root);
				expect([flat(root), flat(node), flat(node.parameters()[0]), flat(from)]).toEqual([after, 'fn k(a: T) {}', 'a: T', 'fn k(a: T) {}']);
			});
		}
	}

	it('changes a tree when a node inside what was placed in it is updated', () => {
		const inner = parameter('a');
		const root = file().$with.statements(functionOf('k', inner));
		root.statements()[0].name();
		update(inner, renamed('n'));
		expect(flat(root)).toBe('fn k(n: T) {}');
		refused(inner);
	});

	it('gives each tree a node is placed in after its first what the node was then', () => {
		const first = functionOf('f', parameter('a'));
		const made = ['b', 'c', 'd'].map((name) => {
			update(first.parameters()[0], renamed(name));
			return functionOf('f', first.parameters()[0]);
		});
		expect([first, ...made].map(flat)).toEqual(['fn f(d: T) {}', 'fn f(b: T) {}', 'fn f(c: T) {}', 'fn f(d: T) {}']);
	});
});

describe('$update in arena storage, with the addresses of the tree it replaced used again', () => {
	const SOURCE = 'fn a() { x; }\nfn b() { y; }\nfn c() { z; }\n';
	type ReadArena = { readOf(at: number): number };

	async function parsedAt(engine: any, at: number): Promise<any> {
		for (let n = 0; n < 1 << 20; n++) {
			const fresh = engine.parse(SOURCE);
			if (recordOf(fresh) === at) return fresh;
			fresh[Symbol.dispose]();
			if (n % 4096 === 0) await nextTurn();
		}
		throw new Error(`no parse came back to address ${at}`);
	}

	it('refuses a view of the replaced tree before it reads the record now at its address', async () => {
		using engine: any = await rust.createEngine({ nodeStorage: 'arena' });
		const root = engine.parse(SOURCE);
		const at = recordOf(root)!;
		const [old] = root.statements();
		const [oldAt, name] = [recordOf(old), old.name()];
		update(root, (draft, build) => void (draft.statements = [build.functionItem({ name: 'n' })]));
		expect(String(root)).toBe('fn n() {}\n');
		root[Symbol.dispose]();
		await nextTurn();
		const fresh = await parsedAt(engine, at);
		const [now] = fresh.statements();
		expect(recordOf(now)).toBe(oldAt);
		const reads = [() => old.name(), () => String(old), () => old.$trivia.leading(), () => old.$query(), () => old.$snapshot(), () => name.$text(), () => name.$trivia.leading(), () => engine.query(name), () => engine.build.sourceFile({ statements: [old] }), () => update(old, renamed('q'))];
		for (const [n, read] of reads.entries()) expect(read, String(n)).toThrow(EXPIRED);
		expect([old.$equals(now), now.$equals(old), name.$equals(now.name())]).toEqual([false, false, false]);
		expect(String(fresh)).toBe(SOURCE);
	}, 120_000);

	it("renders the updated tree and what it left unchanged once the replaced root's addresses are used again", async () => {
		using engine: any = await rust.createEngine({ nodeStorage: 'arena' });
		const root = engine.parse(SOURCE);
		const arena: ReadArena = root.$tree.arena;
		const read = arena.readOf(recordOf(root)!);
		update(root.statements()[0], renamed('n'));
		const kept = root.statements()[1];
		await nextTurn();
		for (let n = 0; n < 2000; n++) engine.parse(`fn q${n}() { w${n}; }\n`)[Symbol.dispose]();
		await nextTurn();
		expect(arena.readOf(recordOf(kept)!)).toBe(read);
		expect([String(root), String(kept.$render()), kept.name().$text()]).toEqual([SOURCE.replace('fn a', 'fn n'), 'fn b() { y; }', 'b']);
	});
});
/* eslint-enable @typescript-eslint/no-explicit-any */
