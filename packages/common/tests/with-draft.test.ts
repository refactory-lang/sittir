import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Engine } from '@sittir/types';
import csharp, { type CsharpAPI } from '../../csharp/src/index.ts';
import java, { type JavaAPI } from '../../java/src/index.ts';
import python, { type PythonAPI } from '../../python/src/index.ts';
import rust, { type RustAPI } from '../../rust/src/index.ts';
import typescript, { type TypescriptAPI } from '../../typescript/src/index.ts';
import { ObjectNode, RecordNode } from '../src/stored-node.ts';
import { openDraft } from '../src/create-engine.ts';
import { DraftEdit, updateDraft, withDraft } from '../src/with-draft.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Callback = (draft: any, build: any) => unknown;

const ENDED = 'this draft belongs to a callback that has ended';
const places = new WeakMap<object, () => any>();

function placed(place: () => any): any {
	const node = place();
	places.set(node, place);
	return node;
}

const editors = {
	$with: (node: any, callback: Callback): any => withDraft(node, callback),
	$update: (node: any, callback: Callback): any => {
		expect(updateDraft(node, callback)).toBeUndefined();
		const place = places.get(node);
		return place === undefined ? node : placed(place);
	}
};
const cases = (['object', 'arena'] as const).flatMap((nodeStorage) => (['$with', '$update'] as const).map((editor) => ({ nodeStorage, editor })));

