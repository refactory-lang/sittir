import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { dataOf } from '../../common/src/handle.ts';
import { isCoordinate } from '../../common/src/read.ts';
import { treeOf } from '../../common/src/tree-token.ts';
import rust from '../src/index.ts';
import { asNode } from './constructions.mts';

const engine = await createEngine(rust);
const objects = await createEngine(rust, { nodeStorage: 'object' });
const SOURCE = 'fn a() {}\nfn b() { let x = 1; }\n';

const dispose = (node: unknown): void => (node as Disposable)[Symbol.dispose]();

function viaAccessors(root: ReturnType<typeof engine.parse>) {
	const second = root.statements()[1]!;
	if (!engine.is.functionItem(second)) throw new Error('expected a function');
	const statement = second.body().statements()[0];
	if (statement === undefined || !engine.is.letDeclaration(statement)) throw new Error('expected a let declaration');
	return statement;
}

function viaQuery(root: ReturnType<typeof engine.parse>) {
	const found = Array.from(root.$query().$descendants).find((node) => engine.is.letDeclaration(node));
	if (found === undefined || !engine.is.letDeclaration(found)) throw new Error('expected a let declaration');
	return found;
}

function countingReads(root: object): number[] {
	const tree = treeOf(root);
	if (tree?.read === undefined) throw new Error('expected a live tree');
	const native = tree.read.bind(tree);
	const reads: number[] = [];
	tree.read = (index, depth) => (reads.push(index), native(index, depth));
	return reads;
}

describe.each([
	['a shallow read', 1],
	['a deep read', Infinity]
])('one node by address across routes, on %s', (_, depth) => {
	it('a query returns a node $equals the one the accessors return', () => {
		const root = engine.parse(SOURCE, { depth });
		expect(viaQuery(root).$equals(viaAccessors(root))).toBe(true);
	});

	it('query first, accessor second', () => {
		const root = engine.parse(SOURCE, { depth });
		const queried = viaQuery(root);
		expect(viaAccessors(root).$equals(queried)).toBe(true);
	});

	it('$equals across two queries', () => {
		const root = engine.parse(SOURCE, { depth });
		expect(viaQuery(root).$equals(viaQuery(root))).toBe(true);
	});

	it('includes compares by address', () => {
		const root = engine.parse(SOURCE, { depth });
		expect(root.$query().$descendants.includes(viaAccessors(root))).toBe(true);
	});
});

describe.each([
	['a let declaration', 'fn b() { let x = 1; let y = 2; }\n', engine.kinds.LetDeclaration],
	['a variant arm', 'fn b() { let r = 0..1; let s = 2..3; }\n', engine.kinds.RangeExpressionBounded]
] as const)('a descendants query over %s', (_, source, kind) => {
	it('reads only the matches, and no ancestor, each time it runs', () => {
		const root = objects.parse(source, { depth: 1 });
		const reads = countingReads(root);
		const first = Array.from(root.$query().$descendants.ofType(kind));
		expect(first.length).toBe(2);
		expect(reads.length).toBe(first.length);
		reads.length = 0;
		const again = Array.from(root.$query().$descendants.ofType(kind));
		expect(again.map((node, at) => node.$equals(first[at]))).toEqual([true, true]);
		expect(reads.length).toBe(first.length);
	});
});

