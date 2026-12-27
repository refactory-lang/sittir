import { describe, expect, it } from 'vitest';
import csharp from '../../csharp/src/index.ts';
import go from '../../go/src/index.ts';
import java from '../../java/src/index.ts';
import python from '../../python/src/index.ts';
import rust from '../../rust/src/index.ts';
import typescript from '../../typescript/src/index.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const GRAMMARS: Readonly<Record<string, any>> = { csharp, go, java, python, rust, typescript };

const itemsOf = (value: any): readonly unknown[] => (Array.isArray(value) ? value : [value]);

type Found = Disposable & { readonly engine: any; readonly root: any; readonly node: any };
type Case = readonly [what: string, grammar: string, source: string, kind: string, slot: string, printed: string];

const LISTS: readonly Case[] = [
	['python type arguments', 'python', 'x: dict[\n    str,  # the key\n    int,\n] = {}\n', 'GenericType', 'typeParameter', 'dict[\n    str,  # the key\n    int,\n]'],
	['python with items', 'python', 'with (open(a) as b,  # first\n      open(c) as d):\n    pass\n', 'WithClauseParenthesized', 'withItems', '(open(a) as b,  # first\n      open(c) as d)'],
	['typescript decorators', 'typescript', '@foo /* note */ class A {}\n', 'ClassDeclaration', 'attributes', '@foo /* note */ class A {}'],
	['csharp collection elements', 'csharp', 'int[] x = [1, /* two */ 2, 3];\n', 'CollectionExpression', 'collectionElements', '[1, /* two */ 2, 3]'],
	['rust attributes', 'rust', 'enum E {\n    // first\n    #[a]\n    B,\n}\n', 'AttributedEnumVariant', 'attributeItems', '// first\n#[a]\nB'],
	['a java type list', 'java', 'class B implements /* a */ A {}\n', 'ClassDeclaration', 'implements', 'class B implements /* a */ A {}'],
	['a java resource', 'java', 'class C { void m() { try (/* r */ A a = b) { } } }\n', 'TryWithResourcesStatement', 'resources', 'try (/* r */ A a = b) { }']
];

const HELD_LISTS: readonly Case[] = [
	['a rust where clause that ends with its separator', 'rust', 'fn f<D>()\nwhere\n    D: A,\n{}\n', 'FunctionItem', 'whereClause', 'fn f<D>()\nwhere\n    D: A,\n{}'],
	['a rust where clause with a comment after it', 'rust', 'type Foo<T> where T: Copy/* 1 */ = Box<T>;\n', 'TypeItem', 'whereClause', 'type Foo<T> where T: Copy/* 1 */ = Box<T>;'],
	['a csharp initializer with a comment before it', 'csharp', 'var x = new A /* 1 */ { a = 1, b = 2 };\n', 'ObjectCreationExpression', 'initializer', 'new A /* 1 */ { a = 1, b = 2 }']
];

type Nested = readonly [what: string, grammar: string, source: string, kind: string, slot: string, items: (node: any) => readonly unknown[], other: string];

const NESTED: readonly Nested[] = [
	['a java catch body', 'java', 'class C { void m() { try { } catch (E e) { { x(); } } } void n() { y(); } }\n', 'CatchClause', 'body', (node) => node.body(), 'Block'],
	['a csharp checked block', 'csharp', 'class C { void M() { checked { { X(); } } } void N() { Y(); } }\n', 'CheckedStatement', 'block', (node) => node.block(), 'Block'],
	['a typescript function body', 'typescript', 'function f() { { x(); } }\nfunction g() { y(); }\n', 'FunctionDeclaration', 'body', (node) => node.body().statements(), 'StatementBlock'],
	['a rust use list', 'rust', 'use a::{{x, b}};\nuse c::{d};\n', 'ScopedUseList', 'list', (node) => node.list(), 'UseList'],
	['a java condition', 'java', 'class C { void m() { if ((x)) y(); while (z) y(); } }\n', 'IfStatement', 'condition', (node) => [node.condition()], 'ParenthesizedExpression'],
	["go: a keyed element's value", 'go', 'package p\n\nvar a = map[string][]int{"k": {x}}\nvar b = []int{y}\n', 'KeyedElement', 'value', (node) => node.value().elements(), 'LiteralElement'],
	["go: a keyed element's key", 'go', 'package p\n\nvar a = map[[1]int]string{{x}: "v"}\nvar b = []int{y}\n', 'KeyedElement', 'key', (node) => node.key().elements(), 'LiteralElement'],
	['typescript: an if condition', 'typescript', 'if ((x)) y();\nwhile (z) y();\n', 'IfStatement', 'condition', (node) => [node.condition()], 'ParenthesizedExpression'],
	['typescript: a while condition', 'typescript', 'while ((x)) y();\nif (z) y();\n', 'WhileStatement', 'condition', (node) => [node.condition()], 'ParenthesizedExpression'],
	['typescript: a do condition', 'typescript', 'do y(); while ((x));\nif (z) y();\n', 'DoStatement', 'condition', (node) => [node.condition()], 'ParenthesizedExpression'],
	['typescript: a switch value', 'typescript', 'switch ((x)) {}\nif (z) y();\n', 'SwitchStatement', 'value', (node) => [node.value()], 'ParenthesizedExpression'],
	['typescript: a with object', 'typescript', 'with ((x)) y();\nif (z) y();\n', 'WithStatement', 'object', (node) => [node.object()], 'ParenthesizedExpression']
];

