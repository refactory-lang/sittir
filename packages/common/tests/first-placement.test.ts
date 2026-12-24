import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import python from '../../python/src/index.ts';
import rust from '../../rust/src/index.ts';
import { Delimiter } from '../src/delimiter.ts';
import { updateDraft, withDraft } from '../src/with-draft.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Callback = (draft: any, build: any) => unknown;
const update = updateDraft as (node: any, callback: Callback) => void;
const edited = withDraft as (node: any, callback: Callback) => any;

const EXPIRED = 'this node was read before an edit changed its tree';
const CHANGED = /given a node that was then updated or placed elsewhere/;
const renamed = (name: string): Callback => (draft) => void (draft.name = name);
const flat = (node: unknown): string => String(node).replace(/\s+/g, ' ').trim();
const release = (node: Disposable): void => node[Symbol.dispose]();

// Object storage still keeps the placed node itself in every slot it is put in. The cases that show it are
// expected to fail.
describe.each(['object', 'arena'] as const)('a built node placed for the first time, in %s storage', (nodeStorage) => {
	let engine: any;
	let build: any;
	beforeAll(async () => {
		engine = await rust.createEngine({ nodeStorage });
		({ build } = engine);
	});
	afterAll(() => engine.dispose());

	const placed = nodeStorage === 'object' ? it.fails : it;
	const inArena = nodeStorage === 'arena' ? it : it.skip;
	const parameter = (name: string): any => build.parameter({ name, type: build.identifier('T') });
	const functionOf = (name: string, ...parameters: unknown[]): any => build.functionItem({ name, parameters, body: build.block() });
	const call = (name: string): any => build.callExpression({ function: build.identifier(name), arguments: build.arguments() });
	const file = (source = 'fn z() {}\n'): any => engine.parse(source);
	const isAt = (node: any, place: any): readonly boolean[] => [node.$equals(place), place.$equals(node)];

	placed('is that place from then on, and its second place holds a copy', () => {
		const p = parameter('x');
		const fn = functionOf('f', p, p);
		const [first, second] = fn.parameters();
		expect([isAt(p, first), isAt(p, second)]).toEqual([[true, true], [false, false]]);
		update(p, renamed('z'));
		expect(flat(fn)).toBe('fn f(z: T, x: T) {}');
		let called = false;
		expect(() => update(p, () => void (called = true))).toThrow(EXPIRED);
		expect(called).toBe(false);
		update(fn.parameters()[1], renamed('y'));
		expect(flat(fn)).toBe('fn f(z: T, y: T) {}');
	});

	placed('keeps what was read from it before', () => {
		const fn = functionOf('f', parameter('a'), parameter('b'));
		const [a, b] = fn.parameters();
		const root = build.sourceFile({ statements: [fn] });
		expect([flat(a), isAt(a, root.statements()[0].parameters()[0])]).toEqual(['a: T', [true, true]]);
		update(a, renamed('n'));
		expect(flat(root)).toBe('fn f(n: T, b: T) {}');
		expect(() => update(b, renamed('m'))).toThrow(EXPIRED);
	});

	placed('is found through every tree it went into', () => {
		const p = parameter('x');
		const fn = functionOf('f', p);
		const root = build.sourceFile({ statements: [build.modItemInline({ name: 'm', body: build.declarationList(fn) })] });
		update(p, renamed('z'));
		expect(flat(root)).toBe('mod m { fn f(z: T) {} }');
		expect(() => update(fn, renamed('g'))).toThrow(EXPIRED);
	});

	placed('was updated before, and still moves', () => {
		const p = parameter('x');
		const type = p.type();
		update(p, renamed('y'));
		const fn = functionOf('f', p);
		expect([flat(fn), isAt(p, fn.parameters()[0])]).toEqual(['fn f(y: T) {}', [true, true]]);
		update(p, renamed('z'));
		expect(flat(fn)).toBe('fn f(z: T) {}');
		expect(() => update(type, () => {})).toThrow(EXPIRED);
	});

	it('moves nowhere in a build that throws', () => {
		const p = parameter('x');
		const stop = {
			name: 'f',
			parameters: [p],
			get body(): never {
				throw new Error('stop');
			}
		};
		expect(() => build.functionItem(stop)).toThrow('stop');
		update(p, renamed('y'));
		expect(flat(p)).toBe('y: T');
		const fn = functionOf('f', p);
		expect(flat(fn)).toBe('fn f(y: T) {}');
	});

	it('moves once a build that threw is made again', () => {
		const p = parameter('x');
		const name = p.name();
		expect(() => build.functionItem({ name: 'f', parameters: [p], get body(): never { throw new Error('stop'); } })).toThrow('stop');
		const fn = functionOf('f', p);
		expect([isAt(p, fn.parameters()[0]), isAt(name, fn.parameters()[0].name())]).toEqual([[true, true], [true, true]]);
	});

	placed('is copied into every other tree', () => {
		const p = parameter('x');
		const [f, g] = [functionOf('f', p), functionOf('g', p)];
		expect(isAt(p, g.parameters()[0])).toEqual([false, false]);
		update(g.parameters()[0], renamed('y'));
		expect([flat(f), flat(g)]).toEqual(['fn f(x: T) {}', 'fn g(y: T) {}']);
	});

	it.each(['the first', 'the second'])('leaves the copy and the node each their own when %s tree is released', (which) => {
		const p = build.expressionStatement(call('k'));
		const trees = [build.block({ statements: [p] }), build.block({ statements: [p] })];
		const at = which === 'the first' ? 0 : 1;
		release(trees[at]!);
		expect(flat(trees[1 - at])).toBe('{ k(); }');
	});

	inArena('is released with the tree it went into, and releasing it first takes nothing from that tree', () => {
		const p = parameter('x');
		const fn = functionOf('f', p);
		release(p);
		expect(flat(fn)).toBe('fn f(x: T) {}');
		release(fn);
		expect(() => String(p)).toThrow(/was released/);
	});

	it('moves out of the edit that made it', () => {
		const made = file('fn g(a: T) {}\n').statements()[0].$with.name(build.identifier('k'));
		const root = build.sourceFile({ statements: [made] });
		expect(isAt(made, root.statements()[0])).toEqual([true, true]);
		update(made, renamed('n'));
		expect(flat(root)).toBe('fn n(a: T) {}');
	});

	placed('stays where it is when the tree it is in is edited into another', () => {
		const p = parameter('x');
		const fn = functionOf('f', p);
		const other = fn.$with.name(build.identifier('g'));
		const third = edited(fn, (draft) => void (draft.name = 'h'));
		update(other.parameters()[0], renamed('y'));
		update(third.parameters()[0], renamed('z'));
		expect([fn, other, third].map(flat)).toEqual(['fn f(x: T) {}', 'fn g(y: T) {}', 'fn h(z: T) {}']);
	});

	const movesInto = (holding: (node: unknown) => any): void => {
		const fn = functionOf('f', parameter('a'));
		const [a] = fn.parameters();
		const root = holding(fn);
		expect([isAt(fn, root.statements()[0]), isAt(a, root.statements()[0].parameters()[0])]).toEqual([[true, true], [true, true]]);
		update(fn, renamed('g'));
		expect(flat(root)).toBe('fn g(a: T) {}');
	};

	it('moves into a tree a builder makes', () => movesInto((node) => build.sourceFile({ statements: [node] })));

	placed.each([
		['a setter', (node: unknown) => file().$with.statements(node)],
		['$with', (node: unknown) => edited(file(), (draft) => void (draft.statements[0] = node))],
		[
			'$update',
			(node: unknown) => {
				const root = file();
				update(root, (draft) => void (draft.statements[0] = node));
				return root;
			}
		]
	] as const)('moves into a tree %s makes', (_, holding) => movesInto(holding));

	describe.each([
		['a slot before the list that holds it too', (p: unknown) => build.callExpression({ function: p, arguments: [p] }), (made: any) => [made.function(), made.arguments()[0].expression()]],
		['the same, given in another order', (p: unknown) => build.callExpression({ arguments: [p], function: p }), (made: any) => [made.function(), made.arguments()[0].expression()]],
		['two slots of one node', (p: unknown) => build.binaryExpression({ right: p, operator: '+', left: p }), (made: any) => [made.left(), made.right()]],
		[
			'a slot before two places in a list',
			(p: unknown) => build.callExpression({ function: p, arguments: [p, p] }),
			(made: any) => [made.function(), made.arguments()[0].expression(), made.arguments()[1].expression()]
		],
		[
			'a slot before a list a draft fills',
			(p: unknown) =>
				edited(build.callExpression({ function: build.identifier('a'), arguments: [build.identifier('b')] }), (draft) => {
					draft.arguments[0] = p;
					draft.function = p;
				}),
			(made: any) => [made.function(), made.arguments()[0].expression()]
		]
	] as const)('in %s', (_where, make, places) => {
		const texts = (made: any): string[] => places(made).map(flat);

		placed('takes the first of its places in the order of the slots', () => {
			const p = call('k');
			const [first, ...rest] = places(make(p));
			expect([isAt(p, first), ...rest.map((place: unknown) => isAt(p, place))]).toEqual([[true, true], ...rest.map(() => [false, false])]);
		});

		placed('keeps there what was read from it before', () => {
			const inner = call('k');
			const p = build.callExpression({ function: inner, arguments: build.arguments() });
			const made = make(p);
			const [first, ...rest] = places(made);
			expect([isAt(inner, first.function()), ...rest.map((place: any) => isAt(inner, place.function()))]).toEqual([[true, true], ...rest.map(() => [false, false])]);
			update(inner, (draft, builders) => void (draft.function = builders.identifier('z')));
			expect(texts(made)).toEqual(['z()()', ...rest.map(() => 'k()()')]);
			expect(() => update(p, () => {})).toThrow(EXPIRED);
		});
	});

	const statement = (source: string): any => file(`fn f() { ${source}; }\n`).statements()[0].body().statements()[0].content().expression();

	const list = (item: unknown): any => build.arrayExpression.list([item]);
	const argument = (made: any): any => made.arguments()[0].expression();

	placed.each<[places: string, source: string, give: (draft: any, p: any) => void, text: string, places: (made: any) => readonly any[]]>([
		['the first alone', '[1] /* c */ + [2]', (draft, p) => void ([draft.left, draft.right] = [p, p]), '[k()] /* c */ + [k()]', (made) => [made.left(), made.right()]],
		['each', '[1] /* c */ + [2] /* d */', (draft, p) => void ([draft.left, draft.right] = [p, p]), '[k()] /* c */ + [k()] /* d */', (made) => [made.left(), made.right()]],
		['the second alone', '[1] + [2] /* d */', (draft, p) => void ([draft.left, draft.right] = [p, p]), '[k()] + [k()] /* d */', (made) => [made.left(), made.right()]],
		[
			'the first, and a draft changes the second',
			'[1] /* c */ + [2]',
			(draft, p) => {
				[draft.left, draft.right] = [p, p];
				draft.right.elements[0].function = build.identifier('z');
			},
			'[k()] /* c */ + [z()]',
			(made) => [made.left(), made.right()]
		],
		[
			'the first, deeper in the tree than the second, which a draft changes',
			'([1] /* c */ + x) + [2]',
			(draft, p) => {
				draft.left.expression.left = p;
				draft.right = p;
				draft.right.elements[0].function = build.identifier('z');
			},
			'([k()] /* c */ + x) + [z()]',
			(made) => [made.left().expression().left(), made.right()]
		]
	])('takes over what stands beside the node it replaces at that place only: %s', (_places, source, give, text, places) => {
		const inner = call('k');
		const p = list(inner);
		const made = edited(statement(source), (draft) => give(draft, p));
		const [first, second] = places(made);
		expect([flat(made), isAt(p, first), isAt(p, second), isAt(inner, first.elements()[0])]).toEqual([text, [true, true], [false, false], [true, true]]);
	});

	placed('leaves what was read from it before out of date where its first place took over a comment', () => {
		const inner = call('k');
		const p = list(inner);
		const made = edited(statement('[1] /* c */ + f([2])'), (draft) => {
			draft.left = p;
			draft.right.arguments[0] = p;
		});
		const [first, second] = [made.left(), argument(made.right())];
		expect([flat(made), isAt(p, first), isAt(p, second)]).toEqual(['[k()] /* c */ + f([k()])', [true, true], [false, false]]);
		for (const use of [() => inner.arguments(), () => flat(inner), () => update(inner, () => {})]) expect(use).toThrow(EXPIRED);
	});

	const pushed = (call: any): void => void call.arguments.push(build.identifier('z'));

	describe.each<[changed: string, edit: (draft: any, p: any) => void, text: string, kept: boolean]>([
		[
			'the second place, written first',
			(draft, p) => {
				draft.right.arguments[0] = p;
				pushed(draft.right.arguments[0].expression);
				draft.left = p;
			},
			'k()() + b(k()(z))',
			true
		],
		[
			'the second place, written last',
			(draft, p) => {
				draft.left = p;
				draft.right.arguments[0] = p;
				pushed(draft.right.arguments[0].expression);
			},
			'k()() + b(k()(z))',
			true
		],
		[
			'the first place, written last',
			(draft, p) => {
				draft.right.arguments[0] = p;
				draft.left = p;
				pushed(draft.left);
			},
			'k()(z) + b(k()())',
			false
		],
		[
			'both places',
			(draft, p) => {
				draft.right.arguments[0] = p;
				pushed(draft.right.arguments[0].expression);
				draft.left = p;
				pushed(draft.left);
				pushed(draft.left);
			},
			'k()(z, z) + b(k()(z))',
			false
		],
		[
			'the second of three places',
			(draft, p) => {
				draft.right.arguments = [p, p];
				pushed(draft.right.arguments[0].expression);
				draft.left = p;
			},
			'k()() + b(k()(z), k()())',
			true
		]
	])('where a draft changes %s', (_changed, edit, text, kept) => {
		const placedTwice = (): readonly any[] => {
			const inner = call('k');
			const p = build.callExpression({ function: inner, arguments: build.arguments() });
			const made = edited(statement('a + b(c)'), (draft) => edit(draft, p));
			return [made, p, inner];
		};

		placed('takes the first place, and each change stays at the place it was made at', () => {
			const [made, p] = placedTwice();
			expect([flat(made), isAt(p, made.left()), isAt(p, argument(made.right()))]).toEqual([text, [true, true], [false, false]]);
		});

		placed(`${kept ? 'keeps' : 'leaves out of date'} what was read from it before`, () => {
			const [made, , inner] = placedTwice();
			if (!kept) {
				for (const use of [() => inner.arguments(), () => flat(inner), () => update(inner, () => {})]) expect(use).toThrow(EXPIRED);
				return;
			}
			expect([isAt(inner, made.left().function()), isAt(inner, argument(made.right()).function())]).toEqual([[true, true], [false, false]]);
			update(inner, (draft, builders) => void (draft.function = builders.identifier('y')));
			expect(flat(made)).toBe(text.replace('k()', 'y()'));
		});
	});

	const leading = (node: any): any => node.$trivia.leading().find((entry: unknown) => typeof entry === 'object');

	placed.each<[places: string, put: (draft: any, comment: any) => void, second: (made: any) => any, first?: (made: any) => any]>([
		[
			'the right operand and then the left',
			(draft, comment) => {
				draft.right.$trivia.with({ leading: [comment] });
				draft.left.$trivia.with({ leading: [comment] });
			},
			(made) => made.right()
		],
		[
			'an argument in the right operand and then the left operand',
			(draft, comment) => {
				draft.right.arguments[0].$trivia.with({ leading: [comment] });
				draft.left.$trivia.with({ leading: [comment] });
			},
			(made) => made.right().arguments()[0]
		],
		[
			'an argument and then the name before it',
			(draft, comment) => {
				draft.right.arguments[0].$trivia.with({ leading: [comment] });
				draft.right.function.$trivia.with({ leading: [comment] });
			},
			(made) => made.right().arguments()[0],
			(made) => made.right().function()
		]
	])('is a comment put on %s: it takes the first in the order of the slots and keeps what was read from it', (_places, put, second, first = (made: any) => made.left()) => {
		const comment = build.blockComment.docOuter(' c ');
		const inner = comment.content();
		const made = edited(statement('a() + b(c())'), (draft) => put(draft, comment));
		const [one, other] = [first(made), second(made)].map(leading);
		expect([isAt(comment, one), isAt(comment, other), isAt(inner, one.content()), isAt(inner, other.content())]).toEqual([[true, true], [false, false], [true, true], [false, false]]);
		update(inner, (draft, builders) => void (draft.doc = builders.blockCommentContent(' d ')));
		expect([flat(leading(first(made))), flat(leading(second(made)))]).toEqual(['/** d */', '/** c */']);
	});

	it('leaves nothing for the next update to settle once a $with that changed it is over', () => {
		const other = functionOf('g', parameter('b'));
		{
			using _scope = engine.scope();
			for (let n = 0; n < 50; n++) {
				edited(functionOf('f'), (draft) => {
					for (let at = 0; at < 20; at++) {
						draft.parameters.push(parameter('x'));
						draft.parameters[at].name = 'z';
					}
				});
			}
		}
		update(other, renamed('h'));
		expect(flat(other)).toBe('fn h(b: T) {}');
	});

	placed('takes the first place a draft leaves it, in the order of the slots', () => {
		const p = call('k');
		const both = edited(statement('a + b(c)'), (draft) => {
			draft.right.arguments[0] = p;
			draft.left = p;
		});
		expect([flat(both), isAt(p, both.left()), isAt(p, both.right().arguments()[0].expression())]).toEqual(['k() + b(k())', [true, true], [false, false]]);
		const q = call('q');
		const replaced = edited(statement('a + b(c)'), (draft) => {
			draft.left = q;
			draft.right.arguments[0] = q;
			draft.left = build.identifier('z');
		});
		expect([flat(replaced), isAt(q, replaced.right().arguments()[0].expression())]).toEqual(['z + b(q())', [true, true]]);
	});

	placed('goes to the place a draft gives it with the change the draft made there', () => {
		const p = parameter('x');
		const type = p.type();
		const fn = edited(functionOf('f', parameter('a')), (draft) => {
			draft.parameters.push(p);
			draft.parameters[1].name = 'z';
		});
		expect([flat(fn), flat(p), isAt(p, fn.parameters()[1])]).toEqual(['fn f(a: T, z: T) {}', 'z: T', [true, true]]);
		expect(() => update(type, () => {})).toThrow(EXPIRED);
		update(p, renamed('y'));
		expect(flat(fn)).toBe('fn f(a: T, y: T) {}');
	});

	const goesToFirst = (changed: number, texts: readonly string[]): void => {
		const p = parameter('x');
		const fn = edited(functionOf('f', parameter('a')), (draft) => {
			draft.parameters = [p, p];
			draft.parameters[changed].name = 'z';
		});
		const places = fn.parameters();
		expect([places.map(flat), flat(p), places.map((place: unknown) => isAt(p, place))]).toEqual([texts, texts[0], [[true, true], [false, false]]]);
	};

	placed('goes to the first of two places a draft gives it, the one the draft changed', () => goesToFirst(0, ['z: T', 'x: T']));

	it('goes to the first of two places a draft gives it, the one the draft left as it was', () => goesToFirst(1, ['x: T', 'z: T']));

	placed('is refused while it is being updated', () => {
		const p = parameter('x');
		expect(() => update(p, () => functionOf('f', p))).toThrow(/a callback is editing this tree/);
		expect(flat(p)).toBe('x: T');
		update(p, renamed('y'));
		expect(flat(functionOf('f', p))).toBe('fn f(y: T) {}');
	});

	const editors: readonly (readonly [editor: string, edit: (node: any, callback: Callback) => any])[] = [
		['$with', edited],
		['$update', (node, callback) => (update(node, callback), node)]
	];
	const blockComment = (): any => build.blockComment(build.blockCommentRegular(' c '));

	describe.each(editors)('given to %s before its callback ends', (_editor, edit) => {
		const uses: readonly (readonly [use: string, give: (draft: any, builders: any, p: any) => void])[] = [
			['a slot', (draft, _builders, p) => void (draft.statements[0].parameters = [p])],
			['a builder', (draft, builders, p) => void (draft.statements[0] = builders.functionItem({ name: 'g', parameters: [p], body: builders.block() }))],
			['a builder whose result it was read from', (draft, builders, p) => {
				draft.statements[0] = builders.functionItem({ name: 'g', parameters: [p], body: builders.block() });
				draft.statements[0].parameters[0].type = builders.identifier('U');
			}]
		];
		const changedDuring = (give: (typeof uses)[number][1], p: any, change: (p: any) => unknown): any => {
			const root = file('fn a() {}\n');
			let made: any;
			expect(() =>
				edit(root, (draft, builders) => {
					give(draft, builders, p);
					made = change(p);
				})
			).toThrow(CHANGED);
			expect(flat(root)).toBe('fn a() {}');
			return made;
		};

		describe.each(uses)('in %s', (_use, give) => {
			placed.each<[change: string, make: (p: any) => any, after: string]>([
				['a builder places it', (p) => functionOf('h', p), 'x: T'],
				['another draft places it', (p) => edited(functionOf('h', parameter('a')), (draft) => void (draft.parameters[0] = p)), 'x: T'],
				['another draft changes it and places it', (p) => edited(functionOf('h', parameter('a')), (draft) => {
					draft.parameters[0] = p;
					draft.parameters[0].name = 'z';
				}), 'z: T']
			])('is refused once %s, which stays done', (_change, make, after) => {
				const p = parameter('x');
				const made = changedDuring(give, p, make);
				expect([flat(p), isAt(p, made.parameters()[0])]).toEqual([after, [true, true]]);
			});

			it.each<[change: string, make: (p: any) => void]>([
				['it is updated', (p) => update(p, renamed('z'))],
				['it is updated twice', (p) => {
					update(p, renamed('y'));
					update(p, renamed('z'));
				}]
			])('is refused once %s, which stays done', (_change, make) => {
				const p = parameter('x');
				changedDuring(give, p, make);
				expect(flat(p)).toBe('z: T');
			});
		});

		placed('is refused once a node in it is updated', () => {
			const fn = functionOf('f', parameter('x'));
			changedDuring((draft, _builders, node) => void (draft.statements[0] = node), fn, () => update(fn.parameters()[0], renamed('z')));
			expect(flat(fn)).toBe('fn f(z: T) {}');
		});

		inArena.each<[change: string, make: (other: any) => any]>([
			['places it', (other) => functionOf('g', other)],
			['updates it', (other) => void update(other, renamed('z'))]
		])('is refused once another handle of it %s', (_change, make) => {
			const p = parameter('x');
			const { arena } = p.$tree;
			const other = arena.rootOf(arena.routeTo(p));
			changedDuring((draft, _builders, node) => void (draft.statements[0].parameters = [node]), p, () => make(other));
		});

		it('takes a node read from it, which its own move leaves alone', () => {
			const p = parameter('x');
			const [name, type] = [p.name(), p.type()];
			const made = edit(functionOf('f', parameter('a')), (draft) => {
				draft.name = name;
				draft.returnType = type;
				functionOf('g', p);
			});
			expect(flat(made)).toBe('fn x(a: T) -> T {}');
		});

		it('moves there after a build or an edit that threw put it nowhere', () => {
			const p = parameter('x');
			const made = edit(functionOf('f', parameter('a')), (draft) => {
				draft.parameters[0] = p;
				expect(() => functionOf('g', p, 'no node')).toThrow();
				expect(() => edited(functionOf('g', parameter('b')), (inner) => void (inner.parameters = [p, 'no node']))).toThrow();
				expect(() =>
					update(p, (inner) => {
						inner.name = 'z';
						throw new Error('stop');
					})
				).toThrow('stop');
			});
			expect([flat(made), isAt(p, made.parameters()[0])]).toEqual(['fn f(x: T) {}', [true, true]]);
		});

		placed('is refused once a look at what the callback returned places it', () => {
			const p = parameter('x');
			const fn = functionOf('f', parameter('a'));
			let inner: any;
			const returned = new Proxy({}, { get: (_target, member) => (member === 'then' ? void (inner = functionOf('g', p)) : undefined) });
			expect(() =>
				edit(fn, (draft) => {
					draft.parameters[0] = p;
					return returned;
				})
			).toThrow(CHANGED);
			expect([flat(fn), isAt(p, inner.parameters()[0])]).toEqual(['fn f(a: T) {}', [true, true]]);
		});

		placed('is refused as a comment once it is placed on another node', () => {
			const comment = blockComment();
			const [f, g] = [functionOf('f'), functionOf('g')];
			expect(() =>
				edit(f, (draft) => {
					draft.$trivia.with({ leading: [comment] });
					g.$trivia.leading(comment);
				})
			).toThrow(CHANGED);
			expect([f.$trivia.leading(), isAt(comment, g.$trivia.leading()[0])]).toEqual([[], [true, true]]);
		});

		inArena('is refused once it is released', () => {
			const p = parameter('x');
			const fn = functionOf('f', parameter('a'));
			expect(() =>
				edit(fn, (draft) => {
					draft.parameters[0] = p;
					release(p);
				})
			).toThrow(/was released/);
			expect(flat(fn)).toBe('fn f(a: T) {}');
		});

		placed('takes no other node either when it is refused', () => {
			const [p, q] = [parameter('p'), parameter('q')];
			const fn = functionOf('f', parameter('a'));
			expect(() =>
				edit(fn, (draft) => {
					draft.parameters = [p, q];
					functionOf('g', q);
				})
			).toThrow(CHANGED);
			const other = functionOf('h', p);
			expect([flat(fn), isAt(p, other.parameters()[0])]).toEqual(['fn f(a: T) {}', [true, true]]);
		});

		it('is left alone where the draft gave it up again', () => {
			const p = parameter('x');
			let inner: any;
			const made = edit(functionOf('f', parameter('a')), (draft) => {
				draft.parameters[0] = p;
				inner = functionOf('g', p);
				draft.parameters[0] = parameter('w');
			});
			expect([flat(made), isAt(p, inner.parameters()[0])]).toEqual(['fn f(w: T) {}', [true, true]]);
		});

		placed('is copied where the draft is given it again after the change', () => {
			const p = parameter('x');
			let inner: any;
			const made = edit(functionOf('f', parameter('a')), (draft) => {
				draft.parameters[0] = p;
				inner = functionOf('g', p);
				draft.parameters[0] = p;
			});
			expect([flat(made), isAt(p, inner.parameters()[0]), isAt(p, made.parameters()[0])]).toEqual(['fn f(x: T) {}', [true, true], [false, false]]);
		});

		it('moves there when nothing took it in the meantime', () => {
			const p = parameter('x');
			const made = edit(functionOf('f', parameter('a')), (draft) => {
				draft.parameters[0] = p;
				expect([flat(p), flat(p.name()), flat(p.$with.name(build.identifier('y'))), flat(edited(p, renamed('z')))]).toEqual(['x: T', 'x', 'y: T', 'z: T']);
				update(p, () => {});
				expect(() => build.functionItem({ name: 'g', parameters: [p], get body(): never { throw new Error('stop'); } })).toThrow('stop');
			});
			expect([flat(made), isAt(p, made.parameters()[0])]).toEqual(['fn f(x: T) {}', [true, true]]);
		});
	});

	inArena('is copied into a tree that ends before it does', () => {
		const p = parameter('x');
		const inner = ((): any => {
			using _scope = engine.scope();
			const fn = functionOf('f', p);
			expect(isAt(p, fn.parameters()[0])).toEqual([false, false]);
			return fn;
		})();
		expect(() => String(inner)).toThrow(/was released/);
		expect(flat(p)).toBe('x: T');
		const fn = functionOf('g', p);
		expect(isAt(p, fn.parameters()[0])).toEqual([true, true]);
	});

	inArena('moves into a tree that outlives it, and stays there', () => {
		const root = file();
		{
			using _scope = engine.scope();
			const fn = functionOf('f', parameter('x'));
			update(root, (draft) => void (draft.statements[0] = fn));
			expect(isAt(fn, root.statements()[0])).toEqual([true, true]);
		}
		expect(flat(root)).toBe('fn f(x: T) {}');
	});

	describe('in a list whose options are given with it', () => {
		let py: any;
		beforeAll(async () => void (py = await python.createEngine({ nodeStorage })));
		afterAll(() => py.dispose());

		const { Trailing } = Delimiter;
		const attribute = (): any => py.build.attribute({ object: py.build.identifier('m'), property: py.build.identifier('n') });
		const classOf = (bases: string): any => py.parse(`class C(${bases}):\n    pass\n`).statements()[0];

		placed.each([
			['a setter of the parsed node that holds the list', (node: unknown) => classOf('a, b').$with.bases({ delimiter: Trailing }, node)],
			['a setter of a parsed node with no list', (node: unknown) => py.parse('class C:\n    pass\n').statements()[0].$with.bases({ delimiter: Trailing }, node)],
			['a builder in a draft', (node: unknown) => edited(classOf('a, b'), (draft, builders) => void (draft.bases = builders.argumentList({ delimiter: Trailing }, node)))]
		] as const)('moves there, with what was read from it before: %s', (_, holding) => {
			const node = attribute();
			const object = node.object();
			const made = holding(node);
			expect([flat(made), isAt(node, made.bases()[0]), isAt(object, made.bases()[0].object())]).toEqual(['class C(m.n,): pass', [true, true], [true, true]]);
			update(node, (draft, builders) => void (draft.property = builders.identifier('z')));
			expect(flat(made)).toBe('class C(m.z,): pass');
		});

		it.each([
			['outside a draft', (list: unknown) => classOf('a').$with.bases(py.build.argumentList(py.build.argumentListElements({ delimiter: Trailing }, list)))],
			['in one', (list: unknown) => edited(classOf('a'), (draft, builders) => void (draft.bases = builders.argumentList(builders.argumentListElements({ delimiter: Trailing }, list))))]
		] as const)('is another list than the one its builder was given with them, %s', (_, holding) => {
			const list = py.build.argumentListElements(attribute());
			const made = holding(list);
			expect([flat(made), flat(list), isAt(list[0], made.bases()[0])]).toEqual(['class C(m.n,): pass', 'm.n', [false, false]]);
			update(list, (draft, builders) => void draft.push(builders.identifier('q')));
			expect([flat(made), flat(list)]).toEqual(['class C(m.n,): pass', 'm.n, q']);
		});

		describe.each(editors)('given to %s', (_editor, edit) => {
			const changedWith = (give: (draft: any, builders: any, list: any, change: () => void) => void): void => {
				const list = py.build.argumentListElements(attribute());
				const holder = classOf('a');
				const change = (): void => update(list, (inner, own) => void inner.push(own.identifier('q')));
				expect(() => edit(holder, (draft, builders) => give(draft, builders, list, change))).toThrow(CHANGED);
				expect([flat(holder), flat(list)]).toEqual(['class C(a): pass', 'm.n, q']);
			};

			it('is refused when the callback changes the list afterwards', () =>
				changedWith((draft, builders, list, change) => {
					draft.bases = builders.argumentList(builders.argumentListElements({ delimiter: Trailing }, list));
					change();
				}));

			it('is refused all the same when another option is set after the change', () =>
				changedWith((draft, builders, list, change) => {
					const trailing = builders.argumentListElements({ delimiter: Trailing }, list);
					change();
					draft.bases = builders.argumentList(builders.argumentListElements({ delimiter: Delimiter.None }, trailing));
				}));
		});
	});

	placed('is the comment on the first side it is placed on', () => {
		const comment = blockComment();
		const [f, g] = [functionOf('f'), functionOf('g')];
		f.$trivia.leading(comment);
		g.$trivia.leading(comment);
		const [[onF], [onG]] = [f.$trivia.leading(), g.$trivia.leading()];
		expect([isAt(comment, onF), isAt(comment, onG)]).toEqual([[true, true], [false, false]]);
	});

});