describe.each(cases)('a draft of $editor in $nodeStorage storage', ({ nodeStorage, editor }) => {
	const edit = editors[editor];
	let engine: Engine<RustAPI>;
	let other: Engine<RustAPI>;
	let py: Engine<PythonAPI>;
	let ts: Engine<TypescriptAPI>;
	let jv: Engine<JavaAPI>;
	let cs: Engine<CsharpAPI>;
	beforeAll(async () => {
		[engine, other, py, ts, jv, cs] = await Promise.all([
			rust.createEngine({ nodeStorage }),
			rust.createEngine({ nodeStorage }),
			python.createEngine({ nodeStorage }),
			typescript.createEngine({ nodeStorage }),
			java.createEngine({ nodeStorage }),
			csharp.createEngine({ nodeStorage })
		]);
	});
	afterAll(() => [engine, other, py, ts, jv, cs].forEach((made) => made.dispose()));

	const text = (node: unknown): string => String(engine.render(node as never));
	const readIn = (reading: { parse(source: string): unknown }, source: string, pick: (statement: any) => any = (statement) => statement): any => {
		const root = reading.parse(source) as any;
		return placed(() => pick(root.statements()[0]));
	};
	const read = (source: string, pick?: (statement: any) => any): any => readIn(engine, source, pick);
	const x = (build: any): unknown => build.parameter({ name: 'x', type: 'X' });

	describe.each(['read from source', 'built'] as const)('of a function %s', (origin) => {
		const source = 'fn foo(a: A, b: B, c: C) {}';
		const fn = (): any => {
			if (origin === 'read from source') return read(source);
			const { build } = engine as any;
			return build.functionItem({ name: 'foo', parameters: ['a', 'b', 'c'].map((name) => build.parameter({ name, type: name.toUpperCase() })) });
		};
		const names = (list: any): string[] => Array.from(list, (item: any) => item.name.text);

		const operations: readonly (readonly [title: string, operation: (xs: any, build: any) => unknown, returned: unknown, parameters: string])[] = [
			['append', (xs, build) => xs.push(x(build)), 4, 'a: A, b: B, c: C, x: X'],
			['insert', (xs, build) => xs.splice(1, 0, x(build)).length, 0, 'a: A, x: X, b: B, c: C'],
			['remove', (xs) => names(xs.splice(-2, 1)), ['b'], 'a: A, c: C'],
			['replace', (xs, build) => names(xs.splice(1, 1, x(build))), ['b'], 'a: A, x: X, c: C'],
			['move', (xs) => xs.push(...xs.splice(0, 1)), 3, 'b: B, c: C, a: A'],
			['move to the front', (xs) => xs.unshift(...xs.splice(2, 1)), 3, 'c: C, a: A, b: B'],
			['reorder', (xs) => xs.reverse() === xs, true, 'c: C, b: B, a: A'],
			['sort', (xs) => xs.sort((p: any, q: any) => (p.name.text < q.name.text ? 1 : -1)) === xs, true, 'c: C, b: B, a: A'],
			['take from the ends', (xs) => [xs.shift().name.text, xs.pop().name.text], ['a', 'c'], 'b: B'],
			['swap by destructuring', (xs) => void ([xs[0], xs[2]] = [xs[2], xs[0]]), undefined, 'c: C, b: B, a: A'],
			['truncate', (xs) => void (xs.length = 1), undefined, 'a: A'],
			['fill a hole before the end', (xs, build) => void ((xs.length = 4), (xs[3] = x(build))), undefined, 'a: A, b: B, c: C, x: X']
		];

		it.each(operations)('%s', (_, operation, returned, parameters) => {
			const node = fn();
			let result: unknown;
			const edited = edit(node, (draft, build) => void (result = operation(draft.parameters, build)));
			expect(result).toEqual(returned);
			expect(text(edited)).toBe(`fn foo(${parameters}) {}`);
			if (editor === '$with') expect(text(node)).toBe(source);
			expect(edited.$engine()).toBe(engine);
		});

		it('keeps a list as it is when only a selection of it is made, and changes it when the selection is assigned', () => {
			const node = fn();
			expect(edit(node, (draft) => draft.parameters.filter((_: unknown, at: number) => at !== 1))).toBe(node);
			expect(text(edit(node, (draft) => void (draft.parameters = draft.parameters.filter((item: any) => item.name.text !== 'b'))))).toBe('fn foo(a: A, c: C) {}');
		});

		it('returns the node itself when nothing is written', () => {
			const node = fn();
			for (const callback of [() => undefined, (draft: any) => draft.parameters[1].type.text, (draft: any) => draft.parameters.splice(1, 0), (draft: any) => draft.parameters.push(), (draft: any) => [...draft.parameters]] satisfies Callback[]) {
				expect(edit(node, callback)).toBe(node);
			}
		});

		it('ignores what the callback returns', () => {
			expect(text(edit(fn(), (draft) => (draft.name = 'bar')))).toBe('fn bar(a: A, b: B, c: C) {}');
			expect(text(edit(fn(), (draft) => draft.parameters.splice(0, 2)))).toBe('fn foo(c: C) {}');
			expect(text(edit(fn(), (draft) => ((draft.name = 'bar'), engine.build.identifier('z'))))).toBe('fn bar(a: A, b: B, c: C) {}');
		});

		it('edits an item through every place that holds it, and a saved item wherever it is put back', () => {
			const moved = edit(fn(), (draft) => {
				const [first] = draft.parameters.splice(0, 1);
				first.name = 'gone';
				draft.parameters.push(first);
				expect(draft.parameters[2]).toBe(first);
				first.type = 'x'.length === 1 ? draft.parameters[0].type : undefined;
			});
			expect(text(moved)).toBe('fn foo(b: B, c: C, gone: B) {}');
			const twice = edit(fn(), (draft) => {
				draft.parameters.push(draft.parameters[0]);
				draft.parameters[0].name = 'both';
			});
			expect(text(twice)).toBe('fn foo(both: A, b: B, c: C, both: A) {}');
		});

		it('gives an edit of an item that is not put back no effect', () => {
			const edited = edit(fn(), (draft) => {
				const [removed] = draft.parameters.splice(1, 1);
				removed.name = 'unseen';
			});
			expect(text(edited)).toBe('fn foo(a: A, c: C) {}');
		});

		it('makes two items of a draft node or an ordinary node placed twice', () => {
			const ordinary = engine.build.parameter({ name: 'o', type: engine.build.identifier('O') } as never);
			const edited = edit(fn(), (draft, build) => {
				const made = x(build);
				draft.parameters = [made, made, ordinary, ordinary];
				draft.parameters[0].name = 'first';
				draft.parameters[2].name = 'third';
			});
			expect(text(edited)).toBe('fn foo(first: X, x: X, third: O, o: O) {}');
			expect(text(ordinary)).toBe('o: O');
		});

		it('sets, clears and refuses to clear a slot', () => {
			const typed = edit(fn(), (draft, build) => void (draft.returnType = build.identifier('R')));
			expect(text(typed)).toBe('fn foo(a: A, b: B, c: C) -> R {}');
			expect(() => edit(typed, (draft) => void (draft.name = undefined))).toThrow('function_item.name is required, so it cannot be cleared');
			expect(text(edit(typed, (draft) => void (draft.returnType = undefined)))).toBe(source);
		});

		it('takes a text for a name alone, checked at once', () => {
			const seen: string[] = [];
			const node = edit(fn(), (draft) => ((draft.name = 'bar'), seen.push(draft.name.text)));
			expect(text(node)).toBe('fn bar(a: A, b: B, c: C) {}');
			expect(seen).toEqual(['bar']);
			expect(() => edit(node, (draft) => void (draft.name = 'not a name'))).toThrow(/identifier/);
			expect(() => edit(node, (draft) => void (draft.returnType = 'R'))).toThrow("function_item.returnType takes no text; pass what the callback's build returns");
		});

		it('lets an ordinary read of the node see it unchanged during the callback', () => {
			const node = fn();
			const seen: string[] = [];
			edit(node, (draft) => {
				draft.name = 'bar';
				draft.parameters.pop();
				seen.push(text(node), String(node.parameters().length));
			});
			expect(seen).toEqual([source, '3']);
		});

		it('takes a callback inside a callback, on this node, another and another engine', () => {
			const node = fn();
			const [here, there] = [read('fn inner() {}'), readIn(other, 'fn away() {}')];
			const made: string[] = [];
			const outer = edit(node, (draft, build) => {
				draft.name = 'outer';
				const again = editors.$with(node, (inner) => void (inner.name = 'again'));
				const near = edit(here, (inner, innerBuild) => {
					inner.name = 'near';
					expect(() => inner.parameters.push(x(build))).toThrow('a draft node is used outside the callback that built it');
					inner.parameters.push(x(innerBuild));
				});
				const far = edit(there, (inner: any) => void (inner.name = 'far'));
				made.push(text(again), text(near), String(other.render(far as never)));
				draft.parameters.push(x(build));
			});
			expect(made).toEqual(['fn again(a: A, b: B, c: C) {}', 'fn near(x: X) {}', 'fn far() {}']);
			expect(text(outer)).toBe('fn outer(a: A, b: B, c: C, x: X) {}');
		});

		it('refuses an item of another draft, another engine or no kind of its list', () => {
			const node = fn();
			const foreign = (other.build as any).parameter({ name: 'z', type: other.build.identifier('Z') });
			edit(node, (outer) => {
				edit(fn(), (inner) => {
					expect(() => inner.parameters.push(outer.parameters[0])).toThrow('parameters_elements.items takes no part of another draft');
				});
			});
			expect(() => edit(node, (draft) => draft.parameters.push(py.build.identifier('p')))).toThrow(/cannot build a rust parameters_elements/);
			const refuses = (attempt: () => unknown): boolean => {
				try {
					attempt();
					return false;
				} catch {
					return true;
				}
			};
			expect(refuses(() => edit(fn(), (draft) => draft.parameters.push(foreign)))).toBe(refuses(() => node.$with.parameters(foreign)));
			for (const value of [undefined, null, 'x: X', {}, [[]]]) expect(() => edit(node, (draft) => draft.parameters.push(value)), String(value)).toThrow(TypeError);
		});

		it('refuses a draft that holds itself, and one with a hole', () => {
			const node = fn();
			expect(() => edit(node, (draft) => void delete draft.parameters[1])).toThrow('has no item at 1');
			expect(() => edit(node, (draft) => void (draft.parameters.length = 5))).toThrow('has no item at 3');
		});

		it('discards everything when the callback throws, and leaves the node as it was', () => {
			const node = fn();
			const failure = new Error('stop');
			let kept: any;
			expect(() =>
				edit(node, (draft, build) => {
					draft.name = 'bar';
					draft.parameters.push(x(build));
					kept = { draft, build, item: draft.parameters[0], list: draft.parameters, made: build.identifier('m'), identifier: build.identifier };
					throw failure;
				})
			).toThrow(failure);
			expect(text(node)).toBe(source);
			expect(node.parameters().length).toBe(3);
			for (const use of [() => kept.draft.name, () => void (kept.draft.name = 'z'), () => kept.item.name]) expect(use).toThrow(ENDED);
			expect(() => kept.list[0]).toThrow(TypeError);
			expect(() => kept.build.identifier('z')).toThrow('this builder belongs to a callback that has ended');
			expect(() => kept.identifier('z')).toThrow('this builder belongs to a callback that has ended');
			expect(() => edit(node, (draft) => void (draft.name = kept.made))).toThrow('a draft node is used outside the callback that built it');
		});

		it('ends every view and builder when the callback returns', () => {
			let kept: any;
			edit(fn(), (draft) => {
				const [removed] = draft.parameters.splice(1, 1);
				kept = { draft, removed, list: draft.parameters };
			});
			expect(() => kept.draft.name).toThrow(ENDED);
			expect(() => kept.removed.name).toThrow(ENDED);
			expect(() => kept.list.length).toThrow(TypeError);
		});

		it("ends a list's methods with the callback, on the list or taken from it", () => {
			let list: any;
			const methods = new Map<string, (...args: unknown[]) => unknown>();
			edit(fn(), (draft) => {
				list = draft.parameters;
				for (const name of ['push', 'pop', 'shift', 'unshift', 'splice', 'reverse', 'sort', 'map', 'at']) methods.set(name, list[name]);
			});
			for (const [name, method] of methods) {
				expect(() => method(), name).toThrow(TypeError);
				expect(() => method.call(list), name).toThrow(TypeError);
			}
		});

		it('refuses a callback that is not synchronous', () => {
			const node = fn();
			const waits = 'a draft callback is a synchronous function';
			expect(() => edit(node, async () => undefined)).toThrow(waits);
			expect(() => edit(node, function* () {})).toThrow(waits);
			expect(() => edit(node, async function* () {})).toThrow(waits);
			expect(() => edit(node, (draft) => ((draft.name = 'bar'), Promise.resolve()))).toThrow('a draft callback is synchronous; it returned a promise');
			expect(text(node)).toBe(source);
		});

		it('passes both arguments whatever the callback declares', () => {
			expect(text(edit(fn(), (draft, { identifier } = {} as any) => void (draft.name = identifier('bar'))))).toBe('fn bar(a: A, b: B, c: C) {}');
			expect(text(edit(fn(), (...given: any[]) => void (given[0].name = given[1].identifier('baz'))))).toBe('fn baz(a: A, b: B, c: C) {}');
		});
	});

	it('empties a list that may be empty with its wrapper, and refuses one that may not', () => {
		expect(text(edit(read('fn foo<T>(a: A) {}'), (draft) => void ((draft.parameters.length = 0), draft.typeParameters.pop())))).toBe('fn foo() {}');
		const bounded = read('impl<T> X where T: A + B {}', (impl) => impl.whereClause()[0]);
		expect(() => edit(bounded, (draft) => void (draft.bounds.length = 0))).toThrow('where_predicate.bounds requires at least one item');
		expect(text(edit(bounded, (draft) => void (draft.bounds.length = 1)))).toBe('T: A');
	});

	it('swaps two slots by destructuring, in either order', () => {
		const sum = (): any => read('fn f() { left + right }', (fn) => fn.body().trailingExpression());
		const swapped: readonly Callback[] = [(draft) => void ([draft.left, draft.right] = [draft.right, draft.left]), (draft) => void ([draft.right, draft.left] = [draft.left, draft.right])];
		for (const callback of swapped) expect(text(edit(sum(), callback))).toBe('right + left');
	});

	it('keeps a displaced view until the callback ends, its edits counting only where it is placed again', () => {
		const call = (): any => read('fn f() { a.b + c }', (fn) => fn.body().trailingExpression());
		let kept: any;
		const unplaced = edit(call(), (draft, build) => {
			kept = draft.left;
			draft.left = build.identifier('z');
			kept.object = build.identifier('unseen');
		});
		expect(text(unplaced)).toBe('z + c');
		expect(() => kept.object).toThrow(ENDED);
		const placed = edit(call(), (draft, build) => {
			const left = draft.left;
			draft.left = build.identifier('z');
			left.object = build.identifier('q');
			draft.right = left;
		});
		expect(text(placed)).toBe('z + q.b');
	});

	it('refuses an item that is its own descendant', () => {
		const nested = read('fn f() { ((a)) }', (fn) => fn.body().trailingExpression());
		expect(() => edit(nested, (draft) => void (draft.expression.expression = draft.expression))).toThrow('a draft holds itself');
	});

	describe('of a function of 6,400 parameters', () => {
		const COUNT = 6400;
		const original = Array.from({ length: COUNT }, (_, at) => `a${at}`);
		const source = `fn foo(${original.map((name) => `${name}: T`).join(', ')}) {}`;
		const names = (node: any): string[] => node.parameters().map((item: any) => item.name().$text());

		const staged = (operation: Callback): { readonly items: readonly number[]; readonly views: number; readonly edited: any } => {
			const node = read(source);
			const Stored = nodeStorage === 'arena' ? RecordNode : ObjectNode;
			const items = vi.spyOn(Stored.prototype, 'item');
			const views = vi.spyOn(Stored.prototype, 'node', 'get');
			let seen: { items: number[]; views: number } = { items: [], views: 0 };
			try {
				const edited = edit(node, (draft, build) => {
					const list = draft.parameters;
					for (const spy of [items, views]) spy.mockClear();
					operation(list, build);
					seen = { items: items.mock.calls.map(([, at]) => at), views: views.mock.calls.length };
				});
				return { ...seen, edited };
			} finally {
				vi.restoreAllMocks();
			}
		};

		it('reads one item for one indexed read, and makes no view', () => {
			expect(staged((xs) => void xs[3200].name)).toMatchObject({ items: [3200], views: 0 });
			expect(staged((xs) => void xs.at(-1))).toMatchObject({ items: [COUNT - 1], views: 0 });
		});

		it('reads nothing to replace eight items', () => {
			const { items, views, edited } = staged((xs, build) => {
				for (let at = 0; at < 8; at++) xs[at * 800] = x(build);
			});
			expect([items, views]).toEqual([[], 0]);
			expect(names(edited)).toEqual(original.map((name, at) => (at % 800 === 0 ? 'x' : name)));
		});

		it('reads nothing to insert at the front, and the one item it returns to remove one', () => {
			const inserted = staged((xs, build) => xs.unshift(x(build)));
			expect([inserted.items, inserted.views]).toEqual([[], 0]);
			expect(names(inserted.edited)).toEqual(['x', ...original]);
			const removed = staged((xs) => xs.splice(1, 1));
			expect([removed.items, removed.views]).toEqual([[1], 0]);
			expect(names(removed.edited)).toEqual(original.filter((name) => name !== 'a1'));
		});
	});

	it('renames without reading the name it replaces, and reads the new one when asked', () => {
		const node = read('fn foo() {}');
		const Stored = nodeStorage === 'arena' ? RecordNode : ObjectNode;
		const slots = vi.spyOn(Stored.prototype, 'slot');
		try {
			let read = -1;
			const edited = edit(node, (draft) => {
				slots.mockClear();
				draft.name = 'bar';
				read = slots.mock.calls.length;
				expect(draft.name.text).toBe('bar');
			});
			expect(read).toBe(0);
			expect(text(edited)).toBe('fn bar() {}');
		} finally {
			vi.restoreAllMocks();
		}
	});

	it('refuses a reserved word as a name, and takes the word a builder made', () => {
		const node = (): any => readIn(ts, 'function foo() {}');
		expect(() => edit(node(), (draft) => void (draft.name = 'class'))).toThrow(/class/);
		expect(String(ts.render(edit(node(), (draft, build) => void (draft.name = build.identifier('class')))))).toBe('function class() {}\n');
		expect(String(ts.render(edit(node(), (draft) => void (draft.name = ts.build.identifier('class')))))).toBe('function class() {}\n');
	});

	it('edits one borrowed item alone, and reads no other of its list', () => {
		const root = engine.parse('fn foo(a: A, b: B, c: C) {}') as any;
		const node = root.statements()[0];
		const item = placed(() => root.statements()[0].parameters()[1]);
		const items = vi.spyOn(nodeStorage === 'arena' ? RecordNode.prototype : ObjectNode.prototype, 'item');
		let seen: readonly unknown[] | undefined;
		try {
			const edited = edit(item, (draft) => {
				draft.name = 'z';
				seen = items.mock.calls.map(([, at]) => at);
			});
			expect(text(edited)).toBe('z: B');
			expect(seen).toEqual(editor === '$with' ? [] : [0, 1]);
		} finally {
			vi.restoreAllMocks();
		}
		if (editor === '$with') expect(text(node)).toBe('fn foo(a: A, b: B, c: C) {}');
		else expect(text(root.statements()[0])).toBe('fn foo(a: A, z: B, c: C) {}');
	});

	it('keeps the separator and the trailing choice of a list whose items change', () => {
		const members = readIn(ts, 'type A = { a: string; b: number; }', (alias) => alias.value());
		expect(String(ts.render(edit(members, (draft) => draft.members.reverse())))).toBe(String(ts.render((ts.parse('type A = { b: number; a: string; }') as any).statements()[0].value().$with.members(...(ts.parse('type A = { b: number; a: string; }') as any).statements()[0].value().members()))));
		const variants = read('enum E { A, B, }');
		const reversed = text(edit(variants, (draft) => draft.body.reverse()));
		expect(reversed.replace(/\s+/g, ' ')).toBe('enum E { B, A, }');
	});

	it('takes the only item of a list that requires one out and back in', () => {
		const bounded = read('impl<T> X where T: A {}', (impl) => impl.whereClause()[0]);
		expect(text(edit(bounded, (draft) => void draft.bounds.push(draft.bounds.pop())))).toBe('T: A');
	});

	it('sees a slot cleared through one place of an item in every other', () => {
		const node = read('fn foo() -> R {}');
		const cleared = edit(node, (draft) => {
			const alias = draft;
			alias.returnType = undefined;
			expect(draft.returnType).toBeUndefined();
		});
		expect(text(cleared)).toBe('fn foo() {}');
	});

	it('refuses a node released before the callback, or in it', () => {
		const released = 'was released';
		const gone = (): any => (engine.build as any).functionItem({ name: 'f' });
		const [before, during] = [gone(), gone()];
		before[Symbol.dispose]();
		const release: Callback = () => void during[Symbol.dispose]();
		if (nodeStorage === 'object') {
			expect(edit(before, () => undefined)).toBe(before);
			expect(edit(during, release)).toBe(during);
			return;
		}
		expect(() => edit(before, () => undefined)).toThrow(released);
		expect(() => edit(during, release)).toThrow(released);
	});

	it('needs a node it was given live until the callback ends, unless something else took its place', () => {
		const donor = (): any => (engine.build as any).parameter({ name: 'x', type: engine.build.identifier('X') });
		const [replaced, used] = [donor(), donor()];
		const node = read('fn foo(a: A) {}');
		const kept = edit(read('fn foo(a: A) {}'), (draft, build) => {
			draft.parameters[0] = replaced;
			draft.parameters[0] = x(build);
			replaced[Symbol.dispose]();
		});
		expect(text(kept)).toBe('fn foo(x: X) {}');
		const releasing: Callback = (draft) => {
			draft.parameters[0] = used;
			used[Symbol.dispose]();
		};
		if (nodeStorage === 'arena') expect(() => edit(node, releasing)).toThrow('was released');
		else expect(text(edit(read('fn foo(a: A) {}'), releasing))).toBe('fn foo(x: X) {}');
		expect(text(node)).toBe('fn foo(a: A) {}');
	});

	it('reads a text as the accessor spells it, and stores the text it is given', () => {
		const start = readIn(py, 'Rb"a"\n', (line) => line.statements()[0].content().stringStart());
		const before = start.prefix();
		let seen: unknown;
		const edited = edit(start, (draft) => ((seen = draft.prefix), (draft.prefix = 'F')));
		expect([before, seen, edited.prefix(), String(py.render(edited))]).toEqual(['rb', 'rb', 'f', 'F"']);
	});

	describe('stages comments', () => {
		const source = 'fn foo(/* a */ a: A /* z */, b: B) {}';
		const comments = (entries: readonly any[]): string[] => entries.map((entry) => entry.$text?.() ?? text(entry));

		it('of an item: the sides it names change, an empty one is cleared, and the node keeps its own', () => {
			const node = read(source);
			let seen: unknown;
			const edited = edit(node, (draft) => {
				const side = draft.parameters[0].$trivia;
				const returned = side.with({ leading: ['/* new */'] });
				seen = [returned, comments(side.trailing()), side.leading()];
			});
			expect(seen).toEqual([undefined, ['/* z */'], ['/* new */']]);
			expect(text(edited)).toBe('fn foo(/* new */ a: A /* z */, b: B) {}');
			expect(text(edit(read(source), (draft) => draft.parameters[0].$trivia.with({ leading: [], trailing: [] })))).toBe('fn foo(a: A, b: B) {}');
			if (editor === '$with') expect(text(node)).toBe(source);
		});

		it('of a word, of a node made in the callback and of the receiver itself', () => {
			expect(text(edit(read(source), (draft) => draft.parameters[1].name.$trivia.with({ leading: ['/* n */'] })))).toBe('fn foo(/* a */ a: A /* z */, /* n */ b: B) {}');
			const made = edit(read(source), (draft, build) => {
				draft.parameters.push(x(build));
				draft.parameters[2].$trivia.with({ leading: [build.blockComment('made')] });
				draft.parameters[2].name.$trivia.with({ trailing: ['/* word */'] });
			});
			expect(text(made)).toMatch(/, \/\*\s*made\s*\*\/ x \/\* word \*\/: X\) {}$/);
			const node = read(source);
			const before = node.$trivia.leading().length;
			const topped = edit(node, (draft) => draft.$trivia.with({ leading: ['// top'] }));
			expect([before, comments(topped.$trivia.leading())]).toEqual([0, ['// top\n']]);
			if (editor === '$with') expect(node.$trivia.leading()).toEqual([]);
		});

		it('of an item wherever it is placed again', () => {
			const edited = edit(read(source), (draft) => {
				const [first] = draft.parameters.splice(0, 1);
				first.$trivia.with({ leading: ['/* moved */'] });
				draft.parameters.push(first);
			});
			expect(text(edited)).toBe('fn foo(b: B, /* moved */ a: A /* z */) {}');
		});

		it('refuses a side no node has, entries that are no array, and an inner side of a node that is not empty', () => {
			const node = read(source);
			expect(() => edit(node, (draft) => draft.$trivia.with({ above: [] }))).toThrow('function_item has no side above');
			expect(() => edit(node, (draft) => draft.$trivia.with({ leading: '// one' }))).toThrow('function_item: a side takes an array of its entries');
			expect(() => edit(node, (draft) => draft.parameters[0].$trivia.with({ inner: ['// in'] }))).toThrow(/inner site/);
			expect(text(edit(read('fn foo() {}'), (draft) => draft.body.$trivia.with({ inner: ['// in'] })))).toMatch(/\{\s*\/\/ in\s*\}/);
		});
	});

	describe('of words a slot stores as kind ids', () => {
		const { kinds } = typescript;
		const array = (items: string): any => readIn(ts, `x = [${items}];\n`, (statement) => statement.expression().right());
		const shown = (node: unknown): string => String(ts.render(node as never)).replace(/\s+/g, '');
		const beside = (word: any): string[][] => [word.$trivia.leading(), word.$trivia.trailing()].map((entries) => entries.filter((entry: unknown) => typeof entry === 'object').map(String));

		it('shows each as an object with its kind and its comments, whether or not it has any, where an accessor gives its kind id', () => {
			const node = array('/* a */ true, null, this /* c */');
			expect(node.elements()).toEqual([kinds.True, kinds.Null, kinds.This]);
			const read = edit(node, (draft) => {
				const words = [...draft.elements];
				expect(words.map((word) => word.$type)).toEqual([kinds.True, kinds.Null, kinds.This]);
				expect(words.map(beside)).toEqual([[['/* a */'], []], [[], []], [[], ['/* c */']]]);
				expect(draft.elements[1]).toBe(words[1]);
			});
			expect(read).toBe(node);
		});

		const changes: readonly (readonly [title: string, before: string, change: Callback, after: string])[] = [
			[
				'changes the comment of one and replaces another by its kind id',
				'/* old */ true, null',
				(draft) => {
					draft.elements[0].$trivia.with({ leading: ['/* new */'] });
					draft.elements[1] = kinds.False;
					expect([draft.elements[1].$type, beside(draft.elements[1])]).toEqual([kinds.False, [[], []]]);
				},
				'/* new */ true, false'
			],
			['gives one its first comment', 'true, null', (draft) => draft.elements[1].$trivia.with({ leading: ['/* n */'] }), 'true, /* n */ null'],
			['takes a comment away', '/* a */ true, null', (draft) => draft.elements[0].$trivia.with({ leading: [] }), 'true, null'],
			['keeps the side a change leaves out', '/* a */ true /* b */, null', (draft) => draft.elements[0].$trivia.with({ leading: ['/* n */'] }), '/* n */ true /* b */, null'],
			['moves one of two equal words with its comment', '/* a */ true, /* b */ true', (draft) => draft.elements.reverse(), '/* b */ true, /* a */ true'],
			['leaves a comment with its word when an equal one is put before it', '/* a */ true, null', (draft) => draft.elements.unshift(kinds.True), 'true, /* a */ true, null'],
			[
				'changes the comment of the second of two equal words',
				'/* a */ true, null',
				(draft) => {
					draft.elements.unshift(kinds.True);
					draft.elements[1].$trivia.with({ leading: ['/* n */'] });
				},
				'true, /* n */ true, null'
			],
			['drops the comment of the one it removes', '/* a */ true, /* b */ true', (draft) => draft.elements.shift(), '/* b */ true'],
			['keeps the comment of one replaced by an equal one', '/* a */ true, null', (draft) => void (draft.elements[0] = kinds.True), '/* a */ true, null'],
			['drops the comment of one replaced by another word', '/* a */ true, null', (draft) => void (draft.elements[0] = kinds.False), 'false, null'],
			['places one twice, each with its comment', '/* a */ true', (draft) => draft.elements.push(draft.elements[0]), '/* a */ true, /* a */ true'],
			['moves one into another list with its comment', '/* a */ true, [null]', (draft) => draft.elements[0].elements === undefined && draft.elements[1].elements.push(...draft.elements.splice(0, 1)), '[null, /* a */ true]'],
			['moves one among nodes', 'a, /* t */ true, b', (draft) => draft.elements.reverse(), 'b, /* t */ true, a'],
			['gives one to a builder', 'true, b', (draft, build) => draft.elements.push(build.array(draft.elements[0])), 'true, b, [true]']
		];

		it.each(changes)('%s', (_, before, change, after) => {
			const node = array(before);
			const edited = edit(node, change);
			expect(shown(edited)).toBe(`[${after}]`.replace(/\s+/g, ''));
			expect(shown(edit(edited, (draft) => void draft.elements.push(kinds.Super)))).toBe(`[${after}, super]`.replace(/\s+/g, ''));
			if (editor === '$with') expect(shown(node)).toBe(`[${before}]`.replace(/\s+/g, ''));
		});

		it('shows the one word of a slot, and changes its comment there', () => {
			const node = read('fn f() { return /* u */ (); }', (fn) => fn.body().statements()[0].content().expression());
			expect(node.expression()).toBe(rust.kinds.UnitExpression);
			const edited = edit(node, (draft) => {
				expect([draft.expression.$type, beside(draft.expression)]).toEqual([rust.kinds.UnitExpression, [['/* u */'], []]]);
				draft.expression.$trivia.with({ leading: ['/* n */'] });
			});
			expect(text(edited)).toBe('return /* n */ ()');
		});

		it('are objects in every slot that can hold a node, and kind ids in one that holds only keywords, operators or terminators', () => {
			const slots: readonly (readonly [reading: { parse(source: string): unknown }, source: string, of: (statement: any) => any, slot: string, object: boolean])[] = [
				[engine, 'fn f(a: u8) -> bool { true }', (fn) => fn, 'returnType', true],
				[engine, 'fn f(a: u8) {}', (fn) => fn.parameters()[0], 'type', true],
				[engine, 'fn f() { return [true]; }', (fn) => fn.body().statements()[0].content().expression().expression(), 'elements', true],
				[engine, 'fn f() { return 1 + 2; }', (fn) => fn.body().statements()[0].content().expression().expression(), 'operator', false],
				[ts, 'let x: number = 1;', (statement) => statement.declarators()[0], 'type', true],
				[ts, 'let x: number = 1;', (statement) => statement, 'kind', false],
				[ts, 'let x: number = 1;', (statement) => statement, 'terminator', false],
				[ts, 'x = 1 + 2;', (statement) => statement.expression().right(), 'operator', false],
				[py, 'x = not None\n', (line) => line.statements()[0].content().value(), 'argument', true]
			];
			for (const [reading, source, of, slot, object] of slots) {
				const holder = readIn(reading, source, of);
				const [given] = [holder[slot]()].flat();
				edit(holder, (draft) => {
					const [shown] = [draft[slot]].flat();
					expect([typeof given, object ? shown.$type : shown], `${source} ${slot}`).toEqual(['number', given]);
				});
			}
			const modifiersIn = (reading: { parse(source: string): unknown }, of: (root: any) => any, slot: string): unknown => {
				const root = reading.parse('class A { public static int x; }');
				let shown: unknown;
				edit(placed(() => of(root)), (draft) => void (shown = draft[slot].map((word: any) => (typeof word === 'object' ? [word.$type] : word))));
				return shown;
			};
			expect(modifiersIn(jv, (root) => root.toplevelStatements()[0].body().classBodyDeclarations()[0].modifiers(), 'elements')).toEqual([[java.kinds.PublicKeyword], [java.kinds.StaticKeyword]]);
			expect(modifiersIn(cs, (root) => root.topLevelItems()[0].declarationListBody().body()[0], 'modifiers')).toEqual([csharp.kinds.PublicKeyword, csharp.kinds.StaticKeyword]);
		});

		it('are objects in the wrapper a list makes for one it is given', () => {
			const node = read('fn f(a: Vec<u8>) {}', (fn) => fn.parameters()[0].type());
			const edited = edit(node, (draft) => {
				draft.typeArguments.push(rust.kinds.BoolKeyword);
				const { content } = draft.typeArguments[1];
				expect(content.$type).toBe(rust.kinds.BoolKeyword);
				content.$trivia.with({ leading: ['/* b */'] });
			});
			expect(text(edited)).toBe('Vec<u8, /* b */ bool>');
		});

		it('ends each with the callback', () => {
			let kept: any;
			edit(array('true'), (draft) => void (kept = draft.elements[0]));
			expect(() => kept.$type).toThrow(ENDED);
			expect(() => kept.$trivia).toThrow(ENDED);
		});

		it('refuses a comment inside one, and inside a word a slot stores as a node', () => {
			for (const items of ['true', 'a']) expect(() => edit(array(items), (draft) => draft.elements[0].$trivia.with({ inner: ['/* i */'] }))).toThrow(/has no inner site; attach to a child with leading\/trailing/);
		});
	});

	it('refuses the option its builder was given when the node cannot take it, by the option and the builder call', () => {
		const node = (py.build as any).string({});
		const { handle, session } = openDraft(py);
		const staged = session.build(() => session.withOptions((py.build as any).string({}).stringStart(), { quote: 'zz' }), undefined, [], 'build.string');
		const made = new DraftEdit(handle, session, node);
		(made.draft as any).stringStart = staged;
		expect(() => made.published()).toThrow('build.string: the option quote cannot be set: string_start.quote: text does not match pattern: zz');
		expect(String(py.render(node))).toBe('""');
	});

	it("refuses what the kind's own builder refuses of a finished node", () => {
		const node = read('fn f(a: A) {}');
		const refused = 'block_comment: content "a */ b" cannot sit between "/*" and "*/": it does not parse';
		expect(() => (engine.build as any).blockComment({ content: 'a */ b' })).toThrow(refused);
		expect(() => edit(node, (draft, build) => draft.parameters[0].$trivia.with({ leading: [build.blockComment({ content: 'a */ b' })] }))).toThrow(refused);
	});

	it.each(['read from source', 'built'] as const)('reverses a list %s with the comments of its items', (origin) => {
		const { build } = engine as any;
		const commented = (name: string): any => {
			const item = build.parameter({ name, type: 'T' });
			return item.$trivia.leading(`/* ${name} */`);
		};
		const node = origin === 'built' ? build.functionItem({ name: 'f', parameters: [commented('a'), commented('b')] }) : read('fn f(/* a */ a: T, /* b */ b: T) {}');
		const reversed = edit(node, (draft) => draft.parameters.reverse());
		const fresh = build.functionItem({ name: 'f', parameters: [commented('b'), commented('a')] });
		expect(text(reversed).replace(/\s+/g, '')).toBe(text(fresh).replace(/\s+/g, ''));
		for (const node of [reversed, fresh]) expect(node.parameters().map((item: any) => [item.name().$text(), item.$trivia.leading().map(text).filter((entry: string) => entry.trim() !== '')])).toEqual([['b', ['/* b */']], ['a', ['/* a */']]]);
	});

	it('moves an item with its comments', () => {
		const source = 'fn foo(\n    // one\n    a: A,\n    // two\n    b: B,\n) {}';
		const reversed = text(edit(read(source), (draft) => draft.parameters.reverse()));
		expect(reversed.indexOf('// two')).toBeLessThan(reversed.indexOf('b: B'));
		expect(reversed.indexOf('b: B')).toBeLessThan(reversed.indexOf('// one'));
		expect(reversed.indexOf('// one')).toBeLessThan(reversed.indexOf('a: A'));
	});
});