describe.each([
	['a shallow read', 1],
	['a deep read', Infinity]
])('a write under a node a query reached, on %s', (_, depth) => {
	it('renders while no accessor chain from the root holds it', () => {
		const root = engine.parse(SOURCE, { depth });
		const fn = root.$query().$descendants.ofType(engine.kinds.FunctionItem).at(1);
		if (fn === undefined || !engine.is.functionItem(fn)) throw new Error('expected a function');
		const statement = fn.body().statements()[0];
		if (statement === undefined || !engine.is.letDeclaration(statement)) throw new Error('expected a let declaration');
		statement.$update((draft) => {
			draft.$trivia.with({ leading: [engine.build.lineComment(' x')] });
		});
		expect(root.$render()).toContain('// x\n');
	});

	it('is accepted and renders once the accessors from the root reach it', () => {
		const root = engine.parse(SOURCE, { depth });
		const fn = root.$query().$descendants.ofType(engine.kinds.FunctionItem).at(1);
		if (fn === undefined || !engine.is.functionItem(fn)) throw new Error('expected a function');
		const statement = fn.body().statements()[0];
		expect(viaAccessors(root).$equals(statement)).toBe(true);
		viaAccessors(root).$update((draft) => {
			draft.$trivia.with({ leading: [engine.build.lineComment(' x')] });
		});
		expect(root.$render()).toContain('// x\n');
	});
});

describe('a variant arm a query reached', () => {
	it('is $equals the node its accessor returns', () => {
		const root = objects.parse('fn b() { let r = 0..1; }\n', { depth: 1 });
		const reads = countingReads(root);
		const [arm] = root.$query().$descendants.ofType(objects.kinds.RangeExpressionBounded);
		expect(reads.length).toBe(1);
		const fn = root.statements()[0];
		if (fn === undefined || !objects.is.functionItem(fn)) throw new Error('expected a function');
		const statement = fn.body().statements()[0];
		if (statement === undefined || !objects.is.letDeclaration(statement)) throw new Error('expected a let declaration');
		expect(asNode(statement.value()).$equals(arm)).toBe(true);
	});
});

describe('an alias envelope and its content', () => {
	it('returns cached content without decoding its cell again', () => {
		const root = engine.parse('fn f() { |a| a; }\n', { depth: 1 });
		const access = root.$query().$descendants.ofType(engine.kinds.ClosureExpression).at(0);
		if (access === undefined || !engine.is.closureExpression(access)) throw new Error('expected a closure');
		const envelope = access.parameters()[0];
		if (envelope === undefined || !engine.is.closureParameter(envelope)) throw new Error('expected a closure parameter');
		const content = envelope.content();
		const words: unknown = Reflect.get(envelope, '$words');
		if (!(words instanceof Uint32Array)) throw new Error('expected record words');
		Reflect.set(envelope, '$words', new Proxy(words, {
			get(target, key) {
				if (key === 'subarray') return () => { throw new Error('cached content decoded again'); };
				const value: unknown = Reflect.get(target, key, target);
				return typeof value === 'function' ? value.bind(target) : value;
			}
		}));
		try {
			expect(envelope.content()).toBe(content);
		} finally {
			Reflect.set(envelope, '$words', words);
		}
	});
	it('are two objects, each the same through every route', () => {
		const root = engine.parse('fn f() { |a| a; }\n', { depth: 1 });
		const access = root.$query().$descendants.ofType(engine.kinds.ClosureExpression).at(0);
		if (access === undefined || !engine.is.closureExpression(access)) throw new Error('expected a closure');
		const envelope = access.parameters()[0];
		if (envelope === undefined || !engine.is.closureParameter(envelope)) throw new Error('expected a closure parameter');
		const content = envelope.content();
		expect(access.parameters()[0]).toBe(envelope);
		expect(envelope.content()).toBe(content);
		expect(content).not.toBe(envelope);
		expect(Array.from(root.$query().$descendants).find((node) => engine.is.closureParameter(node))?.$equals(envelope)).toBe(true);
	});
});

