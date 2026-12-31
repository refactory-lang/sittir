import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import go from '../../go/src/index.ts';
import python from '../../python/src/index.ts';
import rust from '../../rust/src/index.ts';
import typescript from '../../typescript/src/index.ts';
import { dataOf, isObjectNode } from '../src/handle.ts';
import { rowsOf, type NodeBase } from '../src/node-base.ts';
import { arenaOf } from '../src/node-data.ts';
import { decodeBuiltSide, sideUnderRows, wordOf } from '../src/record-cell.ts';
import { recordWordsOf, publication } from '../src/built-arena.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Edit = (at: (kind: string, index?: number) => any, engine: any) => unknown;
type Case = readonly [title: string, language: keyof typeof languages, source: string, edit: Edit, expected: string];
const languages = { go, python, rust, typescript };

const partOf = (engine: any, root: any, kind: string, index = 0): any => {
	const found = root.$query().$descendants.ofType(engine.kinds[kind]).at(index);
	if (found === undefined) throw new Error(`no ${kind} at ${index}`);
	return found;
};
const other = (engine: any, source: string, kind: string, index = 0): any => partOf(engine, engine.parse(source), kind, index);
const sides = (node: any, written: Record<string, readonly unknown[]>): void => void node.$update((draft: any) => void Object.assign(draft.$trivia, written));

const around: readonly Case[] = [
	['the blanks around a name', 'python', 'x  +=  1\n', (at, { build }) => at('AugmentedAssignment').$update((d: any) => { d.left = build.identifier('long'); }), 'long  +=  1\n'],
	['the items of a list beside the one replaced', 'rust', 'fn f() { [f(x),  f(x)  ,g]; }\n', (at, { build }) => at('ArrayExpression').$update((d: any) => { d.elements[1] = build.identifier('long'); }), 'fn f() { [f(x),  long  ,g]; }\n'],
	['what a node with a new comment has inside', 'rust', 'fn f(a:   A, b: B) {}\n', (at) => sides(at('Parameter'), { leading: ['/* n */'] }), 'fn f(/* n */ a:   A, b: B) {}\n'],
	['a name at the start of all that holds it', 'rust', 'fn m() { f ( x ) ( y ) . z; }\n', (at, { build }) => at('CallExpression', 1).$update((d: any) => { d.function = build.identifier('long'); }), 'fn m() { long ( x ) ( y ) . z; }\n'],
	['a name at the end of all that holds it', 'rust', 'fn m() { a  +  b  *  c }\n', (at, { build }) => at('BinaryExpression', 1).$update((d: any) => { d.right = build.identifier('long'); }), 'fn m() { a  +  b  *  long }\n'],
	['a node on the line of its braces, where it writes no line break', 'rust', 'fn f() { g({ 1 }); }\n', (at) => at('IntegerLiteral').$update((d: any) => { d.content = '2'; }), 'fn f() { g({ 2 }); }\n'],
	['the text after an escape in a string', 'rust', 'fn f() { g("foo\\x42bar"); }\n', (at) => at('EscapeSequenceHex').$update((d: any) => { d.content = 'x44'; }), 'fn f() { g("foo\\x44bar"); }\n'],
	['a pattern whose separator is given back', 'rust', 'macro_rules! m { ($( $y:expr ),*) => { x } }\n', (at) => { const own = at('TokenRepetitionPattern'); own.$update((d: any) => { d.separator = own.separator(); }); }, 'macro_rules! m { ($( $y:expr ),*) => { x } }\n'],
	['a keyword that has the name of its node', 'typescript', 'function f(x: any): asserts   x {}\n', (at, { build }) => at('Asserts').$update((d: any) => { d.content = build.identifier('y'); }), 'function f(x: any): asserts   y {}\n'],
	['a commented token of a list that is given back', 'rust', 'fn f() { match x { D{ /* 6 */f: g, /* 7 */ ..} => g } }\n', (at) => { const own = at('StructPattern'); own.$update((d: any) => { d.fields = own.fields(); }); }, 'fn f() { match x { D{ /* 6 */f: g, /* 7 */ ..} => g } }\n'],
	['a blank line after a block of new statements', 'typescript', 'function f() {}\n\nfunction g() {}\n', (at, { build }) => at('FunctionDeclaration').$update((d: any) => { d.body = build.statementBlock(build.returnStatement()); }), 'function f() {\n  return;\n}\n\nfunction g() {}\n']
];

const lastOf = (ends: string): Case[2] => `package a\n\nvar y  =  2${ends}`;
const last: Edit = (at, { build }) => at('ExpressionList').$update((d: any) => { d.expressions[0] = build.identifier('z'); });

