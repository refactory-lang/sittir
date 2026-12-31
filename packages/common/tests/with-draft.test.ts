import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Engine } from '@sittir/types';
import csharp, { type CsharpAPI } from '../../csharp/src/index.ts';
import java, { type JavaAPI } from '../../java/src/index.ts';
import python, { type PythonAPI } from '../../python/src/index.ts';
import rust, { type RustAPI } from '../../rust/src/index.ts';
import typescript, { type TypescriptAPI } from '../../typescript/src/index.ts';
import { ObjectNode, RecordNode } from '../src/stored-node.ts';
import { Arena } from '../src/built-arena.ts';
import { Delimiter } from '../src/delimiter.ts';
import { editorOf } from '../src/engine-scope.ts';
import { DraftSession } from '../src/draft.ts';
import { slotHolds } from '../src/language.ts';
import { DraftEdit } from '../src/with-draft.ts';
import { promiseLike } from './support/promise-like.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Callback = (draft: any, build: any) => unknown;

const ENDED = 'this draft belongs to a callback that has ended';

const refusalOf = (make: () => unknown): string => {
	try {
		make();
	} catch (error) {
		return (error as Error).message;
	}
	throw new Error('the builder took the value');
};
const places = new WeakMap<object, () => any>();

function placed(place: () => any): any {
	const node = place();
	places.set(node, place);
	return node;
}