describe('ofType at an alias envelope', () => {
	it('selects the envelopes by their alias kind, the objects the accessors return', () => {
		const root = engine.parse('fn f() { |a| a; |c| c; }\n', { depth: 1 });
		const parameters = [...root.$query().$descendants.ofType(engine.kinds.ClosureExpression)].map((closure) => {
			if (!engine.is.closureExpression(closure)) throw new Error('expected a closure');
			return closure.parameters()[0];
		});
		expect(parameters.length).toBe(2);
		expect([...root.$query().$descendants.ofType(engine.kinds.ClosureParameter)].map((node, at) => node.$equals(parameters[at] as never))).toEqual([true, true]);
		const [first] = root.$query().$descendants.ofType(engine.kinds.ClosureParameter);
		expect(first?.$equals(parameters[0] as never)).toBe(true);
	});

	it('selects a field name by the identifier kind', () => {
		const root = engine.parse('fn f() { a.b; c.d; }\n', { depth: 1 });
		const identifiers = [...root.$query().$descendants.ofType(engine.kinds.Identifier)];
		expect(identifiers.map((node) => (node as { $text(): string }).$text())).toEqual(['f', 'a', 'b', 'c', 'd']);
		expect(identifiers.every((node) => (node as { readonly $type: number }).$type === engine.kinds.Identifier)).toBe(true);
	});
});

const NESTED = 'fn a() { let p = 1; }\nfn b() { let q = 2; let r = 3; }\nfn c() { let s = 4; }\n';

type RootStatement = ReturnType<ReturnType<typeof engine.parse>['statements']>[number];

function letAt(fn: RootStatement | undefined, at: number) {
	if (fn === undefined || !engine.is.functionItem(fn)) throw new Error('expected a function');
	const statement = fn.body().statements()[at];
	if (statement === undefined || !engine.is.letDeclaration(statement)) throw new Error('expected a let declaration');
	return statement;
}

describe('the fold by range', () => {
	it.fails('a deep write replaces its own range, and leaves its ancestors, siblings and cousins as bytes', () => {
		const root = engine.parse(NESTED, { depth: 1 });
		const [, b] = root.statements();
		letAt(b, 0).$update((draft) => {
			draft.$trivia.with({ leading: [engine.build.lineComment(' q')] });
		});
		expect(root.$render()).toBe('fn a() { let p = 1; }\nfn b() { // q\n    let q = 2; let r = 3; }\nfn c() { let s = 4; }\n');
	});

	it('nested writes fold only untouched ranges', () => {
		const root = engine.parse(NESTED, { depth: 1 });
		letAt(root.statements()[0], 0).$update((draft) => {
			draft.$trivia.with({ leading: [engine.build.lineComment(' p')] });
		});
		letAt(root.statements()[1], 1).$update((draft) => {
			draft.$trivia.with({ trailing: [engine.build.lineComment(' r')] });
		});
		const out = root.$render();
		expect(out).toContain('// p\n');
		expect(out).toContain('let r = 3; // r\n');
		expect(out.endsWith('fn c() { let s = 4; }\n')).toBe(true);
	});

	it.fails('a built holder of an edited parsed child', () => {
		const root = engine.parse(NESTED, { depth: 1 });
		letAt(root.statements()[1], 0).$update((draft) => {
			draft.$trivia.with({ leading: [engine.build.lineComment(' q')] });
		});
		const built = engine.build.sourceFile({ statements: [root.statements()[1]!] });
		expect(built.$render()).toBe('fn b() { // q\n    let q = 2; let r = 3; }\n');
	});

	it('an untouched node folds after a write elsewhere', () => {
		const root = engine.parse(NESTED, { depth: 1 });
		letAt(root.statements()[0], 0).$update((draft) => {
			draft.$trivia.with({ leading: [engine.build.lineComment(' p')] });
		});
		const c = root.statements()[2];
		if (c === undefined || !engine.is.functionItem(c)) throw new Error('expected a function');
		expect(c.$render()).toBe('fn c() { let s = 4; }');
	});
});

interface Storage {
	readonly _statements: never[];
	readonly _item: never[];
	readonly _parameters: never;
	readonly _body: never;
}

function storageOf(node: object): Storage {
	return dataOf(node) as unknown as Storage;
}