const ends: readonly Case[] = [
	['the line end that is its last token', 'go', lastOf('\n'), last, lastOf('\n').replace('2', 'z')],
	['no line end, where that token has no text', 'go', lastOf(''), last, lastOf('').replace('2', 'z')],
	['the blank space after that token', 'go', lastOf('\n  '), last, lastOf('\n  ').replace('2', 'z')],
	['blank lines after that token', 'go', lastOf('\n  \n\n \t'), last, lastOf('\n  \n\n \t').replace('2', 'z')],
	...[1, 2, 3, 4].map((breaks): Case => [`${breaks} line breaks, the first of them its last token's`, 'rust', `fn a() {}\n//! x${'\n'.repeat(breaks)}`, (at, { build }) => at('FunctionItem').$update((d: any) => { d.name = build.identifier('b'); }), `fn b() {}\n//! x${'\n'.repeat(breaks)}`]),
	['a last token that is given back', 'typescript', 'a;\nb()', (at, { build }) => { const own = at('ExpressionStatement', 1); own.$update((d: any) => { d.expression = build.identifier('z'); d.terminator = own.terminator(); }); }, 'a;\nz']
];

const comments: readonly Case[] = [
	['after the last statement of the block a file ends in', 'python', 'def f():\n    a()\n', (at) => sides(at('SimpleStatements'), { trailing: ['# t'] }), 'def f():\n    a() # t\n'],
	['after a line comment, on a line of its own', 'typescript', 'a(); // one\nb();\n', (at) => at('ExpressionStatement').$update((d: any) => void (d.$trivia.trailing = [...d.$trivia.trailing, '// two'])), 'a(); // one\n// two\nb();\n'],
	['after the last statement before a brace on its own line', 'typescript', 'function g() {\n  a();\n}\n', (at) => sides(at('ExpressionStatement'), { trailing: ['// t'] }), 'function g() {\n  a(); // t\n}\n']
];

const gone: readonly Case[] = [
	['the line break after a comment on the line before', 'typescript', 'interface I {\n  a: string; // c\n  b: number\n}\n', (at, engine) => at('InterfaceBody').$update((d: any) => { d.members[1] = other(engine, 'interface J { z: boolean }\n', 'PropertySignature'); }), 'interface I {\n  a: string;\n  z: boolean\n}\n'],
	['the line break after a comment that stood in a wrapper', 'rust', 'fn f() {\n    g(\n        a, // one\n        b, // two\n        d,\n    );\n}\n', (at, { build }) => at('Arguments').$update((d: any) => { d.elements[1] = build.identifier('z'); }), 'fn f() {\n    g(\n        a,\n        z, // two\n        d,\n    );\n}\n'],
	['nothing beside a bracket', 'rust', 'fn f() { [/* l */ 1 /* t */]; }\n', (at, { build }) => at('ArrayExpression').$update((d: any) => { d.elements = [build.integerLiteral(9)]; }), 'fn f() { [9]; }\n'],
	['the one gap before it, on one line', 'rust', 'fn f() { g(a, /* c */ b(1) /* t */, d); }\n', (at, { build }) => at('Arguments').$update((d: any) => { d.elements[1] = build.identifier('z'); }), 'fn f() { g(a, z, d); }\n']
];

const again = (kind: string, slot: string, index = 0): Edit => (at) => at(kind, index).$update((d: any) => { d[slot].push(d[slot][0]); });

const longer: readonly Case[] = [
	['on lines of their own, where the braces stood on one', 'rust', 'mod m {\n    struct S {a: A} // t\n    fn f() {}\n}\n', again('StructItemNamed', 'body'), 'mod m {\n    struct S {\n        a: A,\n        a: A\n    } // t\n    fn f() {}\n}\n'],
	['with nothing before the first where a line already ends', 'rust', 'struct S {\n    a: A }\nfn f() {}\n', again('StructItemNamed', 'body'), 'struct S {\n    a: A,\n    a: A }\nfn f() {}\n'],
	['with the comment before the closing brace beside it', 'rust', 'struct S { a: A, /* d */ }\n', again('StructItemNamed', 'body'), 'struct S {\n    a: A,\n    a: A, /* d */ }\n'],
	['one level below the braces around them', 'typescript', 'type T = { a: { b: B } };\n', again('ObjectType', 'members', 1), 'type T = { a: {\n    b: B;\n    b: B\n  } };\n'],
	['on one line, where the grammar writes them so', 'rust', 'fn f() { g( a,  b ); }\n', (at) => at('CallExpression').$update((d: any) => { d.arguments.push(d.arguments[0]); }), 'fn f() { g( a,  b, a ); }\n']
];

const statement = (root: any): any => root.statements()[0].body().statements()[0].content();
const array = (root: any): any => statement(root).expression();

