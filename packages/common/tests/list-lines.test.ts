import { createRequire } from 'node:module';
import { afterAll, describe, expect, it } from 'vitest';
import csharp from '../../csharp/src/index.ts';
import python from '../../python/src/index.ts';
import rust from '../../rust/src/index.ts';
import typescript from '../../typescript/src/index.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const GRAMMARS: Readonly<Record<string, any>> = { csharp, python, rust, typescript };

type Make = () => unknown;
type Edit = readonly [set: (items: readonly any[], make: Make) => readonly unknown[], draft: (items: any, make: Make) => void];

const EDITS = {
	'one put before the last': [([a, b, c], make) => [a, b, make(), c], (items, make) => void items.splice(2, 0, make())],
	'one put first': [(items, make) => [make(), ...items], (items, make) => void items.unshift(make())],
	'one put last': [(items, make) => [...items, make()], (items, make) => void items.push(make())],
	'the first taken out': [([, ...items]) => items, (items) => void items.shift()],
	'the second taken out': [([a, , c]) => [a, c], (items) => void items.splice(1, 1)],
	'the last taken out': [([a, b]) => [a, b], (items) => void items.pop()],
	'two put for the second': [([a, , c], make) => [a, make(), make(), c], (items, make) => void items.splice(1, 1, make(), make())],
	'one put for the first two': [([, , c], make) => [make(), c], (items, make) => void items.splice(0, 2, make())],
	'the order turned round': [([a, b, c]) => [c, b, a], (items) => void items.reverse()],
	'the last put first and one put last': [
		([a, b, c], make) => [c, a, b, make()],
		(items, make) => {
			items.unshift(items.pop());
			items.push(make());
		}
	],
	'all taken out': [() => [], (items) => void items.splice(0)]
} as const satisfies Record<string, Edit>;

type Prints = Readonly<Partial<Record<keyof typeof EDITS, string>>>;
type List = {
	readonly grammar: string;
	readonly source: string;
	readonly slot: string;
	readonly at?: (root: any) => any;
	readonly make: (build: any) => unknown;
	readonly prints: Prints;
};

const array = (source: string, prints: Prints): List => ({ grammar: 'rust', source: `const A: T = ${source};\n`, slot: 'elements', at: (root) => root.statements()[0].value(), make: (build) => build.integerLiteral('9'), prints });
const bodyOf = (root: any): any => root.statements()[0].body();
const call = (build: any): unknown => build.expressionStatement(build.callExpression({ function: build.identifier('n'), arguments: build.arguments() }));