describe('a built node over parsed storage', () => {
	it("reads a list item it stores as a node of its own, not $equals the parsed holder's", () => {
		const parsed = objects.parse(SOURCE, { depth: 1 });
		const built = objects.build.sourceFile({ statements: storageOf(parsed)._statements });
		const rendered = 'fn a() {}\n\nfn b() { let x = 1; }\n';
		expect(built.$render()).toBe(rendered);
		expect(asNode(built.statements()[0]).$equals(parsed.statements()[0])).toBe(false);
		expect(built.statements()).toBe(built.statements());
		expect(built.$render()).toBe(rendered);
	});

	it("reads a single slot it stores as a node of its own, not $equals the parsed holder's", () => {
		const parsed = objects.parse(SOURCE, { depth: 1 });
		const fn = parsed.statements()[1];
		if (fn === undefined || !objects.is.functionItem(fn)) throw new Error('expected a function');
		const stored = storageOf(fn);
		expect(isCoordinate(stored._body)).toBe(true);
		const built = objects.build.functionItem({ name: objects.build.identifier('c'), parameters: stored._parameters, body: stored._body });
		expect([built.body().$equals(fn.body()), built.body().$equals(built.body())]).toEqual([false, true]);
		expect(built.$render()).toBe('fn c() { let x = 1; }');
	});

	it('refuses a coordinate that lost its tree, and never returns it raw', () => {
		const parsed = objects.parse(SOURCE, { depth: 1 });
		const held = storageOf(parsed)._statements[0];
		expect(isCoordinate(held)).toBe(true);
		const copied = storageOf({ _statements: [JSON.parse(JSON.stringify(held))] })._statements;
		const built = objects.build.sourceFile({ statements: copied });
		expect(() => built.statements()[0]).toThrow(/does not hold that tree/);
	});

	it('reads a list through its accessor on every route: at, an index and iteration', () => {
		const root = objects.parse('type T = (Vec<A>, Vec<B>);\n', { depth: 1 });
		const item = root.statements()[0];
		if (item === undefined || !objects.is.typeItem(item)) throw new Error('expected a type item');
		const tuple = item.value();
		if (!objects.is.tupleType(tuple)) throw new Error('expected a tuple type');
		const parsed = tuple.$query().$descendants.ofType(objects.kinds.TupleTypeElements).at(0);
		if (parsed === undefined) throw new Error('expected a tuple type list');
		const [first, ...rest] = storageOf(parsed)._item;
		if (first === undefined) throw new Error('expected items');
		const built = objects.build.tupleTypeElements(first, ...rest);
		const items = built.items();
		expect(built.at(0)).toBe(items[0]);
		expect(built[1]).toBe(items[1]);
		expect([...built]).toEqual(items);
		expect([asNode(built.at(0)).$equals(items[0]), asNode(built.at(0)).$equals(parsed.items()[0])]).toEqual([true, false]);
	});

	it('is not reached by a later write inside a node whose coordinate it was given, as a holder built from the written node is', () => {
		const parsed = objects.parse(SOURCE, { depth: 1 });
		const built = objects.build.sourceFile({ statements: storageOf(parsed)._statements });
		letAt(parsed.statements()[1], 0).$update((draft) => {
			draft.$trivia.with({ leading: [objects.build.lineComment(' x')] });
		});
		expect(built.$render()).not.toContain('// x');
		expect(parsed.$render()).toContain('// x');
		expect(objects.build.sourceFile({ statements: [...parsed.statements()] }).$render()).toContain('// x');
	});

	it('is not reached by a later write on the node whose coordinate it was given', () => {
		const parsed = objects.parse(SOURCE, { depth: 1 });
		const built = objects.build.sourceFile({ statements: storageOf(parsed)._statements });
		const fn = parsed.statements()[1];
		if (fn === undefined || !objects.is.functionItem(fn)) throw new Error('expected a function');
		fn.$update((draft) => {
			draft.$trivia.with({ leading: [objects.build.lineComment(' own')] });
		});
		expect(built.$render()).not.toContain('// own');
		expect(objects.build.sourceFile({ statements: [...parsed.statements()] }).$render()).toContain('// own\n');
	});

	it('refuses after its engine is disposed, naming the tree', async () => {
		const scoped = await createEngine(rust, { nodeStorage: 'object' });
		const parsed = scoped.parse(SOURCE, { depth: 1 });
		const built = scoped.build.sourceFile({ statements: storageOf(parsed)._statements });
		scoped.dispose();
		expect(() => built.statements()[0]).toThrow(/tree \d+/);
	});
});