const twice: readonly (readonly [title: string, source: string, edits: readonly ((root: any, build: any) => void)[], expected: string])[] = [
	['an item put in and changed again, and the item after it', 'fn m() { [x,  y  ,w]; }\n', [
		(root, build) => array(root).$update((d: any) => { d.elements[0] = build.callExpression({ function: build.identifier('f'), arguments: build.arguments(build.identifier('a')) }); }),
		(root, build) => array(root).$update((d: any) => { d.elements[0].arguments[0] = build.identifier('b'); d.elements[1] = build.identifier('z'); })
	], 'fn m() { [f(b),  z  ,w]; }\n'],
	['a name, and then the call around it', 'fn m() { [f( x ),  f( x )  ]; }\n', [
		(root, build) => array(root).elements()[1].$update((d: any) => { d.arguments[0] = build.identifier('long'); }),
		(root, build) => array(root).elements()[1].$update((d: any) => { d.function = build.identifier('g'); })
	], 'fn m() { [f( x ),  g( long )  ]; }\n']
];

const apart: readonly Case[] = [
	['two words, where parentheses stood', 'typescript', 'function f() { return(x); }\n', (at, { build }) => at('ReturnStatement').$update((d: any) => { d.expression = build.identifier('y'); }), 'function f() { return y; }\n'],
	['a word and a name', 'typescript', 'typeof(x);\n', (at, { build }) => at('UnaryExpression').$update((d: any) => { d.argument = build.identifier('y'); }), 'typeof y;\n'],
	['two signs that would be one token', 'typescript', 'a -b;\n', (at, engine) => at('BinaryExpression').$update((d: any) => { d.right = other(engine, '-y;\n', 'UnaryExpression'); }), 'a - -y;\n'],
	['a slash and a star that would open a comment', 'rust', 'fn f() { a /b; }\n', (at, engine) => at('BinaryExpression').$update((d: any) => { d.right = other(engine, 'fn f() { *p; }\n', 'UnaryExpression'); }), 'fn f() { a / *p; }\n']
];

const beside: readonly Case[] = [
	['a slash and a comment', 'rust', 'fn f() { a /b; }\n', (at) => sides(at('Identifier', 2), { leading: ['/* c */'] }), 'fn f() { a / /* c */ b; }\n']
];

describe.each(['object', 'arena'] as const)('an edit writes its own range of the source and leaves every other byte, in %s storage', (nodeStorage) => {
	const engines: Record<string, any> = {};
	beforeAll(async () => {
		for (const [name, language] of Object.entries(languages)) engines[name] = await (language as any).createEngine({ nodeStorage });
	});
	afterAll(() => Object.values(engines).forEach((engine) => engine.dispose()));

	const prints = ([, language, source, edit, expected]: Case): void => {
		const engine = engines[language];
		const root = engine.parse(source);
		edit((kind, index) => partOf(engine, root, kind, index), engine);
		expect(String(root.$render())).toBe(expected);
		expect(engine.parse(expected).$errors).toEqual([]);
	};

	it.each([...around, ...ends, ...comments, ...gone, ...longer, ...apart])('prints a copy with the same edits as the file has it: %s', (_, language, source, edit, expected) => {
		const engine = engines[language];
		const root = engine.parse(source);
		let copy: any;
		edit((kind, index) => {
			const node = partOf(engine, root, kind, index);
			const change = (callback: unknown): void => void (copy = node.$withEdits(callback));
			return new Proxy(node, { get: (_, key) => (key === '$update' ? change : typeof node[key] === 'function' ? node[key].bind(node) : node[key]) });
		}, engine);
		const flat = (text: string): string => text.replaceAll(/\n[ \t]+/g, '\n');
		expect(flat(expected)).toContain(flat(String(copy.$render())));
		expect(String(root.$render())).toBe(source);
	});
	it.each(around)('keeps %s', (...one) => prints(one));
	it.each(ends)('keeps at the end of a file %s', (...one) => prints(one));
	it.each(twice)('keeps what stands around %s', (_, source, edits, expected) => {
		const root = engines.rust.parse(source);
		for (const edit of edits) (edit as (root: unknown, build: unknown) => void)(root, engines.rust.build);
		expect(String(root.$render())).toBe(expected);
	});
	it.each(longer)('writes a list with one more item %s', (...one) => prints(one));
	it.each(comments)('writes a comment %s', (...one) => prints(one));
	it.each(gone)('leaves %s in the place of a value whose comments go', (...one) => prints(one));
	it.each([...apart, ...beside])('keeps apart %s', (...one) => prints(one));

	it('moves what stands after a longer value by its difference, and no farther', () => {
		const { build, kinds, parse } = engines.rust;
		const source = 'fn f() { x  +=  1; }\nfn 東京() {}\n';
		const byteOf = (text: string): number => Buffer.from(text.slice(0, text.indexOf('東京'))).length;
		const edited = (edit: (assignment: any) => void): string => {
			const root = parse(source);
			edit(partOf(engines.rust, root, 'CompoundAssignmentExpr'));
			expect(byteOf(String(root.statements()[1].$render()))).toBe(3);
			return String(root.$render());
		};
		expect(byteOf(source)).toBe(24);
		const name = edited((assignment) => assignment.$update((d: any) => { d.left = build.identifier('long'); }));
		expect(name).toBe('fn f() { long  +=  1; }\nfn 東京() {}\n');
		expect(byteOf(name)).toBe(27);
		const whole = parse(source);
		partOf(engines.rust, whole, 'ExpressionStatementTerminated').$update((d: any) => { d.expression = build.compoundAssignmentExpr({ left: 'long', operator: kinds.PlusEq, right: build.integerLiteral(1) }); });
		expect(String(whole.$render())).toBe('fn f() { long += 1; }\nfn 東京() {}\n');
	});

	it('keeps two calls of one text apart, and two results of one edit', () => {
		const { build, parse } = engines.rust;
		const source = 'fn m() { [f(x), f(x)]; }\n';
		const root = parse(source);
		const other = partOf(engines.rust, root, 'ArrayExpression').$withEdits((d: any) => { d.elements[0].arguments[0] = build.identifier('z'); });
		const calls = (): any[] => array(root).elements();
		calls()[0].$update((d: any) => { d.arguments[0] = build.identifier('long'); });
		const alone = (): readonly string[] => calls().map((call) => String(call.$render()));
		for (let print = 0; print < 2; print++) {
			expect(alone()).toEqual(['f(long)', 'f(x)']);
			expect(String(root.$render())).toBe('fn m() { [f(long), f(x)]; }\n');
			expect(String(other.$render())).toBe('[f(z), f(x)]');
		}
		expect(alone()).toEqual(['f(long)', 'f(x)']);
	});
});