describe.each(cases)('a draft of $editor of an engine that checks structure at run time, in $nodeStorage storage', ({ nodeStorage, editor }) => {
	const edit = editors[editor];
	let engine: Engine<RustAPI>;
	beforeAll(async () => {
		engine = await rust.createEngine({ nodeStorage, verifyStructure: 'runtime' });
	});
	afterAll(() => engine.dispose());

	it.each(['read from source', 'built'] as const)('refuses what the direct setter refuses, of a function %s', (origin) => {
		const { build } = engine as any;
		const root = engine.parse('fn f(a: A) {}') as any;
		const node = origin === 'built' ? build.functionItem({ name: 'f', parameters: [build.parameter({ name: 'a', type: 'A' })] }) : placed(() => root.statements()[0]);
		for (const [slot, value] of [['name', build.block()], ['body', build.identifier('q')]] as const) {
			expect(() => node.$with[slot](value)).toThrow(`FunctionItem.${slot}: a strict factory takes`);
			expect(() => edit(node, (draft) => void (draft[slot] = value))).toThrow(`FunctionItem.${slot}: a strict factory takes`);
		}
		expect(() => edit(node, (draft) => draft.parameters.push(build.block()))).toThrow('a strict factory takes a built Parameter');
		expect(String(engine.render(edit(node, (draft) => void (draft.name = 'g'))))).toBe('fn g(a: A) {}');
	});
});
/* eslint-enable @typescript-eslint/no-explicit-any */