const LISTS: Readonly<Record<string, List>> = {
	'on lines of their own': array('[\n    1,\n    2,\n    3,\n]', {
		'one put before the last': '[\n    1,\n    2, 9,\n    3,\n]',
		'one put first': '[\n    9, 1,\n    2,\n    3,\n]',
		'one put last': '[\n    1,\n    2,\n    3, 9,\n]',
		'the first taken out': '[\n    2,\n    3,\n]',
		'the second taken out': '[\n    1,\n    3,\n]',
		'the last taken out': '[\n    1,\n    2,\n]',
		'two put for the second': '[\n    1,\n    9, 9,\n    3,\n]',
		'one put for the first two': '[\n    9,\n    3,\n]',
		'the order turned round': '[\n    3,\n    2,\n    1,\n]',
		'the last put first and one put last': '[\n    3, 1,\n    2,\n    9,\n]',
		'all taken out': '[]'
	}),
	'without a last comma': array('[\n    1,\n    2,\n    3\n]', {
		'one put before the last': '[\n    1,\n    2, 9,\n    3\n]',
		'one put last': '[\n    1,\n    2,\n    3, 9\n]',
		'the last taken out': '[\n    1,\n    2\n]',
		'the order turned round': '[\n    3,\n    2,\n    1\n]'
	}),
	'on one line, unevenly spaced': array('[1,  2, 3]', {
		'one put before the last': '[1,  2, 9, 3]',
		'one put first': '[9, 1,  2, 3]',
		'one put last': '[1,  2, 3, 9]',
		'the first taken out': '[2, 3]',
		'the second taken out': '[1, 3]',
		'the last taken out': '[1,  2]'
	}),
	'with a comment after each': array('[\n    1, // one\n    2, // two\n    3, // three\n]', {
		'one put before the last': '[\n    1, // one\n    2, 9, // two\n    3, // three\n]',
		'one put first': '[\n    9, 1, // one\n    2, // two\n    3, // three\n]',
		'one put last': '[\n    1, // one\n    2, // two\n    3, 9, // three\n]',
		'the second taken out': '[\n    1, // two\n    3, // three\n]',
		'the last taken out': '[\n    1, // one\n    2, // three\n]'
	}),
	'with a comment before each': array('[\n    // one\n    1,\n    // two\n    2,\n    // three\n    3,\n]', {
		'one put before the last': '[\n    // one\n    1,\n    // two\n    2, 9,\n    // three\n    3,\n]',
		'one put first': '[\n    9, // one\n    1,\n    // two\n    2,\n    // three\n    3,\n]',
		'the second taken out': '[\n    // one\n    1,\n    // three\n    3,\n]',
		'the order turned round': '[\n    // three\n    3,\n    // two\n    2,\n    // one\n    1,\n]'
	}),
	'with blank lines between them': array('[\n    1,\n\n    2,\n\n    3,\n]', {
		'one put before the last': '[\n    1,\n\n    2,\n\n    9,\n    3,\n]',
		'the second taken out': '[\n    1,\n\n    3,\n]',
		'the last taken out': '[\n    1,\n\n    2,\n]',
		'two put for the second': '[\n    1,\n\n    9, 9,\n\n    3,\n]',
		'the order turned round': '[\n    3,\n    2,\n\n    1,\n]',
		'the last put first and one put last': '[\n    3, 1,\n\n    2,\n\n    9,\n]'
	}),
	'that are statements of a block': {
		grammar: 'rust',
		source: 'fn f() {\n    a();\n\n    b();\n    c();\n}\n',
		slot: 'statements',
		at: bodyOf,
		make: call,
		prints: {
			'one put before the last': '{\n    a();\n\n    b();\n    n();\n    c();\n}',
			'one put first': '{\n    n();\n    a();\n\n    b();\n    c();\n}',
			'one put last': '{\n    a();\n\n    b();\n    c();\n    n();\n}',
			'one put for the first two': '{\n    n();\n    c();\n}',
			'two put for the second': '{\n    a();\n\n    n();\n    n();\n    c();\n}',
			'the first taken out': '{\n    b();\n    c();\n}',
			'the second taken out': '{\n    a();\n\n    c();\n}',
			'the last taken out': '{\n    a();\n\n    b();\n}',
			'the order turned round': '{\n    c();\n    b();\n    a();\n}',
			'all taken out': '{}'
		}
	},
	'that are statements on one line': {
		grammar: 'rust',
		source: 'fn f() { a(); b(); c(); }\n',
		slot: 'statements',
		at: bodyOf,
		make: call,
		prints: {
			'one put before the last': '{\n    a();\n    b();\n    n();\n    c();\n}',
			'one put first': '{\n    n();\n    a();\n    b();\n    c();\n}',
			'the second taken out': '{ a(); c(); }',
			'one put for the first two': '{ n(); c(); }',
			'the order turned round': '{ c(); b(); a(); }'
		}
	},
	'that are statements partly on lines': {
		grammar: 'rust',
		source: 'fn f() { a(); b();\n    c(); }\n',
		slot: 'statements',
		at: bodyOf,
		make: call,
		prints: {
			'one put before the last': '{ a(); b();\n    n();\n    c(); }',
			'one put last': '{ a(); b();\n    c();\n    n(); }',
			'the second taken out': '{ a();\n    c(); }'
		}
	},
	'that are fields on one line': {
		grammar: 'rust',
		source: 'struct  S { a: A,  b: B,  c: C }\n',
		slot: 'body',
		at: (root) => root.statements()[0],
		make: (build) => build.fieldDeclaration({ name: 'n', type: 'N' }),
		prints: {
			'one put before the last': 'struct  S {\n    a: A,\n    b: B,\n    n: N,\n    c: C\n}',
			'one put last': 'struct  S {\n    a: A,\n    b: B,\n    c: C,\n    n: N\n}',
			'the second taken out': 'struct  S { a: A,  c: C }',
			'the order turned round': 'struct  S { c: C,  b: B,  a: A }'
		}
	},
	'that are the fields of a value on one line': {
		grammar: 'typescript',
		source: 'x = { a: 1,  b: 2, c: 3 };\n',
		slot: 'properties',
		at: (root) => root.statements()[0].expression().right(),
		make: (build) => build.pair({ key: 'n', value: build.number('9') }),
		prints: {
			'one put before the last': '{ a: 1,  b: 2, n: 9, c: 3 }',
			'the second taken out': '{ a: 1, c: 3 }'
		}
	},
	'that are the items of a file': {
		grammar: 'rust',
		source: 'use a;\n\nfn b() {}\n\nfn c() {}\n',
		slot: 'statements',
		make: (build) => build.functionItem({ name: 'n', parameters: build.parameters(), body: build.block() }),
		prints: {
			'one put before the last': 'use a;\n\nfn b() {}\n\nfn n() {}\n\nfn c() {}\n',
			'one put first': 'fn n() {}\n\nuse a;\n\nfn b() {}\n\nfn c() {}\n',
			'one put last': 'use a;\n\nfn b() {}\n\nfn c() {}\n\nfn n() {}\n',
			'the first taken out': 'fn b() {}\n\nfn c() {}\n',
			'the second taken out': 'use a;\n\nfn c() {}\n',
			'the last taken out': 'use a;\n\nfn b() {}\n',
			'the order turned round': 'fn c() {}\n\nfn b() {}\n\nuse a;\n'
		}
	},
	'that are the statements of a python file': {
		grammar: 'python',
		source: 'import a\ndef b():\n    pass\n\nc = 1\n',
		slot: 'statements',
		make: (build) => build.functionDefinition({ name: 'n', parameters: [], body: build.block(build.expressionStatement(build.identifier('q'))) }),
		prints: {
			'one put before the last': 'import a\ndef b():\n    pass\n\n\ndef n():\n    q\n\n\nc = 1\n',
			'one put first': 'def n():\n    q\n\n\nimport a\ndef b():\n    pass\n\nc = 1\n',
			'the second taken out': 'import a\nc = 1\n',
			'the order turned round': 'c = 1\ndef b():\n    pass\n\nimport a\n'
		}
	},
	'that are typescript arguments': {
		grammar: 'typescript',
		source: 'f(\n  a,\n  b,\n  c\n);\n',
		slot: 'arguments',
		at: (root) => root.statements()[0].expression(),
		make: (build) => build.identifier('n'),
		prints: {
			'one put before the last': 'f(\n  a,\n  b, n,\n  c\n)',
			'one put first': 'f(\n  n, a,\n  b,\n  c\n)',
			'the last taken out': 'f(\n  a,\n  b\n)',
			'all taken out': 'f()'
		}
	},
	'of a python list, one with a comment': {
		grammar: 'python',
		source: 'x = [\n    a,\n    b,  # two\n    c,\n]\n',
		slot: 'elements',
		at: (root) => root.$query().$descendants.ofType(python.kinds.List).at(0),
		make: (build) => build.identifier('n'),
		prints: {
			'one put before the last': '[\n    a,\n    b, n,  # two\n    c,\n]',
			'the second taken out': '[\n    a,  # two\n    c,\n]',
			'the last taken out': '[\n    a,\n    b,\n]'
		}
	}
};