/** The rows of an object tree's changed nodes, from `node` down. */
function rowsUnder(node: unknown): number {
	if (typeof node !== 'object' || node === null) return 0;
	if (Array.isArray(node)) return node.reduce((rows: number, item) => rows + rowsUnder(item), 0);
	const data = (isObjectNode(node) ? dataOf(node) : node) as Record<string, any>;
	const base = data.$_layout?.base as NodeBase | undefined;
	const own = base === undefined ? 0 : [...rowsOf(base).replaced()].length;
	return Object.entries(data).reduce((rows, [key, value]) => (key.startsWith('_') ? rows + rowsUnder(value) : rows), own);
}

/** The rows of the table that the edited file at `root` names. */
const rowsHeld = (root: any): number => {
	const arena = arenaOf(root);
	if (arena === undefined) return rowsUnder(root);
	const wordAt = (address: number, n: number): number => recordWordsOf(arena).words(address, n + 1)[wordOf(address, arena.format) + n]!;
	const side = sideUnderRows(recordWordsOf(arena), wordAt(root.$at, 1));
	const { base } = decodeBuiltSide(recordWordsOf(arena).words(side, 1), wordOf(side, arena.format), arena.format);
	return wordAt(wordAt(base!.table, 0), 0);
};

describe.each(['object', 'arena'] as const)('a table has one row for one edit, in %s storage', (nodeStorage) => {
	let engine: any;
	const published = publication.on;
	beforeAll(async () => {
		publication.on = false;
		engine = await rust.createEngine({ nodeStorage } as never);
	});
	afterAll(() => {
		publication.on = published;
		engine.dispose();
	});

	it('whatever its depth', () => {
		const depth = 20;
		const root = engine.parse(`fn m() { ${'('.repeat(depth)}x${')'.repeat(depth)}; }\n`);
		const node = root.$query().$descendants.ofType(engine.kinds.ParenthesizedExpression).at(depth - 1);
		node.$update((d: any) => { d.expression = engine.build.identifier('long'); });
		expect(String(root.$render())).toBe(`fn m() { ${'('.repeat(depth)}long${')'.repeat(depth)}; }\n`);
		expect(rowsHeld(root)).toBe(1);
	});

	it('for each of many edits of one tree, and no more when a place is edited again', () => {
		const items = 60;
		const root = engine.parse(`fn m() { [${Array.from({ length: items }, (_, n) => `f(x${n})`).join(',  ')}]; }\n`);
		const calls = (): any[] => array(root).elements();
		for (const text of ['a', 'b']) for (let n = 0; n < items; n++) calls()[n].$update((d: any) => { d.arguments[0] = engine.build.identifier(`${text}${n}`); });
		expect(String(root.$render())).toBe(`fn m() { [${Array.from({ length: items }, (_, n) => `f(b${n})`).join(',  ')}]; }\n`);
		expect(rowsHeld(root)).toBe(items);
	});
});