// Both storages still share a parsed node with each place it is put in. The cases that show it are expected to
// fail.
describe.each(['object', 'arena'] as const)('a parsed node and the places it is put in, in %s storage', (nodeStorage) => {
	let engine: any;
	let build: any;
	beforeAll(async () => {
		engine = await rust.createEngine({ nodeStorage });
		({ build } = engine);
	});
	afterAll(() => engine.dispose());

	const comment = (text: string): any => build.blockComment(build.blockCommentRegular(text));
	const comments = (node: any): string[] => node.$trivia.leading().filter((entry: unknown) => typeof entry === 'object').map(String);
	const read = (): any => engine.parse('fn k(a: T) {}\n').statements()[0];

	const placements: readonly (readonly [title: string, make: () => readonly any[]])[] = [
		[
			'twice in a tree a builder makes',
			() => {
				const node = read();
				return [node, ...build.sourceFile({ statements: [node, node] }).statements()];
			}
		],
		[
			'from inside its tree in one a builder makes',
			() => {
				const node = engine.parse('mod m { fn k(a: T) {} }\n').statements()[0].body()[0];
				return [node, ...build.sourceFile({ statements: [node] }).statements()];
			}
		],
		[
			'in what a setter makes of the node that holds it',
			() => {
				const holder = read();
				return [holder, holder.$with.name(build.identifier('g'))].map((made) => made.parameters()[0]);
			}
		],
		[
			'in what a draft makes of the node that holds it',
			() => {
				const holder = read();
				return [holder, edited(holder, renamed('g'))].map((made) => made.parameters()[0]);
			}
		]
	];

	it.fails.each(placements)('are nodes of their own: %s', (_, make) => {
		const nodes = make();
		expect(nodes.map((node) => nodes.map((other) => node.$equals(other)))).toEqual(nodes.map((_node, at) => nodes.map((_other, to) => at === to)));
	});

	it.fails.each(placements)('each hold the comments set on it, and none of another: %s', (_, make) => {
		const nodes = make();
		nodes.forEach((node, at) => node.$trivia.leading(comment(` ${at} `)));
		expect(nodes.map(comments)).toEqual(nodes.map((_node, at) => [`/* ${at} */`]));
	});
});