describe.each(['object', 'arena'] as const)('items of an edited list, in %s storage', (nodeStorage) => {
	describe.each(Object.entries(LISTS))('%s', (_, { grammar, source, slot, at = (root) => root, make, prints }) => {
		const open = async (): Promise<Disposable & { readonly engine: any; readonly root: any; readonly list: any; readonly made: Make }> => {
			const engine = await GRAMMARS[grammar].createEngine({ nodeStorage });
			const root = engine.parse(source);
			return { engine, root, list: at(root), made: () => make(engine.build), [Symbol.dispose]: () => engine.dispose() };
		};

		it.each(Object.entries(prints) as [keyof typeof EDITS, string][])('keep the lines they stand on with %s', async (edit, printed) => {
			const [set, draft] = EDITS[edit] as Edit;
			using parsed = await open();
			const { root, list, made } = parsed;
			const whole = String(list);
			expect(String(list.$with[slot](...set([...list[slot]()], made)))).toBe(printed);
			expect(String(list.$withEdits((items: any) => draft(items[slot], made)))).toBe(printed);
			expect(String(root)).toBe(source);
			list.$update((items: any) => draft(items[slot], made));
			expect(String(root)).toBe(source.replace(whole, () => printed));
		});
	});

	const ARRAY = 'const A: T = [\n    1,\n    2,\n    3,\n    4,\n    5,\n];\n';
	const open = async (source: string, grammar = 'rust'): Promise<Disposable & { readonly engine: any; readonly root: any }> => {
		const engine = await GRAMMARS[grammar].createEngine({ nodeStorage });
		return { engine, root: engine.parse(source), [Symbol.dispose]: () => engine.dispose() };
	};
	const elementsOf = (text: string): string => text.slice(text.indexOf('['), text.lastIndexOf(']') + 1);

	it('stand as they stood once an item put in is taken out again, and one taken out is put back', async () => {
		using parsed = await open(ARRAY);
		const { engine, root } = parsed;
		const listOf = (): any => root.statements()[0].value();
		const list = listOf();
		const items = [...list.elements()];
		const nine = engine.build.integerLiteral('9');
		const more = list.$with.elements(items[0], nine, ...items.slice(1));
		expect(String(more)).toBe('[\n    1, 9,\n    2,\n    3,\n    4,\n    5,\n]');
		expect(String(more.$withEdits((draft: any) => void draft.elements.splice(1, 1)))).toBe(elementsOf(ARRAY));
		listOf().$update((draft: any) => void draft.elements.push(draft.elements.shift()));
		expect(elementsOf(String(root))).toBe('[\n    2,\n    3,\n    4,\n    5,\n    1,\n]');
		listOf().$update((draft: any) => void draft.elements.unshift(draft.elements.pop()));
		expect(String(root)).toBe(ARRAY);
		listOf().$update((draft: any) => void draft.elements.shift());
		expect(elementsOf(String(root))).toBe('[\n    2,\n    3,\n    4,\n    5,\n]');
		listOf().$update((draft: any, build: any) => void draft.elements.unshift(build.integerLiteral('1')));
		expect(elementsOf(String(root))).toBe('[\n    1, 2,\n    3,\n    4,\n    5,\n]');
	});

	it('keep their lines through several edits, each made on what the one before left', async () => {
		using parsed = await open(ARRAY);
		const { engine, root } = parsed;
		const { build } = engine;
		const print = (edit: (elements: any) => void): string => {
			root.statements()[0].value().$update((draft: any) => edit(draft.elements));
			return elementsOf(String(root));
		};
		expect(print((elements) => void elements.splice(1, 1))).toBe('[\n    1,\n    3,\n    4,\n    5,\n]');
		expect(print((elements) => void elements.splice(3, 0, build.integerLiteral('9')))).toBe('[\n    1,\n    3,\n    4, 9,\n    5,\n]');
		expect(print((elements) => void (elements[1] = build.integerLiteral('8')))).toBe('[\n    1,\n    8,\n    4, 9,\n    5,\n]');
		expect(print((elements) => void elements.shift())).toBe('[\n    8,\n    4, 9,\n    5,\n]');
		expect(print((elements) => void (elements[2] = build.integerLiteral('7')))).toBe('[\n    8,\n    4, 7,\n    5,\n]');
		expect(print((elements) => void elements.push(build.integerLiteral('6')))).toBe('[\n    8,\n    4, 7,\n    5, 6,\n]');
	});

	it('keep their own bytes when one of them is changed inside in the same edit', async () => {
		const source = 'fn f() {\n    a( 1 , 2 );\n    b( 3 , 4 );\n}\n';
		using parsed = await open(source);
		const { engine, root } = parsed;
		root.statements()[0].body().$update((draft: any) => {
			draft.statements[1].content.expression.function = engine.build.identifier('c');
			draft.statements.unshift(call(engine.build));
		});
		expect(String(root)).toBe('fn f() {\n    n();\n    a( 1 , 2 );\n    c( 3 , 4 );\n}\n');
	});

	const BESIDE = {
		'another value in its place': [([a, , b], make) => [a, make(), b], ['a', '', 'n', '', 'b']],
		'it taken out': [([a, , b]) => [a, b], ['a', '', 'b']],
		'it moved first': [([a, x, b]) => [x, a, b], ['x', '', 'a', '', 'b']],
		'it moved last': [([a, x, b]) => [a, b, x], ['a', '', 'b', 'x']],
		'a new item before it': [([a, x, b], make) => [a, make(), x, b], ['a', '', 'n', 'x', '', 'b']],
		'a new item after it': [([a, x, b], make) => [a, x, make(), b], ['a', '', 'x', '', 'n', 'b']]
	} as const satisfies Record<string, readonly [edit: Edit[0], lines: readonly string[]]>;

	it.each(Object.entries(BESIDE))('that have a blank line on each side of one keep them after the items they follow, with %s', async (_, [edit, lines]) => {
		const statements = (names: readonly string[]): string => names.map((name) => (name === '' ? '\n' : `    ${name}();\n`)).join('');
		using block = await open(`fn f() {\n${statements(['a', '', 'x', '', 'b'])}}\n`);
		const body = bodyOf(block.root);
		expect(String(body.$with.statements(...(edit as Edit[0])(body.statements(), () => call(block.engine.build))))).toBe(`{\n${statements(lines)}}`);
		const elements = (names: readonly string[]): string => names.map((name) => (name === '' ? '\n' : `    ${name},\n`)).join('');
		using list = await open(`const A: T = [\n${elements(['a', '', 'x', '', 'b'])}];\n`);
		const array = list.root.statements()[0].value();
		expect(String(array.$with.elements(...(edit as Edit[0])(array.elements(), () => list.engine.build.identifier('n'))))).toBe(`[\n${elements(lines)}]`);
	});

	it('are found by what they are when a list is given back with an item more, whatever list held them', async () => {
		using parsed = await open(ARRAY);
		const { engine, root } = parsed;
		const list = root.statements()[0].value();
		const copy = list.$with.elements(...list.elements());
		expect(String(copy)).toBe(elementsOf(ARRAY));
		const given = copy.$withEdits((draft: any) => void (draft.elements = [...draft.elements, engine.build.integerLiteral('9')]));
		expect(String(given)).toBe('[\n    1,\n    2,\n    3,\n    4,\n    5, 9,\n]');
	});

	it('are written anew where the grammar spells a separator at one item only', async () => {
		using parsed = await open('type A = X | Y;\n', 'typescript');
		const union = parsed.root.statements()[0].value();
		const [x] = union.types();
		expect(String(union.$with.types(x))).toBe('| X');
		expect(String(union.$withEdits((draft: any) => void draft.types.pop()))).toBe('| X');
	});

	describe('beside a token of the node that holds them', () => {
		const POINTER = 'delegate /* 1 */ * /* 2 */ < /* 3 */ A, /* 4 */ B, R> x;\n';
		const pointerOf = (root: any): any => root.statements()[0].statement().variableDeclaration().type();

		it('leave it there when a comment on each side of it goes with one', async () => {
			using parsed = await open(POINTER, 'csharp');
			const { engine, root } = parsed;
			const pointer = pointerOf(root);
			const [a, b] = pointer.parameters();
			const x = engine.build.functionPointerParameter({ type: 'X' });
			expect(String(pointer.$with.parameters(x, b))).toBe('delegate  *  < X, /* 4 */ B, R>');
			expect(String(pointer.$with.parameters(b))).toBe('delegate*< /* 4 */ B, R>');
			expect(String(pointer.$with.parameters(x, a, b))).toBe('delegate*<X, /* 1 */ /* 2 */ /* 3 */ A, /* 4 */ B, R>');
			expect(String(pointer.$with.parameters(a, x))).toBe('delegate /* 1 */ * /* 2 */ < /* 3 */ A, X, R>');
		});

		it('leave it there when the comments of one are written, also after an edit inside it', async () => {
			using parsed = await open(POINTER.replace('A,', 'A<int>,'), 'csharp');
			const { engine, root } = parsed;
			const update = (edit: (item: any) => void): string => {
				pointerOf(root).parameters()[0].$update(edit);
				return String(root).split('\n')[0]!;
			};
			expect(update((item) => void (item.type = engine.build.identifier('C')))).toBe('delegate /* 1 */ * /* 2 */ < /* 3 */ C, /* 4 */ B, R> x;');
			expect(update((item) => void (item.$trivia.leading = ['/* n */']))).toBe('delegate  *  < /* n */ C, /* 4 */ B, R> x;');
			expect(update((item) => void (item.$trivia.leading = []))).toBe('delegate  *  < C, /* 4 */ B, R> x;');
		});

		it('end the line of a line comment no node holds before one that brings its own', async () => {
			using parsed = await open('int // 0\n a = 0, // 1\n b = 9;\n', 'csharp');
			const declaration = parsed.root.statements()[0].statement().variableDeclaration();
			const [, second] = declaration.declarators();
			expect(String(declaration.$with.declarators(second, second))).toBe('int // 0\n // 1\n b = 9, // 1\n b = 9');
		});
	});
});