const unspaced = (value: unknown): string => String(value).replace(/\s+/g, '');

describe.each(['object', 'arena'] as const)('a list set from the items it gave, in %s storage', (nodeStorage) => {
	const find = async (grammar: string, source: string, kind: string, api: 'default' | 'strict' = 'default'): Promise<Found> => {
		const lang = GRAMMARS[grammar];
		const engine = await lang.createEngine({ nodeStorage, api });
		const root = engine.parse(source);
		return { engine, root, node: root.$query().$descendants.ofType(lang.kinds[kind]).at(0), [Symbol.dispose]: () => engine.dispose() };
	};

	describe.each(LISTS)('%s', (_, grammar, source, kind, slot, printed) => {
		it('keeps the comments beside them through its setter', async () => {
			using found = await find(grammar, source, kind);
			const { node } = found;
			expect(String(node.$with[slot](...itemsOf(node[slot]())))).toBe(printed);
		});

		it('keeps them through a draft given the items read before it', async () => {
			using found = await find(grammar, source, kind);
			const { node } = found;
			const items = node[slot]();
			expect(String(node.$withEdits((draft: any) => void (draft[slot] = items)))).toBe(printed);
		});

		it('keeps them through a draft given its own', async () => {
			using found = await find(grammar, source, kind);
			const { node } = found;
			expect(String(node.$withEdits((draft: any) => void (draft[slot] = Array.isArray(draft[slot]) ? [...draft[slot]] : draft[slot])))).toBe(printed);
		});
	});

	describe.each(HELD_LISTS)('%s', (_, grammar, source, kind, slot, printed) => {
		it('is edited in place by the setter of the slot that holds it', async () => {
			using found = await find(grammar, source, kind);
			const { node } = found;
			expect(String(node.$with[slot](...node[slot]()))).toBe(printed);
			expect(String(node.$with[slot]([...node[slot]()]))).toBe(printed);
		});

		it('is edited in place by a draft', async () => {
			using found = await find(grammar, source, kind);
			const { node } = found;
			expect(String(node.$withEdits((draft: any) => void (draft[slot] = [...node[slot]()])))).toBe(printed);
		});
	});

	describe.each(NESTED)('%s that holds one of its own kind', (_, grammar, source, kind, slot, items, other) => {
		it.each(['default', 'strict'] as const)('takes the one it holds as its item, in the %s api', async (api) => {
			using found = await find(grammar, source, kind, api);
			const { node } = found;
			expect(unspaced(node.$with[slot](...items(node)))).toBe(unspaced(node));
		});

		it.each(['default', 'strict'] as const)('takes another as the whole of it, in the %s api', async (api) => {
			using found = await find(grammar, source, kind, api);
			const { engine, root, node } = found;
			const whole = root.$query().$descendants.ofType(GRAMMARS[grammar].kinds[other]).at(-1);
			const made = unspaced(node.$with[slot](whole));
			expect(made).toContain(unspaced(whole));
			expect(made).not.toContain('x');
			expect(unspaced(node.$with[slot](engine.parse(source).$query().$descendants.ofType(GRAMMARS[grammar].kinds[other]).at(-1)))).toBe(made);
		});
	});

	const TYPES = 'x: dict[\n    str,\n    # the key\n    int,\n    float,\n] = {}\n';
	const types = async (): Promise<Found> => find('python', TYPES, 'GenericType');
	const EDITORS: Readonly<Record<string, (node: any, items: readonly unknown[]) => unknown>> = {
		setter: (node, items) => node.$with.typeParameter(...items),
		draft: (node, items) => node.$withEdits((draft: any) => void (draft.typeParameter = items))
	};

	describe.each(Object.keys(EDITORS))('by its %s', (editor) => {
		const set = EDITORS[editor]!;

		it('takes each comment along with its item in another order, and drops it with its item', async () => {
			using found = await types();
			const { node } = found;
			const [str, int, float] = node.typeParameter();
			expect(String(set(node, [int, float, str]))).toBe('dict[\n    # the key\n    int,\n    float,\n    str,\n]');
			expect(String(set(node, [str, float]))).toBe('dict[\n    str,\n    float,\n]');
			expect(String(set(node, [int]))).toBe('dict[\n    # the key\n    int,\n]');
		});

		it('gives an item it is given twice its comment once', async () => {
			using found = await types();
			const { node } = found;
			const [str, int] = node.typeParameter();
			expect(String(set(node, [str, int, int]))).toBe('dict[\n    str,\n    # the key\n    int,\n    int,\n]');
		});

		it('knows its items by another view of them', async () => {
			using found = await types();
			const { root, node } = found;
			const hit = [...root.$query().$descendants].find((found: any) => found.$type === python.kinds.Identifier && String(found) === 'int');
			expect(hit).not.toBe(node.typeParameter()[1]);
			expect(String(set(node, [node.typeParameter()[0], hit]))).toBe('dict[\n    str,\n    # the key\n    int,\n]');
		});

		it('wraps an item it did not give, one that reads the same included', async () => {
			using found = await types();
			const { engine, node } = found;
			const [str, int] = node.typeParameter();
			expect(String(set(node, [engine.build.identifier('bytes'), str, int]))).toBe('dict[\n    bytes, str,\n    # the key\n    int,\n]');
			expect(String(set(node, [str, engine.build.identifier('int')]))).toBe('dict[\n    str,\n    int,\n]');
		});

		it('keeps the comment beside an item of an edited list', async () => {
			using found = await types();
			const { node } = found;
			const once = set(node, node.typeParameter()) as any;
			expect(String(set(once, once.typeParameter()))).toBe('dict[\n    str,\n    # the key\n    int,\n    float,\n]');
		});
	});

	it.each(Object.keys(EDITORS))('takes the items of another file as they are, by its %s', async (editor) => {
		using found = await types();
		const other = found.engine.parse(TYPES.replace('str', 'foo').replace('int', 'bar').replace('float', 'baz')).$query().$descendants.ofType(python.kinds.GenericType).at(0);
		expect(String(EDITORS[editor]!(found.node, other.typeParameter()))).toBe('dict[\n    foo,\n    bar,\n    baz,\n]');
	});

	it.each(Object.keys(EDITORS))('never keeps its own items for those of another engine, by its %s', async (editor) => {
		using found = await types();
		using other = await find('python', TYPES.replace('str', 'foo').replace('int', 'bar').replace('float', 'baz'), 'GenericType');
		const made = (): string => String(EDITORS[editor]!(found.node, other.node.typeParameter()));
		if (nodeStorage === 'object') expect(made()).toBe('dict[\n    foo,\n    bar,\n    baz,\n]');
		else expect(made).toThrow('another engine');
	});

	it('leaves a wrapper given its own content as it was written', async () => {
		using found = await find('typescript', 'let f: new<T>( p,   q ) => R;\n', 'ConstructorType');
		const { node } = found;
		const own = node.parameters();
		expect(String(node.$with.parameters(own))).toBe('new<T>( p,   q ) => R');
		expect(String(node.$withEdits((draft: any) => void (draft.parameters = own)))).toBe('new<T>( p,   q ) => R');
		expect(String(node.$with.parameters(...own))).toBe('new<T>( p,   q ) => R');
	});

	it('leaves the node it was read from as it was', async () => {
		using found = await types();
		const { node } = found;
		const before = String(node);
		node.$with.typeParameter(...node.typeParameter());
		expect(String(node)).toBe(before);
	});

	it('keeps the parentheses of a condition that is itself in parentheses', async () => {
		using found = await find('java', 'class C { void m() { if /* c */ ((x)) y(); } }\n', 'IfStatement');
		const { node } = found;
		const printed = 'if /* c */ ((x)) y();';
		expect(String(node.$with.condition(node.condition()))).toBe(printed);
		expect(String(node.$withEdits((draft: any) => void (draft.condition = node.condition())))).toBe(printed);
		const assignsItsOwn = (draft: any): void => {
			const held = draft.condition;
			draft.condition = held;
		};
		expect(String(node.$withEdits(assignsItsOwn))).toBe(printed);
	});

	describe('by iterating it', () => {
		const call = async (args: string): Promise<Found> => find('rust', `fn f() { g(${args}); }\n`, 'ArgumentsElements');

		it('keeps the comment beside a keyword, which it gives as a number', async () => {
			using found = await call('true /* c */, x /* d */');
			const { node } = found;
			expect(typeof [...node][0]).toBe('number');
			expect(String(node.$with.items(...node))).toBe('true /* c */, x /* d */');
		});

		it('finds a keyword among its equals by their order', async () => {
			using found = await call('true /* 1 */, x, true /* 2 */');
			const { node } = found;
			const [one, x, two] = [...node];
			expect(String(node.$with.items(one, two))).toBe('true /* 1 */, true /* 2 */');
			expect(String(node.$with.items(x, two))).toBe('x, true /* 2 */');
		});

		it('finds a keyword by the item before it, given in its wrapper', async () => {
			using found = await call('true /* 1 */, x, true /* 2 */');
			const { node } = found;
			const [, x, two] = [...node];
			const [first, whole] = node.items();
			expect(whole).not.toBe(x);
			expect(String(node.$with.items(whole, two))).toBe('x, true /* 2 */');
			expect(String(node.$with.items(first, two))).toBe('true /* 1 */, true /* 2 */');
			expect(String(node.$with.items(two, first))).toBe('true /* 2 */, true /* 1 */');
		});

		it('finds a keyword by the item before it, edited', async () => {
			using found = await call('true /* 1 */, x.y /* 2 */, true /* 3 */');
			const { node } = found;
			const [one, x, two] = [...node];
			const edited = x.$with.property('z');
			expect(String(node.$with.items(edited, two))).toBe('x.z /* 2 */, true /* 3 */');
			expect(String(node.$with.items(edited, x, two))).toBe('x.z /* 2 */, x.y /* 2 */, true /* 3 */');
			expect(String(node.$with.items(one, edited, two))).toBe('true /* 1 */, x.z /* 2 */, true /* 3 */');
			const [, whole] = node.items();
			expect(String(node.$with.items(whole.$with.expression(edited), two))).toBe('x.z /* 2 */, true /* 3 */');
		});

		it('knows an edited item the list holds, and tells it from what it was before', async () => {
			using found = await call('true /* 1 */, x.y /* 2 */, true /* 3 */');
			const { node } = found;
			const [one, x, two] = [...node];
			const [, whole] = node.items();
			const once = node.$with.items(one, whole.$with.expression(x.$with.property('z')), two);
			const [, edited, last] = [...once];
			expect(String(once.$with.items(...once))).toBe('true /* 1 */, x.z /* 2 */, true /* 3 */');
			expect(String(once.$with.items(edited, last))).toBe('x.z /* 2 */, true /* 3 */');
			expect(String(once.$with.items(edited.$with.property('w'), last))).toBe('x.w /* 2 */, true /* 3 */');
			expect(String(once.$with.items(one, x, last))).toBe('true /* 1 */, x.y /* 2 */, true /* 3 */');
			expect(String(once.$with.items(x, edited, last))).toBe('x.y /* 2 */, x.z /* 2 */, true /* 3 */');
		});

		const list = async (args: string): Promise<Found> => find('rust', `fn f() { g(${args}); }\n`, 'Arguments');
		const GIVEN: Readonly<Record<string, readonly [args: string, given: (items: readonly any[], build: any) => readonly unknown[], printed: string]>> = {
			'as they were': ['true /* 1 */, x /* 2 */', (items) => items, '(true /* 1 */, x /* 2 */)'],
			'as they were, a blank line between them': ['true,\n\n  b', (items) => items, '(true,\n\n  b)'],
			'with two equal keywords last': ['true /* 1 */, true /* 2 */, x', ([one, two, x]) => [x, one, two], '(x, true /* 1 */, true /* 2 */)'],
			'without one': ['true /* 1 */, x /* 2 */, y /* 3 */', ([one, , y]) => [one, y], '(true /* 1 */, y /* 3 */)'],
			'with a new one between them': ['true /* 1 */, x /* 2 */, y /* 3 */', ([one, x, y], build) => [one, build.identifier('z'), x, y], '(true /* 1 */, z, x /* 2 */, y /* 3 */)'],
			'with another in place of one': ['true /* 1 */, x /* 2 */, y /* 3 */', ([one, , y], build) => [one, build.identifier('z'), y], '(true /* 1 */, z, y /* 3 */)'],
			'with a new one before the later of two equal keywords': ['true /* 1 */, x, true /* 2 */', ([, x, two], build) => [x, build.identifier('z'), two], '(x, z, true /* 2 */)'],
			reversed: ['true /* 1 */, x /* 2 */, y /* 3 */', (items) => [...items].reverse(), '(y /* 3 */, x /* 2 */, true /* 1 */)']
		};

		it.each(Object.keys(GIVEN))('keeps each comment beside its item, given %s, through the list and what holds it', async (how) => {
			const [args, given, printed] = GIVEN[how]!;
			using found = await list(args);
			const { engine, root, node } = found;
			const items = root.$query().$descendants.ofType(rust.kinds.ArgumentsElements).at(0);
			for (const own of [[...items], items.items(), node.elements()]) {
				const values = given(own, engine.build);
				expect(`(${String(items.$with.items(...values))})`).toBe(printed);
				expect(String(node.$with.elements(...values))).toBe(printed);
				expect(String(node.$withEdits((draft: any) => void (draft.elements = values)))).toBe(printed);
			}
		});

		it('finds a keyword its list holds without a wrapper by the item before it', async () => {
			using found = await find('typescript', '[true /* 1 */, x.y, true /* 2 */];\n', 'Array');
			const { engine, node } = found;
			const [, x, two] = node.elements();
			expect(String(node.$with.elements([x, two]))).toBe('[x.y, true /* 2 */]');
			expect(String(node.$with.elements([x, engine.build.identifier('z'), two]))).toBe('[x.y, z, true /* 2 */]');
			const edited = x.$with.property('z');
			expect(String(node.$with.elements([edited, two]))).toBe('[x.z, true /* 2 */]');
			expect(String(node.$with.elements([edited, two, x]))).toBe('[x.z, true /* 1 */, x.y]');
			const once = node.$with.elements([edited, two]);
			expect(String(once.$with.elements([engine.build.identifier('w'), ...once.elements()]))).toBe('[w, x.z, true /* 2 */]');
		});

		it.each(['x', 'x.y'])('finds a keyword by the item %s before it, in a parsed list and in a built one', async (item) => {
			using found = await find('typescript', `[true /* 1 */, ${item}, true /* 2 */];\n`, 'Array');
			const { engine, node } = found;
			const built = node.$with.elements([...node.elements(), engine.build.identifier('z')]);
			for (const list of [node, built]) {
				const [, kept, two] = list.elements();
				expect(String(list.$with.elements([kept, two]))).toBe(`[${item}, true /* 2 */]`);
			}
		});

		describe('with items dropped, moved, edited and put in at random', () => {
			const call = (items: string): string => `fn f() { g(${items}); }\n`;
			const array = (items: string): string => `[${items}];\n`;
			const itemsOf = (node: any): readonly any[] => [...node];
			const elementsOf = (node: any): readonly any[] => node.elements();
			const assigned = (node: any, items: readonly unknown[]): unknown => node.$withEdits((draft: any) => void (draft.elements = items));
			const updated = (root: any, change: (draft: any) => void): unknown => (root.$update(change), root);
			const LISTS = {
				'a list with wrappers': ['rust', call, 'ArgumentsElements', itemsOf, (node: any, items: readonly unknown[]) => node.$with.items(...items)],
				'a list with wrappers, set in a draft,': ['rust', call, 'Arguments', itemsOf, assigned],
				'a list with wrappers, set in an update of its file,': ['rust', call, 'Arguments', itemsOf, (_: any, items: readonly unknown[], root: any) => updated(root, ({ statements: [fn] }) => void (fn.body.statements[0].content.expression.arguments = items))],
				'a list without': ['typescript', array, 'Array', elementsOf, (node: any, items: readonly unknown[]) => node.$with.elements(items)],
				'a list without, set in a draft,': ['typescript', array, 'Array', elementsOf, assigned],
				'a list without, set in an update of its file,': ['typescript', array, 'Array', elementsOf, (_: any, items: readonly unknown[], root: any) => updated(root, ({ statements: [statement] }) => void (statement.expression.elements = items))]
			} as const;
			const notesOf = (list: string): readonly string[] => list.split(',').map((item) => /\/\* (\d+) \*\//.exec(item)?.[1] ?? '');

			it.each(Object.entries(LISTS))('%s gives a keyword its own comment wherever what is around it tells which it is', async (_, [grammar, source, kind, read, write]) => {
				const lang = GRAMMARS[grammar];
				const engine = await lang.createEngine({ nodeStorage });
				let seed = 7;
				const below = (count: number): number => {
					seed = (seed + 0x6d2b79f5) | 0;
					const mixed = Math.imul(seed ^ (seed >>> 15), seed | 1);
					const spread = (mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)) ^ mixed;
					return ((spread ^ (spread >>> 14)) >>> 0) % count;
				};
				const wrong: string[] = [];
				for (let run = 0; run < 300; run++) {
					const texts = Array.from({ length: 1 + below(6) }, (_, at) => (below(3) > 0 ? ['true', 'false'][below(2)]! : [`x.p${at}`, `y${at}`][below(2)]!));
					const isNode = (at: number): boolean => /^[xy]/.test(texts[at]!);
					const from: (number | undefined)[] = texts.map((_, at) => [below(3) === 0 ? below(9) : at, at] as const).filter(() => below(3) > 0).sort(([one], [other]) => one - other).map(([, at]) => at);
					for (let count = below(3); count > 0; count--) from.splice(below(from.length + 1), 0, undefined);
					if (from.length === 0) continue;
					const text = source(texts.map((item, at) => `${item} /* ${at} */`).join(', '));
					const root = engine.parse(text);
					const node = root.$query().$descendants.ofType(lang.kinds[kind]).at(0);
					const own = read(node);
					const given = from.map((at) => (at === undefined ? engine.build.identifier('z') : texts[at]!.startsWith('x') && below(4) === 0 ? own[at].$with.property('e') : own[at]));
					const made = String(write(node, given, root));
					const notes = notesOf(made);
					const nodeBefore = (at: number, isKept: (at: number) => boolean): number => (at < 0 || isKept(at) ? at : nodeBefore(at - 1, isKept));
					const runOf = (at: number): number | undefined => from[nodeBefore(at, (before) => from[before] !== undefined && isNode(from[before]))];
					const homeOf = (at: number): number | undefined => [nodeBefore(at, (before) => isNode(before) && from.includes(before))].find((before) => before >= 0);
					const right = from.every((at, place) => {
						if (at === undefined || isNode(at)) return notes[place] === (at === undefined ? '' : String(at));
						const held = texts.flatMap((item, other) => (item === texts[at] && homeOf(other) === homeOf(at) ? [other] : []));
						const kept = from.flatMap((other, there) => (other !== undefined && texts[other] === texts[at] && runOf(there) === runOf(place) ? [other] : []));
						return runOf(place) === homeOf(at) && String(held) === String(kept) ? notes[place] === String(at) : texts[Number(notes[place])] === texts[at];
					});
					if (!right || new Set(notes.filter(Boolean)).size !== notes.filter(Boolean).length) wrong.push(`${text.trim()} set to items ${from.map((at) => at ?? 'new')} is ${made.trim()}`);
				}
				engine.dispose();
				expect(wrong).toEqual([]);
			});
		});

		it('leaves out an attribute that was left out of the item', async () => {
			using found = await call('#[a] x, y');
			const { node } = found;
			const bare = node.items().map((item: any) => item.expression());
			expect(String(node.$with.items(...bare))).toBe('x, y');
			expect(String(node.$with.items(...node))).toBe('#[a] x, y');
		});
	});
});