const editors = {
	$with: (node: any, callback: Callback): any => node.$withEdits(callback),
	$update: (node: any, callback: Callback): any => {
		expect(node.$update(callback)).toBeUndefined();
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
	let strict: Engine<TypescriptAPI, 'strict'>;
	let strictRust: Engine<RustAPI, 'strict'>;
	beforeAll(async () => {
		[engine, other, py, ts, jv, cs, strict, strictRust] = await Promise.all([
			rust.createEngine({ nodeStorage }),
			rust.createEngine({ nodeStorage }),
			python.createEngine({ nodeStorage }),
			typescript.createEngine({ nodeStorage }),
			java.createEngine({ nodeStorage }),
			csharp.createEngine({ nodeStorage }),
			typescript.createEngine({ nodeStorage, api: 'strict' }),
			rust.createEngine({ nodeStorage, api: 'strict' })
		]);
	});
	afterAll(() => [engine, other, py, ts, jv, cs, strict, strictRust].forEach((made) => made.dispose()));

	const text = (node: unknown): string => String(engine.render(node as never));
	const readIn = (reading: { parse(source: string): unknown }, source: string, pick: (statement: any) => any = (statement) => statement): any => {
		const root = reading.parse(source) as any;
		return placed(() => pick(root.statements()[0]));
	};
	const read = (source: string, pick?: (statement: any) => any): any => readIn(engine, source, pick);
	const x = (build: any): unknown => build.parameter({ name: 'x', type: 'X' });

	describe('structural list drafts', () => {
		const list = (reading: any, source: string, kind: string) => {
			const root = reading.parse(source);
			return { root, xs: root.$query().$descendants.ofType(reading.kinds[kind]).at(0) };
		};

		it('forwards the text of the current identifier and keeps group fields on the group', () => {
			const { root, xs } = list(ts, 'import { a, b as c } from "m";', 'ImportSpecifiers');
			const result = edit(xs, (draft) => {
				const [first, second] = draft;
				expect([first.text, second.text]).toEqual(['a', 'c']);
				first.name = 'local';
				expect(first.text).toBe('local');
				first.text = 'renamed';
				expect(first.name.text).toBe('renamed');
				second.typeOnly = true;
			});
			expect(editor === '$with' ? result.$render() : root.$render().trim()).toBe(
				editor === '$with' ? 'renamed, type b as c' : 'import { renamed, type b as c } from "m";'
			);
		});

		it.each([
			['ArgumentsElements', 'fn f() { g((x)); }', 'expression', 'ParenthesizedExpression'],
			['TypeArgumentsElements', 'type S = F<42>;', 'content', 'IntegerLiteralDecimal'],
			['OrderedFieldDeclarationListElements', 'struct F(&T);', 'type', 'ReferenceType'],
			['Subpatterns', 'class C { bool F(object obj) => obj is { X: (> 1 and < 10) }; }', 'pattern', 'ParenthesizedPattern']
		] as const)('keeps the outer slot of %s when the content has the same field', (kind, source, slot, inner) => {
			const reading: any = kind === 'Subpatterns' ? cs : engine;
			edit(list(reading, source, kind).xs, ([group]) => {
				expect(group[slot].$type).toBe(reading.kinds[inner]);
				expect(group[slot][slot]).toBeDefined();
				expect(group[slot][slot]).not.toBe(group[slot]);
			});
		});
	});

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
			expect(text(edit(fn(), (draft, build) => draft.parameters.push(x(build))))).toBe('fn foo(a: A, b: B, c: C, x: X) {}');
			expect(text(edit(fn(), (draft) => draft.parameters.splice(0, 2)))).toBe('fn foo(c: C) {}');
			expect(text(edit(fn(), (draft) => draft.parameters.sort((p: any, q: any) => (p.name.text < q.name.text ? 1 : -1))))).toBe('fn foo(c: C, b: B, a: A) {}');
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

		it('makes two items of a draft node or an ordinary node placed twice, the ordinary node the first of its two', () => {
			const ordinary = engine.build.parameter({ name: 'o', type: engine.build.identifier('O') } as never);
			const edited = edit(fn(), (draft, build) => {
				const made = x(build);
				draft.parameters = [made, made, ordinary, ordinary];
				draft.parameters[0].name = 'first';
				draft.parameters[2].name = 'third';
			});
			expect(text(edited)).toBe('fn foo(first: X, x: X, third: O, o: O) {}');
			expect(text(ordinary)).toBe('third: O');
		});

		it('leaves a draft node and its other place as they are when it gives one place up', () => {
			const edited = edit(fn(), (draft, build) => {
				const made = x(build);
				draft.parameters = [made, made];
				draft.parameters.shift().name = 'gone';
				draft.parameters.push(made);
			});
			expect(text(edited)).toBe('fn foo(x: X, x: X) {}');
		});

		it('sets, clears and refuses to clear a slot', () => {
			const typed = edit(fn(), (draft, build) => void (draft.returnType = build.identifier('R')));
			expect(text(typed)).toBe('fn foo(a: A, b: B, c: C) -> R {}');
			expect(() => edit(typed, (draft) => void (draft.name = undefined))).toThrow('function_item.name is required, so it cannot be cleared');
			expect(text(edit(typed, (draft) => void (draft.returnType = undefined)))).toBe(source);
		});

		it('takes a text where its builder takes one, checked at once', () => {
			const seen: string[] = [];
			const node = edit(fn(), (draft) => ((draft.name = 'bar'), seen.push(draft.name.text)));
			expect(text(node)).toBe('fn bar(a: A, b: B, c: C) {}');
			expect(seen).toEqual(['bar']);
			expect(() => edit(node, (draft) => void (draft.name = 'not a name'))).toThrow(/identifier/);
			const refused: Callback = (draft) => {
				expect(() => void (draft.name = 'not a name')).toThrow(/identifier/);
				expect(draft.name.text).toBe('bar');
			};
			expect(edit(node, refused)).toBe(node);
			expect(text(edit(node, (draft) => void (draft.returnType = 'R')))).toBe('fn bar(a: A, b: B, c: C) -> R {}');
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
			for (const value of [undefined, null]) expect(() => edit(node, (draft) => draft.parameters.push(value)), String(value)).toThrow(TypeError);
			for (const value of ['x: X', {}, [[]]]) {
				const message = refusalOf(() => (engine.build as any).functionItem({ name: 'foo', parameters: [x(engine.build), value] }));
				expect(() => edit(node, (draft) => draft.parameters.push(value)), JSON.stringify(value)).toThrow(message);
			}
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
			for (const result of [Promise.resolve(), promiseLike({}), promiseLike(() => 42)]) expect(() => edit(node, (draft) => ((draft.name = 'bar'), result))).toThrow('a draft callback is synchronous; it returned a promise');
			expect(text(node)).toBe(source);
		});

		it('refuses a list that is a promise, and calls nothing on it', () => {
			const node = fn();
			const then = vi.fn();
			for (const result of [promiseLike([] as unknown[], then), promiseLike([node], then)]) expect(() => edit(node, (draft) => ((draft.name = 'changed'), result))).toThrow('a draft callback is synchronous; it returned a promise');
			expect(then).not.toHaveBeenCalled();
			expect(text(node)).toBe(source);
		});

		it('takes the draft itself, a list of it and what the methods of that list return', () => {
			const outcomes: readonly (readonly [callback: Callback, output: string])[] = [
				[(draft) => draft, source],
				[(draft) => draft.parameters, source],
				[(draft) => draft.parameters.reverse(), 'fn foo(c: C, b: B, a: A) {}'],
				[(draft) => draft.parameters.splice(1, 1), 'fn foo(a: A, c: C) {}'],
				[(draft, build) => draft.parameters.push(build.parameter({ name: 'd', type: build.identifier('D') })), 'fn foo(a: A, b: B, c: C, d: D) {}']
			];
			for (const [callback, output] of outcomes) expect(text(edit(fn(), callback)), String(callback)).toBe(output);
		});

		it('takes no notice of any other result, a function and a list among them', () => {
			for (const result of [() => 42, class {}, [1], promiseLike({}, 'later'), 'then', 42, null]) expect(text(edit(fn(), (draft) => ((draft.name = 'bar'), result))), String(result)).toBe(source.replace('foo', 'bar'));
		});

		it('passes both arguments whatever the callback declares', () => {
			expect(text(edit(fn(), (draft, { identifier } = {} as any) => void (draft.name = identifier('bar'))))).toBe('fn bar(a: A, b: B, c: C) {}');
			expect(text(edit(fn(), (...given: any[]) => void (given[0].name = given[1].identifier('baz'))))).toBe('fn baz(a: A, b: B, c: C) {}');
		});
	});

	it('adds a parameter, and changes the order of two, whose types are keywords', () => {
		const node = (): any => read('fn foo(a: i32, b: i32) {}');
		expect(text(edit(node(), (d, build) => d.parameters.push(build.parameter({ name: 'count', type: build.identifier('Count') }))))).toBe('fn foo(a: i32, b: i32, count: Count) {}');
		expect(text(edit(node(), (d) => d.parameters.unshift(...d.parameters.splice(1, 1))))).toBe('fn foo(b: i32, a: i32) {}');
	});

	it('changes one of two places that hold the same node', () => {
		const { build } = engine as any;
		const item = build.parameter({ name: 'p', type: 'P' });
		expect(text(edit(build.functionItem({ name: 'f', parameters: [item, item] }), (draft) => void (draft.parameters[1].name = 'z')))).toBe('fn f(p: P, z: P) {}');
	});

	it('keeps what a slot took last, over writes that were refused, repeated and cleared, and nothing of them when the callback throws', () => {
		const [node, donor] = [read('fn f() -> R {}'), read('fn d() -> D {}')];
		const write = (draft: any, build: any): void => {
			draft.returnType = donor.returnType();
			draft.returnType = undefined;
			draft.returnType = build.identifier('Q');
			expect(() => void (draft.returnType = 'x y')).toThrow(refusalOf(() => (engine.build as any).functionItem({ name: 'f', parameters: [], returnType: 'x y' })));
		};
		const stopped: Callback = (draft, build) => {
			write(draft, build);
			draft.body = donor.body();
			throw new Error('stop');
		};
		expect(() => edit(node, stopped)).toThrow('stop');
		expect([text(node), text(donor)]).toEqual(['fn f() -> R {}', 'fn d() -> D {}']);
		expect(text(edit(node, write))).toBe('fn f() -> Q {}');
		expect(text(donor)).toBe('fn d() -> D {}');
	});

	it('empties a list that may be empty with its wrapper, and refuses one that may not', () => {
		expect(text(edit(read('fn foo<T>(a: A) {}'), (draft) => void ((draft.parameters.length = 0), draft.typeParameters.pop())))).toBe('fn foo() {}');
		const bounded = read('impl<T> X where T: A + B {}', (impl) => impl.whereClause()[0]);
		expect(() => edit(bounded, (draft) => void (draft.bounds.length = 0))).toThrow('where_predicate_type_bound.bounds requires at least one item');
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

		it.runIf(nodeStorage === 'arena')('writes the list once, at the length it ends with', () => {
			const operations: readonly (readonly [operation: Callback, length: number])[] = [
				[(xs, build) => Array.from({ length: 8 }, (_, at) => (xs[at * 800] = x(build))), COUNT],
				[(xs, build) => (xs.unshift(x(build)), xs.splice(10, 3), xs.reverse()), COUNT - 2]
			];
			for (const [operation, length] of operations) {
				const node = read(source);
				const runs = vi.spyOn(Arena.prototype, 'run');
				try {
					edit(node, (draft, build) => operation(draft.parameters, build));
					expect(runs.mock.calls.map(([cells]) => cells).filter((cells) => cells > 1)).toEqual([length]);
				} finally {
					vi.restoreAllMocks();
				}
			}
		});

		describe.runIf(editor === '$update').each(['read from source', 'built'] as const)('in the whole update of one %s', (origin) => {
			type Opened = { readonly node: any; readonly after: () => any };
			const opened = (text: string, built: () => any, whole = false): Opened => {
				if (origin === 'built') {
					const node = built();
					return { node, after: () => node };
				}
				const root = engine.parse(text) as any;
				const node = (): any => (whole ? root : root.statements()[0]);
				return { node: node(), after: node };
			};
			const params = (names: readonly string[], trailing = false): Opened =>
				opened(`fn foo(${names.map((name) => `${name}: T`).join(', ')}${trailing ? ',' : ''}) {}`, () => {
					const { build } = engine as any;
					const items = names.map((name) => build.parameter({ name, type: 'T' }));
					return build.functionItem({ name: 'foo', parameters: trailing ? build.parametersElements({ delimiter: Delimiter.Trailing }, items) : items, body: build.block() });
				});
			const counted = ({ node, after }: Opened, holder: (draft: any) => any, operation: Callback, item: number): { readonly items: readonly number[] | string; readonly views: number; readonly edited: any } => {
				const Stored = nodeStorage === 'arena' ? RecordNode : ObjectNode;
				const positions = [vi.spyOn(Stored.prototype, 'item'), ...(nodeStorage === 'object' ? [vi.spyOn(ObjectNode.prototype, 'keptItem')] : [])];
				const views = vi.spyOn(Stored.prototype, 'node', 'get');
				let seen: { items: readonly number[] | string; views: number };
				try {
					node.$update((draft: any, build: any) => {
						const list = holder(draft);
						for (const spy of [...positions, views]) spy.mockClear();
						operation(list, build);
					});
					const items = positions.flatMap((spy) => spy.mock.calls.map(([, at]) => at as number)).sort((a, b) => a - b);
					seen = { items: items.length > 8 ? `${items.length} positions` : items, views: new Set(views.mock.contexts.filter((stored) => (stored as RecordNode).kind === item)).size };
				} finally {
					vi.restoreAllMocks();
				}
				return { ...seen, edited: after() };
			};
			const kinds = (): any => (engine as any).kinds;
			const operations: readonly (readonly [label: string, operation: Callback, items: readonly number[], views: number, names: (names: readonly string[]) => readonly string[]])[] = [
				['replaces one', (xs, build) => void (xs[3200] = x(build)), [], 0, (names) => names.with(3200, 'x')],
				['pushes one', (xs, build) => void xs.push(x(build)), [], 0, (names) => [...names, 'x']],
				['pops one', (xs) => void xs.pop(), [COUNT - 1], 0, (names) => names.slice(0, -1)],
				['inserts one at the front', (xs, build) => void xs.unshift(x(build)), [], 0, (names) => ['x', ...names]],
				['removes one', (xs) => void xs.splice(1, 1), [1], 0, (names) => names.toSpliced(1, 1)],
				['replaces eight', (xs, build) => Array.from({ length: 8 }, (_, at) => (xs[at * 800] = x(build))), [], 0, (names) => names.map((name, at) => (at % 800 === 0 ? 'x' : name))],
				["changes one item's leaf", (xs) => void (xs[5].name = 'y'), [5], 1, (names) => names.with(5, 'y')]
			];

			it.each(operations)('of 6,400 parameters %s, making an item view or position only for what the callback reads and the item it changes', (_, operation, items, views, expected) => {
				const made = counted(params(original), (draft) => draft.parameters, operation, kinds().Parameter);
				expect([made.items, made.views]).toEqual([items, views]);
				expect(names(made.edited)).toEqual(expected(original));
			});

			it.each([
				[3, [0, 2]],
				[4, []]
			] as const)('of %i parameters replacing one reads the others below the length from which a list keeps runs, and none from it', (count, items) => {
				const some = original.slice(0, count);
				const made = counted(params(some), (draft) => draft.parameters, (xs, build) => void (xs[1] = x(build)), kinds().Parameter);
				expect([made.items, names(made.edited)]).toEqual([items, some.with(1, 'x')]);
			});

			it.each(operations.filter(([label]) => ['replaces one', 'removes one', 'inserts one at the front', "changes one item's leaf"].includes(label)))('of 6,400 parameters with a trailing separator %s alike, and keeps the separator', (_, operation, items, views, expected) => {
				const made = counted(params(original, true), (draft) => draft.parameters, operation, kinds().Parameter);
				expect([made.items, made.views]).toEqual([items, views]);
				expect(names(made.edited)).toEqual(expected(original));
				expect(text(made.edited)).toMatch(/: T,\) \{\}$/);
			});

			it("of 6,400 functions reads only the function whose short list it changes and the item in that list, and makes a view of that function only", () => {
				const fns = original.map((name) => `fn ${name}(a: T) {}`);
				const file = opened(fns.join('\n'), () => {
					const { build } = engine as any;
					return build.sourceFile({ statements: original.map((name) => build.functionItem({ name, parameters: [build.parameter({ name: 'a', type: 'T' })], body: build.block() })) });
				}, true);
				const made = counted(file, (draft) => draft.statements, (fs, build) => void fs[3200].parameters.push(x(build)), kinds().FunctionItem);
				expect([made.items, made.views]).toEqual([[0, 3200], 1]);
				const statements = made.edited.statements();
				expect([statements.length, text(statements[3200]), text(statements[3199]), text(statements[3201])]).toEqual([COUNT, 'fn a3200(a: T, x: X) {}', 'fn a3199(a: T) {}', 'fn a3201(a: T) {}']);
			});

			it('of 6,400 parameters reads one and changes the name: the list is not touched', () => {
				const made = counted(params(original), (draft) => draft, (draft) => void (draft.parameters[5].name.text, (draft.name = 'bar')), kinds().Parameter);
				expect([made.items, made.views]).toEqual([[5], 0]);
				expect([made.edited.name().$text(), names(made.edited)]).toEqual(['bar', original]);
			});

			it.each([
				['a text its builder refuses', (xs: any) => void (xs[3200] = 'x: X'), 'not "x: X"'],
				['a hole', (xs: any) => void delete xs[3200], 'parameters_elements.items has no item at 3200'],
				['an item past its end', (xs: any, build: any) => void (xs[COUNT + 5] = x(build)), `parameters_elements.items has no item at ${COUNT}`]
			] as const)('of 6,400 parameters refuses %s put among the unread items, and leaves the function as it was', (_, operation, message) => {
				const list = params(original);
				expect(() => list.node.$update((draft: any) => operation(draft.parameters, (engine as any).build))).toThrow(message);
				expect(names(list.after())).toEqual(original);
			});

			it('of 6,400 parameters refuses a node of a kind its list does not take, in an engine that verifies what it stores', async () => {
				using checking = await rust.createEngine({ nodeStorage, verifyStructure: 'runtime' });
				const root = checking.parse(source) as any;
				expect(() => root.statements()[0].$update((draft: any, build: any) => void (draft.parameters[3200] = build.block()))).toThrow(
					`AttributedParameter.content: a strict factory takes a built Parameter / VariadicParameter / Type, not a node of kind ${rust.kinds.Block} (block); the slot admits variadic_parameter / parameter / _type`
				);
				expect(root.statements()[0].parameters().map((item: any) => item.name().$text())).toEqual(original);
			});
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
		expect(String(ts.render(edit(node(), (draft, build) => void (draft.name = build.identifier('class')))))).toBe('function class() {}');
		expect(String(ts.render(edit(node(), (draft) => void (draft.name = ts.build.identifier('class')))))).toBe('function class() {}');
	});

	describe('of an engine with the strict builders', () => {
		const source = 'fn f(a: i32) { g(1); }';
		const strictFn = (): any => readIn(strictRust, source);
		const refusing = (callback: Callback): (() => unknown) => () => edit(strictFn(), callback);

		const refused: readonly (readonly [label: string, expected: string, edit: Callback])[] = [
			['Parameter.name', 'a built PatternNoTopAlt', (d, b) => d.parameters.push(b.parameter({ name: 'x y', type: b.identifier('X') }))],
			['Parameter.type', 'a built Type', (d, b) => d.parameters.push(b.parameter({ name: b.identifier('x'), type: 'X' }))],
			['Parameters.elements', 'a built ParametersElements / ParametersElementsReceiver', (d, b) => (d.parameters = [b.parameters('x')])],
			['Argument.expression', 'a built Expression', (d, b) => (d.body.statements[0] = b.expressionStatement.terminated(b.callExpression({ function: d.name, arguments: ['x'] })))],
			['BinaryExpression.operator', 'a kind id', (d, b) => d.body.statements.push(b.expressionStatement.terminated(b.binaryExpression({ left: b.identifier('x'), operator: '+', right: b.identifier('y') })))],
			['LetDeclaration.mutable', 'a boolean', (d, b) => d.body.statements.push(b.letDeclaration({ pattern: b.identifier('x'), mutable: 'mut' }))]
		];

		it.each(refused)('refuses text at %s, which takes %s', (label, expected, callback) => {
			expect(refusing(callback)).toThrow(`${label}: a strict factory takes a built node, not a string; expected ${expected}`);
		});

		it('takes a node, a part and a kind id, and refuses a text for a node, at a name as anywhere', () => {
			expect(refusing((d) => void (d.name = 'renamed'))).toThrow('function_item.name takes a node of its kinds, not string');
			const edited = edit(strictFn(), (d, b) => {
				d.name = b.identifier('renamed');
				d.parameters.push(b.parameter({ name: b.identifier('x'), type: rust.kinds.U8Keyword }), b.parameter({ name: b.identifier('y'), type: b.identifier('Y') }));
				d.body.statements.push(b.expressionStatement.terminated(b.callExpression({ function: d.name, arguments: b.arguments(b.integerLiteral.decimal({ content: '12', suffix: 'u8' })) })));
			});
			expect(String(strictRust.render(edited)).replace(/\s+/g, ' ')).toBe('fn renamed(a: i32, x: u8, y: Y) { g(1); renamed(12u8); }');
		});

		it("leaves the default engine's builders taking text", () => {
			expect(text(edit(read(source), (d, b) => d.parameters.push(b.parameter({ name: 'x', type: 'X' }))))).toBe('fn f(a: i32, x: X) { g(1); }');
			expect(() => edit(read(source), (d, b) => d.parameters.push(b.parameter({ name: 'x y', type: 'X' })))).toThrow('Parameter.name: takes');
		});
	});

	describe('asked by a guard', () => {
		const source = 'fn f(a: i32, b: B) { g(true); if a { } }';
		const asked = (callback: Callback): void => void edit(read(source), (d, b) => void callback(d, b));
		const { is } = rust as any;

		it('answers by the kind of the part, on its engine, on any of its language and with the language alone', () => {
			asked((d) => {
				for (const guards of [(engine as any).is, (other as any).is, (strictRust as any).is, is]) {
					expect(guards.functionItem(d)).toBe(true);
					expect(guards.identifier(d.name)).toBe(true);
					expect(guards.functionItem(d.name)).toBe(false);
					expect(guards.block(d.body)).toBe(true);
					expect(guards.expression(d.name)).toBe(true);
					expect(guards.statement(d.body.statements[0])).toBe(true);
					expect(guards.primitiveType(d.parameters[0].type)).toBe(true);
					expect(guards.identifier(d.parameters[1].type)).toBe(true);
					expect(guards.identifier(d.parameters)).toBe(false);
				}
			});
		});

		it('answers a guard that reads a slot from what the part holds now', () => {
			asked((d, b) => {
				const { statements } = d.body;
				const terminated = () => [(engine as any).is, is].map((guards) => statements.map((statement: unknown) => guards.expressionStatement.terminated(statement)));
				expect(terminated()).toEqual([[true, false], [true, false]]);
				statements[1] = b.expressionStatement.terminated(b.identifier('z'));
				expect(terminated()).toEqual([[true, true], [true, true]]);
			});
		});

		it('reads a slot of a part that is a list as of any other', () => {
			asked((d) => {
				expect(slotHolds(d.parameters, 'delimiter', (held) => held === d.parameters.delimiter)).toBe(true);
				expect(slotHolds(d.parameters, 'delimiter', () => false, '_delimiter')).toBe(false);
			});
		});

		it('is no node of any engine, nor a part of another language', () => {
			asked((d) => {
				expect((py as any).is.identifier(d.name)).toBe(false);
				for (const test of ['isNode', 'isErrorNode', 'isEmptyNode'] as const) expect((engine as any)[test](d)).toBe(false);
				expect(() => engine.render(d)).toThrow('a part of a draft goes only to the build of its own callback');
				expect(() => (engine as any).query(d)).toThrow('a part of a draft goes only to the build of its own callback');
			});
		});

		it('is refused once the callback has ended', () => {
			let kept: any;
			asked((d) => (kept = d.name));
			expect(() => (engine as any).is.identifier(kept)).toThrow(ENDED);
		});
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
		expect(String(ts.render(edit(members, (draft) => draft.members.reverse())))).toBe('{ b: number; a: string; }');
		const variants = read('enum E { A, B, }');
		const reversed = text(edit(variants, (draft) => draft.body.reverse()));
		expect(reversed.replace(/\s+/g, ' ')).toBe('enum E { B, A, }');
	});

	it('reads and sets the trailing choice of a list, on the list and through the node that holds it', () => {
		const source = 'fn foo(a: A, b: B,) {}';
		const seen: unknown[] = [];
		const none = (list: any): void => {
			seen.push(list.delimiter);
			list.delimiter = Delimiter.None;
			seen.push(list.delimiter);
		};
		expect(text(edit(read(source), (draft) => none(draft.parameters)))).toBe('fn foo(a: A, b: B) {}');
		expect(text(edit(read(source, (fn) => fn.parameters()), none))).toBe('a: A, b: B');
		expect(seen).toEqual([Delimiter.Trailing, Delimiter.None, Delimiter.Trailing, Delimiter.None]);
		edit(read('fn foo(a: A) {}'), (draft) => void seen.push(draft.parameters.delimiter));
		expect(seen.at(-1)).toBe(Delimiter.None);
	});

	it('keeps no choice against a trailing separator on a list left with one item that always spells it, and refuses one set there', () => {
		const pairs = {
			built: () => (py as any).build.bareTuplePattern({ delimiter: Delimiter.None }, 'a', 'b'),
			read: () => readIn(py, 'a, b = c\n', (statement) => statement.statements()[0].content().name())
		};
		for (const [origin, pair] of Object.entries(pairs)) {
			const one = edit(pair(), (draft) => void draft.pop());
			expect(String(py.render(one)), origin).toBe('a,');
			expect(one.delimiter, origin).toBeUndefined();
			const none = (draft: any): void => {
				draft.pop();
				draft.delimiter = Delimiter.None;
			};
			expect(() => edit(pair(), none), origin).toThrow('one element always spells its trailing separator, so its delimiter is never None');
		}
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
		if (nodeStorage === 'object' && editor === '$with') expect(edit(before, () => undefined)).toBe(before);
		else expect(() => edit(before, () => undefined)).toThrow(released);
		expect(() => edit(during, release)).toThrow(released);
	});

	it.each<[title: string, change: (call: any, build: any) => void]>([
		['is left as it was', () => {}],
		['gets another argument', (call, build) => void call.arguments.push(build.identifier('z'))],
		['has its arguments read', (call) => void call.arguments.length],
		['has one of the two read', (call) => void call.arguments[0].expression.function]
	])('makes two nodes of a part that goes twice into a new call, which then %s', (_, change) => {
		const outer = read('fn f() { g(h(), k()); }', (fn) => fn.body().statements()[0].content().expression());
		const edited = edit(outer, (draft, build) => {
			const part = draft.arguments[0];
			draft.arguments[0] = build.callExpression({ function: 'm', arguments: [part, part] });
			change(draft.arguments[0].expression, build);
		});
		const [first, second] = edited.arguments()[0].expression().arguments();
		expect([text(first), text(second), first.$equals(second)]).toEqual(['h()', 'h()', false]);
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
		expect(() => edit(node, releasing)).toThrow('was released');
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
				const side = draft.parameters[0].content.$trivia;
				side.leading = ['/* new */'];
				seen = [side.trailing, side.leading].map((entries) => entries.map((entry: any) => entry.content.text));
			});
			expect(seen).toEqual([[' z '], [' new ']]);
			expect(text(edited)).toBe('fn foo(/* new */ a: A /* z */, b: B) {}');
			expect(text(edit(read(source), (draft) => void Object.assign(draft.parameters[0].content.$trivia, { leading: [], trailing: [] })))).toBe('fn foo(a: A, b: B) {}');
			if (editor === '$with') expect(text(node)).toBe(source);
		});

		it('of a word, of a node made in the callback and of the receiver itself', () => {
			expect(text(edit(read(source), (draft) => void (draft.parameters[1].name.$trivia.leading = ['/* n */'])))).toBe('fn foo(/* a */ a: A /* z */, /* n */ b: B) {}');
			const made = edit(read(source), (draft, build) => {
				draft.parameters.push(x(build));
				draft.parameters[2].$trivia.leading = [build.blockComment('made')];
				draft.parameters[2].name.$trivia.trailing = ['/* word */'];
			});
			expect(text(made)).toMatch(/, \/\*\s*made\s*\*\/ x \/\* word \*\/: X\) {}$/);
			const node = read(source);
			const before = node.$trivia.leading().length;
			const topped = edit(node, (draft) => void (draft.$trivia.leading = ['// top']));
			expect([before, comments(topped.$trivia.leading())]).toEqual([0, ['// top\n']]);
			if (editor === '$with') expect(node.$trivia.leading()).toEqual([]);
		});

		it('of a node that is fixed tokens alone, and has neither slots nor a text', () => {
			const index = read('fn f() { a[..]; }', (fn) => fn.body().statements()[0].content().expression());
			const edited = edit(index, (draft) => {
				expect([draft.index.$type, 'text' in draft.index]).toEqual([rust.kinds.RangeExpressionUnbounded, false]);
				draft.index.$trivia.leading = ['/* all */'];
			});
			expect(text(edited)).toBe('a[/* all */ ..]');
		});

		it('of an item wherever it is placed again', () => {
			const edited = edit(read(source), (draft) => {
				const [first] = draft.parameters.splice(0, 1);
				first.content.$trivia.leading = ['/* moved */'];
				draft.parameters.push(first);
			});
			expect(text(edited)).toBe('fn foo(b: B, /* moved */ a: A /* z */) {}');
		});

		it('of an item taken out, changed and put back, in this list or another like it', () => {
			const puts: readonly (readonly [put: (draft: any, build: any, item: any) => unknown, expected: string])[] = [
				[(draft, _build, item) => draft.parameters.push(item), 'fn foo(b: B, /* a */ a: Z /* z */) { fn inner(c: C) {} }'],
				[(draft, build, item) => (draft.parameters.unshift(x(build)), draft.parameters.splice(1, 0, item)), 'fn foo(x: X, /* a */ a: Z /* z */, b: B) { fn inner(c: C) {} }'],
				[(draft, _build, item) => draft.body.statements[0].parameters.push(item), 'fn foo(b: B) { fn inner(c: C, /* a */ a: Z /* z */) {} }'],
				[() => undefined, 'fn foo(b: B) { fn inner(c: C) {} }']
			];
			for (const [put, expected] of puts) {
				const edited = edit(read('fn foo(/* a */ a: A /* z */, b: B) { fn inner(c: C) {} }'), (draft, build) => {
					const [item] = draft.parameters.splice(0, 1);
					item.type = build.identifier('Z');
					put(draft, build, item);
				});
				expect(text(edited).replace(/\s+/g, ' ')).toBe(expected);
			}
		});

		it('refuses a side no node has and an inner side of a node that is not empty', () => {
			const node = read(source);
			expect(() => edit(node, (draft) => void (draft.$trivia.above = []))).toThrow(TypeError);
			expect(() => edit(node, (draft) => void draft.parameters[0].content.$trivia.inner)).toThrow(/inner site/);
			expect(() => edit(node, (draft) => void (draft.parameters[0].content.$trivia.inner = ['// in']))).toThrow(/inner site/);
			expect(text(edit(read('fn foo() {}'), (draft) => void (draft.body.$trivia.inner = ['// in'])))).toMatch(/\{\s*\/\/ in\s*\}/);
		});
	});

	describe('holds the comments beside a part as lists', () => {
		const source = 'fn foo(/* a */ a: A /* z */, b: B) {}';
		const kindsOf = (entries: readonly any[]): unknown[] => Array.from(entries, (entry) => entry.$type ?? entry);
		const over = (change: (side: any, build: any) => unknown): string => text(edit(read('fn foo(/* 1 */ /* 2 */ a: A) {}'), (draft, build) => void change(draft.parameters[0].content.$trivia.leading, build)));

		it('reads each as an array of parts of the draft, and writes nothing by it', () => {
			const node = read(source);
			const edited = edit(node, (draft) => {
				const { leading, trailing } = draft.parameters[0].content.$trivia;
				expect([Array.isArray(leading), kindsOf(leading), kindsOf(trailing), draft.parameters[1].$trivia.leading.length]).toEqual([true, [rust.kinds.BlockComment], [rust.kinds.BlockComment], 0]);
				expect(draft.parameters[0].content.$trivia.leading).toBe(leading);
				expect('with' in draft.$trivia).toBe(false);
			});
			expect(edited).toBe(node);
		});

		it.each<readonly [string, (side: any, build: any) => unknown, string]>([
			['push', (side, build) => side.push(build.blockComment(' 3 ')), '/* 1 */ /* 2 */ /* 3 */'],
			['unshift', (side) => side.unshift('/* 0 */'), '/* 0 */ /* 1 */ /* 2 */'],
			['pop', (side) => side.pop(), '/* 1 */'],
			['shift', (side) => side.shift(), '/* 2 */'],
			['splice', (side) => side.splice(1, 1, '/* x */', '/* y */'), '/* 1 */ /* x */ /* y */'],
			['reverse', (side) => side.reverse(), '/* 2 */ /* 1 */'],
			['an index', (side) => (side[0] = '/* n */'), '/* n */ /* 2 */'],
			['a length', (side) => (side.length = 1), '/* 1 */']
		])('changes one by %s', (_, change, left) => {
			expect(over(change)).toBe(`fn foo(${left} a: A) {}`);
		});

		it('replaces one by an array, clears it by an empty one, and leaves the others', () => {
			expect(text(edit(read(source), (draft) => void (draft.parameters[0].content.$trivia.leading = ['/* n */'])))).toBe('fn foo(/* n */ a: A /* z */, b: B) {}');
			expect(text(edit(read(source), (draft) => void (draft.parameters[0].content.$trivia.trailing = [])))).toBe('fn foo(/* a */ a: A, b: B) {}');
			expect(text(edit(read(source), (draft) => void (draft.parameters[0].content.$trivia.leading = draft.parameters[0].content.$trivia.leading.filter(() => false))))).toBe('fn foo(a: A /* z */, b: B) {}');
		});

		it('changes a comment in its place, as any part', () => {
			const edited = edit(read(source), (draft) => void (draft.parameters[0].content.$trivia.leading[0].content = ' new '));
			expect(text(edited)).toBe('fn foo(/* new */ a: A /* z */, b: B) {}');
			expect(text(edit(edited, (draft) => void (draft.parameters[0].content.$trivia.leading[0].content = ' newer ')))).toBe('fn foo(/* newer */ a: A /* z */, b: B) {}');
		});

		it('moves and copies a comment to another part', () => {
			const moved = edit(read(source), (draft) => void draft.parameters[1].$trivia.leading.push(...draft.parameters[0].content.$trivia.leading.splice(0)));
			expect(text(moved)).toBe('fn foo(a: A /* z */, /* a */ b: B) {}');
			const copied = edit(read(source), (draft) => {
				draft.parameters[1].$trivia.leading = draft.parameters[0].content.$trivia.leading;
				draft.parameters[1].$trivia.trailing.push(draft.parameters[0].content.$trivia.trailing[0]);
			});
			expect(text(copied)).toBe('fn foo(/* a */ a: A /* z */, /* a */ b: B /* z */) {}');
			const changed = edit(read(source), (draft) => {
				const [first, second] = draft.parameters.map((item: any) => item.$trivia);
				second.leading = first.leading;
				first.leading[0].content = ' n ';
				first.leading.push(second.leading[0], '/* m */');
			});
			expect(text(changed)).toBe('fn foo(/* n */ /* n */ /* m */ a: A /* z */, /* n */ b: B) {}');
		});

		it('makes a text a comment as it is put in, and refuses there what is none, so the side keeps what it held', () => {
			const edited = edit(read(source), (draft, build) => {
				const { leading } = draft.parameters[0].content.$trivia;
				leading.push('/* b */');
				expect(kindsOf(leading)).toEqual([rust.kinds.BlockComment, rust.kinds.BlockComment]);
				for (const put of [undefined, null, {}, [], build.identifier('x'), engine.build.identifier('x'), draft.parameters[0].name, draft]) expect(() => leading.push(put)).toThrow(/^trivia: /);
				expect(() => leading.push(ts.build.comment('// c'))).toThrow('cannot write a typescript node into a side of a rust node');
				edit(read(source), (inner) => void expect(() => leading.push(inner.parameters[0].$trivia.leading[0])).toThrow('parameter: a side takes no part of another draft'));
				for (const put of ['/* c */', undefined, engine.build.blockComment(' c ')]) expect(() => (draft.parameters[0].content.$trivia.leading = put)).toThrow('parameter: a side takes an array of its entries');
				expect(leading).toHaveLength(2);
			});
			expect(text(edited)).toBe('fn foo(/* a */ /* b */ a: A /* z */, b: B) {}');
		});

		it('makes a text a comment on an engine with the strict builders too', () => {
			const node = readIn(strictRust, source);
			expect(String(strictRust.render(edit(node, (draft) => void draft.parameters[1].$trivia.leading.push('/* b */', '// c')) as never))).toBe('fn foo(/* a */ a: A /* z */, /* b */ // c\nb: B) {}');
		});

		it('refuses a hole when the callback ends, and any use of one after that', () => {
			let kept: any;
			expect(() => edit(read(source), (draft) => void ((kept = draft.parameters[0].content.$trivia.leading).length = 3))).toThrow('parameter: its leading side has no entry at 1');
			expect(() => kept.length).toThrow(TypeError);
		});
	});

	describe('of words a slot stores as kind ids', () => {
		const { kinds } = typescript;
		const array = (items: string): any => readIn(ts, `x = [${items}];\n`, (statement) => statement.expression().right());
		const shown = (node: unknown): string => String(ts.render(node as never)).replace(/\s+/g, '');
		const beside = (word: any): string[][] => [word.$trivia.leading, word.$trivia.trailing].map((entries) => entries.filter((entry: unknown) => typeof entry === 'object').map(({ content }: any) => `/*${content.text ?? content}*/`));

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
					draft.elements[0].$trivia.leading = ['/* new */'];
					draft.elements[1] = kinds.False;
					expect([draft.elements[1].$type, beside(draft.elements[1])]).toEqual([kinds.False, [[], []]]);
				},
				'/* new */ true, false'
			],
			['gives one its first comment', 'true, null', (draft) => void (draft.elements[1].$trivia.leading = ['/* n */']), 'true, /* n */ null'],
			['takes a comment away', '/* a */ true, null', (draft) => void (draft.elements[0].$trivia.leading = []), 'true, null'],
			['keeps the side a change leaves out', '/* a */ true /* b */, null', (draft) => void (draft.elements[0].$trivia.leading = ['/* n */']), '/* n */ true /* b */, null'],
			['moves one of two equal words with its comment', '/* a */ true, /* b */ true', (draft) => draft.elements.reverse(), '/* b */ true, /* a */ true'],
			['leaves a comment with its word when an equal one is put before it', '/* a */ true, null', (draft) => draft.elements.unshift(kinds.True), 'true, /* a */ true, null'],
			[
				'changes the comment of the second of two equal words',
				'/* a */ true, null',
				(draft) => {
					draft.elements.unshift(kinds.True);
					draft.elements[1].$trivia.leading = ['/* n */'];
				},
				'true, /* n */ true, null'
			],
			['drops the comment of the one it removes', '/* a */ true, /* b */ true', (draft) => draft.elements.shift(), '/* b */ true'],
			['keeps the comment of one replaced by an equal one', '/* a */ true, null', (draft) => void (draft.elements[0] = kinds.True), '/* a */ true, null'],
			['drops the comment of one replaced by another word', '/* a */ true, null', (draft) => void (draft.elements[0] = kinds.False), 'false, null'],
			['places one twice, each with its comment', '/* a */ true', (draft) => draft.elements.push(draft.elements[0]), '/* a */ true, /* a */ true'],
			['moves one into another list with its comment', '/* a */ true, [null]', (draft) => draft.elements[0].elements === undefined && draft.elements[1].elements.push(...draft.elements.splice(0, 1)), '[null, /* a */ true]'],
			['moves one among nodes', 'a, /* t */ true, b', (draft) => draft.elements.reverse(), 'b, /* t */ true, a'],
			['gives one to a builder with its comment', '/* a */ true, b', (draft, build) => draft.elements.push(build.array(draft.elements[0])), '/* a */ true, b, [/* a */ true]']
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
				draft.expression.$trivia.leading = ['/* n */'];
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
			expect(modifiersIn(jv, (root) => root.statements()[0].body()[0].modifiers(), 'elements')).toEqual([[java.kinds.PublicKeyword], [java.kinds.StaticKeyword]]);
			expect(modifiersIn(cs, (root) => root.statements()[0].members().body()[0].modifiers(), 'elements')).toEqual([csharp.kinds.PublicKeyword, csharp.kinds.StaticKeyword]);
		});

		it('are objects in the wrapper a list makes for one it is given', () => {
			const node = read('fn f(a: Vec<u8>) {}', (fn) => fn.parameters()[0].type());
			const edited = edit(node, (draft) => {
				draft.typeArguments.push(rust.kinds.BoolKeyword);
				const { content } = draft.typeArguments[1];
				expect(content.$type).toBe(rust.kinds.BoolKeyword);
				content.$trivia.leading = ['/* b */'];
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
			for (const items of ['true', 'a']) expect(() => edit(array(items), (draft) => void (draft.elements[0].$trivia.inner = ['/* i */']))).toThrow(/has no inner site; attach to a child with leading\/trailing/);
		});
	});

	describe('with a part of it given to a builder', () => {
		const GIVEN_ELSEWHERE = "a part of a draft goes only to the build of its own callback";
		const array = (items: string): any => readIn(ts, `x = [${items}];\n`, (statement) => statement.expression().right());
		const shown = (node: unknown): string => String(ts.render(node as never)).replace(/\s+/g, '');
		const source = 'fn f(a: u8, /* c */ b: u8,) {\n\t// first\n\tlet  a = 1;\n\n\n\tg(a); // tail\n}\n';
		const wrapped = (body: unknown, build: any): unknown => build.block({ statements: [build.expressionStatement(build.unsafeBlock(body))] });

		it.each(['/* a */ y', '/* a */ y.z', "'s'", '`a${b}`', 'f(1 /* one */,   2)', '(a) => { /* c */ return a; }', '{ a: 1, /* c */ b }', '[ /* c */ 1,  2, ]', 'a   +   b', 'x as  T', 'new  Foo( )', '/re/g', 'class { /* c */ }'])(
			'places %s as the ordinary builder places the node',
			(part) => {
				const node = array(`${part}, z`);
				const [own, ordinary] = [String(node.elements()[0]), String((ts.build as any).array(node.elements()[0]))];
				const edited = edit(node, (draft, build) => void draft.elements.push(build.array(draft.elements[0])));
				expect([String(edited.elements()[0]), String(edited.elements()[2])]).toEqual([own, ordinary]);
			}
		);

		type Of = (slot: string) => any;
		const makes: readonly (readonly [title: string, slot: string, make: (of: Of, build: any) => unknown])[] = [
			['its body, in a block of its own', 'body', (of, build) => wrapped(of('body'), build)],
			['its parameters, in another function', 'body', (of, build) => build.block({ statements: [build.functionItem({ name: 'h', parameters: of('parameters'), body: build.block({}) })] })],
			['its parameters, one by one', 'body', (of, build) => build.block({ statements: [build.functionItem({ name: 'h', parameters: [...of('parameters')], body: build.block({}) })] })],
			['one of its parameters', 'parameters', (of, build) => build.parameters(of('parameters')[1])],
			['its parameters, to the builder of their own kind', 'parameters', (of, build) => build.parameters(of('parameters'))],
			['a name and a type', 'parameters', (of, build) => {
				const second = of('parameters')[1];
				return build.parameters(build.parameter({ name: typeof second.name === 'function' ? second.name() : second.name, type: 'T' }));
			}]
		];
		it.each(makes)('places %s, with every comment and the layout the ordinary builder keeps', (_, slot, make) => {
			const node = read(source);
			const ordinary = text(node.$with[slot](make((name) => node[name](), engine.build)));
			expect(text(edit(node, (draft, build) => void (draft[slot] = make((name) => draft[name], build))))).toBe(ordinary);
		});

		it('takes a list as its items where the list itself does not fit', () => {
			const call = (): any => readIn(ts, 'x = f(1, /* c */ y);\n', (statement) => statement.expression().right());
			expect(shown(edit(call(), (draft, build) => void draft.arguments.push(build.array(draft.arguments))))).toBe('f(1,/*c*/y,[1,/*c*/y])');
			expect(shown(edit(call(), (draft, build) => void (draft.arguments = [build.array({ elements: draft.arguments })])))).toContain('[1,/*c*/y]');
		});

		it('keeps the comment on the wrapper a draft does not show', () => {
			const source = '@a /* one */ @b /* two */ class C {}\n@z class D {}\n';
			const program = (): any => {
				const root = ts.parse(source);
				return placed(() => root);
			};
			const both = (draft: any): any[] => [...draft.statements[0].attributes];
			const assigned = edit(program(), (draft) => void (draft.statements[1].attributes = both(draft)));
			const built = edit(program(), (draft, build) => void (draft.statements[1] = build.classDeclaration({ attributes: both(draft), name: 'D', body: draft.statements[1].body })));
			expect(shown(built)).toBe(shown(assigned));
			expect(shown(built)).toBe('@a/*one*/@b/*two*/classC{}@a/*one*/@b/*two*/classD{}');
		});

		it('sets an option on it for that place alone', () => {
			const edited = edit(read('fn f(a: A, /* c */ b: B,) {}'), (draft, build) => {
				const parameters = build.parametersElements({ delimiter: Delimiter.None }, draft.parameters);
				draft.body = build.block({ statements: [build.functionItem({ name: 'h', parameters, body: build.block({}) })] });
			});
			expect(text(edited).replace(/\s+/g, ' ')).toBe('fn f(a: A, /* c */ b: B,) { fn h(a: A, /* c */ b: B) {} }');
			expect(() => edit(read('fn f(a: A) {}'), (draft, build) => build.parametersElements({ delimiter: Delimiter.None }, draft.parameters[0]))).not.toThrow();
		});

		it('shows an edit made afterwards in the place where it has an option of its own', () => {
			const edited = edit(read('impl S { fn a(x: X,) {} fn b(y: Y) {} }'), (draft, build) => {
				draft.body[1].parameters = build.parametersElements({ delimiter: Delimiter.None }, draft.body[0].parameters);
				draft.body[0].parameters[0].name = 'z';
				draft.body[0].parameters.push(build.parameter({ name: 'w', type: 'W' }));
				draft.body[0].parameters.$trivia.leading = ['/* l */'];
			});
			expect(text(edited).replace(/\s+/g, ' ')).toBe('impl S { fn a(/* l */ z: X, w: W,) {} fn b(/* l */ z: X, w: W) {} }');
		});

		it('keeps the comments of one given with an option, of its words too, and shows them', () => {
			const comments = (part: any): string[] => part.$trivia.leading.flatMap((entry: any) => (typeof entry === 'number' ? [] : [`/*${entry.content}*/`]));
			const root = cs.parse('b = x is [1, /* t */ _]; b = y is [2];') as any;
			const edited = edit(placed(() => root), (draft, build) => {
				const [first, second] = draft.statements.map((item: any) => item.statement.expressionStatementExpression.right.right);
				first.elements.$trivia.leading = ['/* l */'];
				second.elements = build.listPatternElements({ delimiter: Delimiter.Trailing }, first.elements);
				expect([second.elements, second.elements[1]].map(comments)).toEqual([['/* l */'], ['/* t */']]);
				first.elements.shift();
			});
			expect(String(edited).replace(/\s+/g, '')).toBe('b=xis[/*l*//*t*/_];b=yis[/*l*//*t*/_,];');
		});

		it('gives a string start the quote its builder prefers', () => {
			const list = (): any => readIn(py, 'x = ["a"]\n', (line) => line.statements()[0].content().value());
			const requoted = (string: any, build: any): unknown => build.string({ stringStart: string.stringStart, contents: [...string.contents], stringEnd: string.stringEnd }, { quote: "'" });
			const node = list();
			const string = node.elements()[0];
			const ordinary = String(py.render(requoted({ stringStart: string.stringStart(), contents: string.contents(), stringEnd: string.stringEnd() }, py.build) as never));
			const edited = edit(node, (draft, build) => void draft.elements.push(requoted(draft.elements[0], build)));
			expect(String(py.render(edited))).toBe(`["a", ${ordinary}]`);
		});

		it('refuses a wrapper whose comment would be lost with it, as the ordinary builder does', () => {
			const pattern = (): any => readIn(py, 'match x:\n    case -1:\n        pass\n', (statement) => statement.body()[0].pattern());
			const lost = /UnionPattern\.patterns: takes a simple_pattern's content, and this simple_pattern holds leading trivia of its own/;
			const union = (first: unknown, build: any): unknown => build.unionPattern(first, build.integerDecimal.plain('2'));
			expect(() => union(pattern().content().$trivia.with({ leading: [(py.build as any).comment('# c')] }), py.build)).toThrow(lost);
			edit(pattern(), (draft, build) => {
				expect(union(draft.content, build)).toBeDefined();
				draft.content.$trivia.leading = ['# c'];
				expect(() => union(draft.content, build)).toThrow(lost);
				draft.content.$trivia.leading = [];
				expect(union(draft.content, build)).toBeDefined();
			});
		});

		it('gives a list emptied after the call as the empty list its place allows', () => {
			const node = read('fn f(a: A) {}');
			const edited = edit(node, (draft, build) => {
				draft.body = build.block({ statements: [build.functionItem({ name: 'h', parameters: draft.parameters, body: build.block({}) })] });
				draft.parameters.length = 0;
			});
			expect(text(edited).replace(/\s+/g, ' ')).toBe('fn f() { fn h() {} }');
		});

		it('makes a changed part once for each place it stands in', () => {
			const literals = vi.spyOn(DraftSession.prototype, 'literal');
			try {
				const edited = edit(array('f(1), b'), (draft, build) => {
					draft.elements[0].callee = build.identifier('g');
					draft.elements = [build.array(draft.elements[0])];
				});
				expect(shown(edited)).toBe('[[g(1)]]');
				expect(literals).toHaveBeenCalledTimes(1);
			} finally {
				vi.restoreAllMocks();
			}
		});

		it('gives an absent or empty list as no items', () => {
			const node = read('fn f() {}');
			const edited = edit(node, (draft, build) => void (draft.body = build.block({ statements: [build.functionItem({ name: 'h', parameters: draft.parameters, body: build.block({}) })] })));
			expect(text(edited).replace(/\s+/g, ' ')).toBe('fn f() { fn h() {} }');
		});

		it('wraps a part in its own replacement, and that one again', () => {
			const node = read(source);
			const twice = [1, 2].reduce((made) => made.$with.body(wrapped(made.body(), engine.build)), node);
			const edited = edit(node, (draft, build) => {
				draft.body = wrapped(draft.body, build);
				draft.body = wrapped(draft.body, build);
			});
			expect(text(edited)).toBe(text(twice));
			for (const comment of ['// first', '// tail']) expect(text(edited).split(comment)).toHaveLength(2);
		});

		it('refuses a part put inside itself, and changes nothing', () => {
			const node = read(source);
			const before = text(node);
			expect(() => edit(node, (draft, build) => draft.body.statements.push(build.expressionStatement(build.unsafeBlock(draft.body))))).toThrow('a draft holds itself');
			expect(text(node)).toBe(before);
		});

		it('shows an edit made afterwards in both places a part stands in', () => {
			const edited = edit(array('/* a */ y.z, b'), (draft, build) => {
				draft.elements.push(build.array(draft.elements[0]));
				expect(draft.elements[2].elements[0]).toBe(draft.elements[0]);
				draft.elements[0].object = build.identifier('w');
			});
			expect(shown(edited)).toBe('[/*a*/w.z,b,[/*a*/w.z]]');
		});

		it.each([
			['unchanged', () => undefined, 'y'],
			['changed in the callback', (part: any, build: any) => void (part.object = build.identifier('w')), 'w']
		] as const)('leaves the two places of a part %s independent when the callback has ended', (_, change, object) => {
			const edited = edit(array('/* a */ y.z, b'), (draft, build) => {
				draft.elements.push(build.array(draft.elements[0]));
				change(draft.elements[0], build);
			});
			const again = (): any => places.get(edited)?.() ?? edited;
			again().elements()[0].$update((draft: any, build: any) => void (draft.object = build.identifier('q')));
			expect(shown(again())).toBe(`[/*a*/q.z,b,[/*a*/${object}.z]]`);
			again().elements()[2].elements()[0].$update((draft: any, build: any) => void (draft.object = build.identifier('r')));
			expect(shown(again())).toBe('[/*a*/q.z,b,[/*a*/r.z]]');
		});

		it('counts no write when what the builder made is not placed', () => {
			const node = array('/* a */ y.z, /* t */ true');
			expect(edit(node, (draft, build) => build.array(...draft.elements))).toBe(node);
		});

		it('leaves a draft as it is to code a builder calls', () => {
			const edited = edit(array('/* a */ y, 1, z'), (draft, build) => {
				const names = {
					get elements() {
						return draft.elements.filter((item: any) => item.$type === typescript.kinds.Identifier && item.text !== '');
					}
				};
				draft.elements.push(build.array(names));
			});
			expect(shown(edited)).toBe('[/*a*/y,1,z,[/*a*/y,z]]');
		});

		it('refuses a node where a slot takes the kind id of an enum member, as the ordinary builder does', () => {
			const root = ts.parse('assert;\nimport a from "a" with { b: "c" };') as any;
			const made = (word: unknown, elements: unknown, build: any): unknown => build.importAttribute({ operator: word, elements });
			const refusal = 'ImportAttribute.operator: takes one of "with", "assert", not "assert"';
			expect(() => made(root.statements()[0].expression(), root.statements()[1].attributes().elements(), ts.build)).toThrow(refusal);
			edit(placed(() => root), (draft, build) => {
				expect(() => made(draft.statements[0].expression, draft.statements[1].attributes.elements, build)).toThrow(refusal);
			});
		});

		it('refuses the part of a keyword where a slot takes its kind id, and takes that', () => {
			const root = jv.parse('class A { static int x; }\nmodule m { requires a.b; }');
			const edited = edit(placed(() => root), (draft, build) => {
				const [part] = draft.statements[0].body[0].modifiers.elements;
				expect(part.$type).toBe(java.kinds.StaticKeyword);
				const { body } = draft.statements[1];
				const directive = (word: unknown): unknown => build.requiresModuleDirective({ modifiers: [word], module: body[0].module });
				expect(() => directive(part)).toThrow('RequiresModuleDirective.modifiers: takes one of kinds.TransitiveKeyword, kinds.StaticKeyword, not "static_keyword"');
				body[0] = directive(part.$type);
			});
			expect(String(edited)).toContain('requires static a.b');
		});

		it('names a refused part or construction by its text, or by its kind where it has none', () => {
			const node = read('fn f(a: A) { g(1); }');
			edit(node, (draft, build) => {
				for (const word of [draft.name, build.identifier('f')]) expect(() => build.identifier(word)).toThrow('identifier: text must be a string: "f"');
				expect(() => (engine.build as any).identifier((engine.build as any).identifier('f'))).toThrow('identifier: text must be a string: "f"');
				expect(() => build.identifier(draft.body)).toThrow('identifier: text must be a string: "block"');
				expect(() => build.parenthesizedExpression([draft.parameters[0]])).toThrow('ParenthesizedExpression.expression: takes _expression, not ["attributed_parameter"]');
			});
		});

		it('refuses it in the engine\'s own build, and in the build of another callback', () => {
			const node = array('/* a */ y.z, /* t */ true, f(1)');
			edit(node, (draft) => {
				for (const part of [...draft.elements, draft.elements[2].arguments]) {
					expect(() => (ts.build as any).array(part)).toThrow(GIVEN_ELSEWHERE);
					expect(() => (strict.build as any).array(part)).toThrow(GIVEN_ELSEWHERE);
					expect(() => node.$with.elements(part)).toThrow(GIVEN_ELSEWHERE);
				}
				for (const part of [draft, ...draft.elements]) expect(() => ts.render(part)).toThrow(GIVEN_ELSEWHERE);
				edit(array('q'), (_, build) => {
					for (const part of [...draft.elements, draft.elements[2].arguments]) expect(() => build.array(part)).toThrow(GIVEN_ELSEWHERE);
				});
			});
			let kept: any;
			edit(node, (draft) => void (kept = draft.elements[0]));
			edit(node, (_, build) => void expect(() => build.array(kept)).toThrow(ENDED));
		});
	});

	describe('with a list of it assigned to another slot', () => {
		const methods = (): any => read('impl S { fn a(&self, /* c */ x: X) {} fn b(y: Y,) {} fn c() {} }');
		const shown = (node: unknown): string => String(node).replace(/\s+/g, ' ');

		it.each([
			['with a receiver, into one without', 0, 1, 'fn b(&self, /* c */ x: X) {}'],
			['without a receiver, into one with', 1, 0, 'fn a(y: Y,) {}'],
			['into a function without any', 0, 2, 'fn c(&self, /* c */ x: X) {}'],
			['of a function without any', 2, 0, 'fn a() {}'],
			['of a function without any, into one without a receiver', 2, 1, 'fn b() {}']
		] as const)('places a parameter list whole, %s', (_, from, to, expected) => {
			expect(shown(edit(methods(), (draft) => void (draft.body[to].parameters = draft.body[from].parameters)).body()[to])).toBe(expected);
		});

		it('sets the items where the slot holds another kind of list, or items of its own', () => {
			const closure = edit(read('fn f(a: A, /* c */ b: B,) { let g = |x| x; }'), (draft) => void (draft.body.statements[0].value.parameters = draft.parameters));
			expect(shown(closure)).toBe('fn f(a: A, /* c */ b: B,) { let g = |a: A, /* c */ b: B| x; }');
			const call = edit(readIn(py, 'x = [(1, f(3)), f(2)]\n', (line) => line.statements()[0].content().value()), (draft) => void (draft.elements[1].arguments = draft.elements[0]));
			expect(String(py.render(call))).toBe('[(1, f(3)), f(1, f(3))]');
		});

		it('takes an array where the slot holds the other form of its list, as the direct setter does', () => {
			const made = (build: any): unknown => build.parameter({ name: 'z', type: 'Z' });
			const method = methods();
			const direct = String(methods().body()[0].$with.parameters(made(engine.build)));
			expect(String(edit(method, (draft, build) => void (draft.body[0].parameters = [made(build)])).body()[0])).toBe(direct);
			expect(shown(edit(methods(), (draft) => void (draft.body[0].parameters = [])).body()[0])).toBe('fn a() {}');
		});

		it('reads as an empty list where the slot can go without its list, takes items there, and an array in either form', () => {
			const method = (parameters: string): any => readIn(jv, `class A { void f(${parameters}) {} }`, (type) => type.body()[0]);
			const [z] = method('int z').parameters().items();
			const edited = (parameters: string, change: (draft: any) => void): string => shown(edit(method(parameters), change));
			expect(edited('', (draft) => void expect([...draft.parameters]).toEqual([]))).toBe('void f() {}');
			expect(edited('', (draft) => void draft.parameters.push(z))).toBe('void f(int z) {}');
			const pushed = edited('', (draft) => {
				const list = draft.parameters;
				list.push(z);
				list.pop();
				expect([...draft.parameters]).toEqual([]);
			});
			expect(pushed).toBe('void f() {}');
			expect(edited('int a, /* c */ int b', (draft) => void (draft.parameters = [z, draft.parameters.items[1]]))).toBe('void f(int z, /* c */ int b) {}');
			expect(edited('A this, int a', (draft) => void (draft.parameters = [z]))).toBe('void f(int z) {}');
			expect(edited('int a', (draft) => void (draft.parameters = []))).toBe('void f() {}');
		});

		it('refuses an array in a slot that never reads as a list, filled or absent', () => {
			for (const source of ['try { a; } catch { }', 'try { a; } catch { } finally { q; }']) {
				const refused = 'try_statement.finalizer holds one value, not a list';
				expect(() => edit(readIn(ts, source), (draft) => void (draft.finalizer = [draft.body.statements[0]]))).toThrow(refused);
			}
		});

		it('refuses it in a slot that holds one value of another kind', () => {
			const node = read('fn f(a: A) {}');
			expect(() => edit(node, (draft) => void (draft.name = draft.parameters))).toThrow('function_item.name holds one value, not a list');
			expect(text(node)).toBe('fn f(a: A) {}');
		});
	});

	it('refuses the option its builder was given when the node cannot take it, by the option and the builder call', () => {
		const node = (py.build as any).string({});
		const { handle, session } = editorOf(node).open();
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
		expect(() => edit(node, (draft, build) => void (draft.parameters[0].content.$trivia.leading = [build.blockComment({ content: 'a */ b' })]))).toThrow(refused);
	});

	it.each(['read from source', 'built'] as const)('reverses a list %s with the comments of its items', (origin) => {
		const { build } = engine as any;
		const commented = (name: string): any => {
			const item = build.parameter({ name, type: 'T' });
			return item.$trivia.with({ leading: [`/* ${name} */`] });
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