const arenas = await createEngine(rust, { nodeStorage: 'arena' });

describe.each([
	['object', objects],
	['arena', arenas]
] as const)('equality by address (%s storage)', (storage, rs) => {
	const parse = () => rs.parse(SOURCE, { depth: 1 });
	const statement = () => rs.build.expressionStatement.terminated(rs.build.awaitExpression(rs.build.identifier('futures')));

	it('a query result and an accessor read of one node are $equals, not necessarily ===', () => {
		const root = parse();
		const viaQuery = [...root.$query().$descendants.ofType(rs.kinds.FunctionItem)][0]!;
		const viaAccessor = asNode(root.statements()[0]);
		expect(viaQuery.$equals(viaAccessor)).toBe(true);
		expect(viaAccessor.$equals(viaQuery)).toBe(true);
		expect(viaQuery.$equals(root.statements()[1])).toBe(false);
	});

	it('a node of another tree, or no node, is not $equals', () => {
		const node = asNode(parse().statements()[0]);
		expect(node.$equals(parse().statements()[0])).toBe(false);
		expect(node.$equals(undefined)).toBe(false);
		expect(node.$equals({})).toBe(false);
		expect(node.$equals(node)).toBe(true);
	});

	it('a slot read twice through one holder is one object, parsed and built', () => {
		const root = parse();
		const fn = root.statements()[1];
		if (fn === undefined || !rs.is.functionItem(fn)) throw new Error('expected a function');
		expect(root.statements()[1]).toBe(fn);
		expect(fn.body()).toBe(fn.body());
		const built = rs.build.sourceFile({ statements: [statement()] });
		expect(built.statements()[0]).toBe(built.statements()[0]);
	});

	it('a built child read through its root is $equals the node its builder returned', () => {
		const child = statement();
		const root = rs.build.sourceFile({ statements: [child] });
		const read = asNode(root.statements()[0]);
		expect(read.$equals(child)).toBe(true);
		expect(child.$equals(read)).toBe(true);
	});

	it('one built node given to two built roots is the first one\'s child, and the second holds a copy', () => {
		const child = statement();
		const first = asNode(rs.build.sourceFile({ statements: [child] }).statements()[0]);
		const second = asNode(rs.build.sourceFile({ statements: [child] }).statements()[0]);
		expect([first.$equals(child), child.$equals(first)]).toEqual([true, true]);
		expect([second.$equals(child), child.$equals(second), first.$equals(second)]).toEqual([false, false, false]);
		expect(first.$equals(statement())).toBe(false);
	});

	it('a plain object carrying a node address is not $equals the node', () => {
		const addressOf = (node: object) => {
			const { $tree, $type, $at, $_layout } = node as { $tree?: unknown; $type?: unknown; $at?: unknown; $_layout?: unknown };
			return { $tree, $type, $at, $_layout };
		};
		const built = rs.build.sourceFile({ statements: [statement()] });
		const parsed = asNode(parse().statements()[0]);
		expect(built.$equals(addressOf(built))).toBe(false);
		expect(parsed.$equals(addressOf(parsed))).toBe(false);
	});

	it('a leaf literal placed twice is two addresses, its two sites, and no view of it is $equals the literal', () => {
		const leaf = rs.build.identifier('futures');
		const holder = rs.build.awaitExpression(leaf);
		const first = asNode(holder.expression());
		const second = asNode(rs.build.awaitExpression(leaf).expression());
		const placedAgain = asNode(rs.build.awaitExpression(first as never).expression());
		expect(first.$equals(asNode(holder.expression()))).toBe(true);
		expect('$equals' in leaf).toBe(false);
		expect(first.$equals(leaf as never)).toBe(false);
		expect(first.$equals(second)).toBe(false);
		expect(placedAgain.$equals(first)).toBe(false);
	});

	it('an alias envelope and its own content are not $equals', () => {
		const root = rs.parse('fn f() { |a| a; }\n', { depth: 1 });
		const access = [...root.$query().$descendants.ofType(rs.kinds.ClosureExpression)][0];
		if (access === undefined || !rs.is.closureExpression(access)) throw new Error('expected a closure');
		const envelope = access.parameters()[0];
		if (envelope === undefined || !rs.is.closureParameter(envelope)) throw new Error('expected a closure parameter');
		const content = envelope.content();
		expect(envelope.$equals(content)).toBe(false);
		expect(asNode(content).$equals(envelope)).toBe(false);
		const queried = [...root.$query().$descendants].find((node) => rs.is.closureParameter(node));
		expect(asNode(queried).$equals(envelope)).toBe(true);
	});

	it('a $with draft of a parsed node is not $equals that node', () => {
		const fn = parse().statements()[1];
		if (fn === undefined || !rs.is.functionItem(fn)) throw new Error('expected a function');
		const draft = fn.$with.name(rs.build.identifier('z'));
		expect(draft.$equals(fn)).toBe(false);
		expect(fn.$equals(draft)).toBe(false);
	});

	it('a parsed root keeps its $errors with no registration', () => {
		expect(rs.parse('fn (\n').$errors.length).toBeGreaterThan(0);
		expect(parse().$errors).toEqual([]);
	});

	it('$query on a built node is undefined, and engine.query refuses it as today', () => {
		const built = rs.build.sourceFile({ statements: [statement()] });
		expect((built as { readonly $query?: unknown }).$query).toBeUndefined();
		expect(() => rs.query(built)).toThrow();
	});

	if (storage === 'arena') {
		it('$equals of a released node equals only itself, and asking never throws', () => {
			const child = statement();
			const root = rs.build.sourceFile({ statements: [child] });
			const read = asNode(root.statements()[0]);
			expect(read.$equals(child)).toBe(true);
			rs.release(root);
			rs.release(child);
			expect([read.$equals(read), read.$equals(child), read.$equals(root)]).toEqual([true, false, false]);
			const tree = parse();
			const viaQuery = [...tree.$query().$descendants.ofType(rs.kinds.FunctionItem)][0]!;
			const viaAccessor = tree.statements()[0]!;
			expect(viaQuery.$equals(viaAccessor)).toBe(true);
			dispose(tree);
			expect([viaQuery.$equals(viaQuery), viaQuery.$equals(viaAccessor)]).toEqual([true, false]);
		});
	}

	it(storage === 'arena' ? 'a render through a view after its tree is released refuses' : 'a read after its tree is disposed works', () => {
		const root = parse();
		const fn = root.statements()[1];
		if (fn === undefined || !rs.is.functionItem(fn)) throw new Error('expected a function');
		dispose(root);
		if (storage === 'arena') expect(() => fn.$render()).toThrow(/released/);
		else expect(fn.body().$render()).toContain('let x = 1;');
	});
});

describe('a view only a query reached', () => {
	it('is collected while its tree lives, every later route is $equals it, a dropped tree keeps no view, and a released root keeps no child', () => {
		const fixture = fileURLToPath(new URL('../../common/tests/fixtures/view-collect.mts', import.meta.url));
		const out = execFileSync(process.execPath, ['--expose-gc', '--import', 'tsx', fixture], {
			cwd: fileURLToPath(new URL('..', import.meta.url)),
			encoding: 'utf8',
			env: { ...process.env, SITTIR_BACKEND: 'native' }
		});
		const each = { queryViewCollected: true, equalAfter: true, droppedTreeViewsCollected: true };
		expect(JSON.parse(out.trim().split('\n').at(-1) ?? '')).toEqual({ object: each, arena: { ...each, releasedRootKeepsNoChild: true } });
	}, 120_000);
});