describe.each([
	['arena', 'arenaStanding'],
	['object', 'nodeLayout']
] as const)('an edit of a list in %s storage', async (nodeStorage, asksWhereOneStands) => {
	const addon = createRequire(import.meta.url)('../../rust/native/index.cjs') as Record<string, (...args: unknown[]) => unknown>;
	const native = addon[asksWhereOneStands]!;
	let asked = 0;
	addon[asksWhereOneStands] = (...args) => (asked++, native(...args));
	const engine = await GRAMMARS.rust.createEngine({ nodeStorage });
	addon[asksWhereOneStands] = native;
	afterAll(() => engine.dispose());

	const sourceOf = (count: number): string => `fn f() {\n${Array.from({ length: count }, (_, at) => `    a(${at});\n`).join('')}}\n`;
	const made = (): any => engine.build.expressionStatement(engine.build.callExpression({ function: engine.build.identifier('n'), arguments: engine.build.arguments() }));

	it.each([
		['a setter puts one in', (block: any) => block.$with.statements(...block.statements().toSpliced(3, 0, made()))],
		['a setter takes one out', (block: any) => block.$with.statements(...block.statements().toSpliced(3, 1))],
		['a setter has two change places', (block: any) => block.$with.statements(...block.statements().toSpliced(3, 2, block.statements()[4], block.statements()[3]))],
		['a setter gives one another place and puts one in', (block: any) => block.$with.statements(...block.statements().toSpliced(3, 1), block.statements()[3], made())],
		['a draft puts one in', (block: any) => block.$withEdits((d: any) => void d.statements.splice(3, 0, made()))],
		['an update puts one in', (block: any) => block.$update((d: any) => void d.statements.splice(3, 0, made()))]
	] as const)('asks where as few of its items stand, however many it has: %s', (_, edit) => {
		const askedFor = (count: number): number => {
			const block = (engine.parse(sourceOf(count)) as any).statements()[0].body();
			block.statements();
			const before = asked;
			edit(block);
			return asked - before;
		};
		const few = askedFor(10);
		expect(few).toBeGreaterThan(0);
		expect(askedFor(200)).toBe(few);
	});
});
