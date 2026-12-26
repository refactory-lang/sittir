import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import python from '../../python/src/index.ts';
import rust from '../../rust/src/index.ts';
import typescript from '../../typescript/src/index.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Edit = (draft: any, build: any) => void;
type Give = (held: any, build: any, other: (source: string) => any) => unknown;
const edited = (node: any, edit: Edit): any => node.$withEdits(edit);
const update = (node: any, edit: Edit): void => node.$update(edit);

const flat = (node: unknown): string => String(node).replace(/\s+/g, ' ').replace(/([([]) \/\*/g, '$1/*').trim();

type Way = (holder: () => any, slot: string, valueOf: (held: any, build: any) => unknown, build: any) => unknown;
const ways: readonly (readonly [title: string, put: Way])[] = [
	['a setter', (holder, slot, valueOf, build) => holder().$with[slot](...[valueOf(holder()[slot](), build)].flat())],
	['a draft', (holder, slot, valueOf) => edited(holder(), (draft, build) => void (draft[slot] = valueOf(draft[slot], build)))],
	['an update', (holder, slot, valueOf) => (update(holder(), (draft, build) => void (draft[slot] = valueOf(draft[slot], build))), holder())]
];

type LanguageName = 'python' | 'rust' | 'typescript';
const languages: Readonly<Record<LanguageName, { readonly createEngine: (options: any) => Promise<any> }>> = { python, rust, typescript };

const expression = (root: any): any => root.statements()[0].expression();
const letValue = (root: any): any => root.statements()[0].body().statements()[0];
const array = (root: any): any => letValue(root).value();
const functionItem = (root: any): any => root.statements()[0];

const awaited = 'await /* n */ f();\n';
const call = (build: any, name: string, ...given: unknown[]): any => build.callExpression.call({ callee: build.identifier(name), arguments: given });
const listOf = (build: any, ...items: unknown[]): any => build.arrayExpressionListElements(...items);
const nine = (build: any): any => build.integerLiteral(9);
const noted = 'def f():  # note\n    a()\n';
const plain = 'def g():\n    b()\n';
const statementsOf = (parse: (source: string) => any): any[] => [...functionItem(parse(plain)).body().block()];

type Case = readonly [title: string, language: LanguageName, source: string, holderOf: (root: any) => any, slot: string, give: Give, text: string];
const nodes: readonly Case[] = [
	['a new call', 'typescript', awaited, expression, 'expression', (_, build) => call(build, 'h'), 'await h()'],
	['a new name', 'typescript', awaited, expression, 'expression', (_, build) => build.identifier('y'), 'await y'],
	['a call with its own comment', 'typescript', awaited, expression, 'expression', (_held, _build, other) => expression(other('await /* m */ z();\n')).expression(), 'await /* m */ z()'],
	['a new call around the old one', 'typescript', awaited, expression, 'expression', (held, build) => call(build, 'g', held), 'await g(/* n */ f())'],
	['two new calls around the old one', 'typescript', awaited, expression, 'expression', (held, build) => call(build, 'g', call(build, 'k', held)), 'await g(k(/* n */ f()))'],
	['a new name, for another one', 'typescript', 'await /* n */ x;\n', expression, 'expression', (_, build) => build.identifier('y'), 'await y'],
	['a new string', 'typescript', "x = /* n */ 'a';\n", expression, 'right', (_, build) => build.stringSingle('b'), "x = 'b'"],
	['a new number', 'typescript', 'x = /* n */ 1;\n', expression, 'right', (_, build) => build.number(2), 'x = 2'],
	['a new closure, for one with a comment between its words', 'rust', 'fn m() { let a = async /* k */ move || x; }\n', letValue, 'value', (_, build) => build.closureExpression.expr({ async: true, move: true, parameters: build.closureParameters(), body: build.identifier('g') }), 'let a = async move | | g;'],
	['a new block', 'python', noted, functionItem, 'body', (_held, build, other) => build.suiteBlock(...statementsOf(other)), 'def f(): b()'],
	['the block of another function', 'python', noted, functionItem, 'body', (_held, _build, other) => functionItem(other(plain)).body(), 'def f(): b()'],
	['a new list', 'rust', 'fn m() { let a = /* 1 */ [1, /* end */] /* 7 */; }\n', array, 'elements', (_, build) => listOf(build, nine(build)), '/* 1 */ [9] /* 7 */'],
	['a new list, for one with a last comma', 'rust', 'fn m() { let a = [1, 2,]; }\n', array, 'elements', (_, build) => listOf(build, nine(build)), '[9]'],
	['a new list of the items of another array', 'rust', 'fn m() { let a = [1, /* end */]; }\n', array, 'elements', (_held, build, other) => listOf(build, ...array(other('fn m() { let a = [7, 8]; }\n')).elements()), '[7, 8]'],
	['the list of another array', 'rust', 'fn m() { let a = /* 1 */ [1, /* end */] /* 7 */; }\n', array, 'elements', (_held, _build, other) => other('fn m() { let a = [9 /* own */]; }\n').$query().$descendants.ofType(rust.kinds.ArrayExpressionListElements).at(0), '/* 1 */ [9 /* own */] /* 7 */'],
	['a new array', 'rust', 'fn m() { let a = /* 1 */ [1, /* end */] /* 7 */; }\n', letValue, 'value', (_, build) => build.arrayExpression.list([nine(build)]), 'let a = [9];'],
	['a new array around the old one', 'rust', 'fn m() { let a = /* 1 */ [1, /* end */] /* 7 */; }\n', letValue, 'value', (held, build) => build.arrayExpression.list([held]), 'let a = [/* 1 */ [1, /* end */] /* 7 */];']
];

const items: readonly Case[] = [
	['an array', 'rust', 'fn m() { let a = /* 1 */ [1, /* end */] /* 7 */; }\n', array, 'elements', (_, build) => [nine(build)], '/* 1 */ [9, /* end */] /* 7 */'],
	['an array with a last comma', 'rust', 'fn m() { let a = [1, 2,]; }\n', array, 'elements', (_, build) => [nine(build)], '[9,]'],
	['a call', 'rust', 'fn m() { f(a, /* end */) }\n', (root) => functionItem(root).body().trailingExpression(), 'arguments', (_, build) => [nine(build)], 'f(9, /* end */)'],
	['a block', 'python', noted, (root) => functionItem(root).body(), 'block', (_held, _build, other) => statementsOf(other), '# note b()']
];

const built: readonly (readonly [title: string, give: Give, text: string])[] = [
	['a new call', (_, build) => call(build, 'h'), 'await h()'],
	['a new name', (_, build) => build.identifier('y'), 'await y'],
	['a new call around the old one', (held, build) => call(build, 'g', held), 'await g(/* n */ f())'],
	['the old one with another name', (held, build) => (held.$with === undefined ? Object.assign(held, { callee: build.identifier('k') }) : held.$with.callee(build.identifier('k'))), 'await /* n */ k()']
];

// What an edit puts into a slot brings the comments beside it and inside it. Those of the node that was there go with that node.
describe.each(['object', 'arena'] as const)('a node put in the place of another, in %s storage', (nodeStorage) => {
	const engines: Record<string, any> = {};
	beforeAll(async () => {
		for (const [name, language] of Object.entries(languages)) engines[name] = await language.createEngine({ nodeStorage });
	});
	afterAll(() => Object.values(engines).forEach((engine) => engine.dispose()));

	describe.each(ways)('by %s', (_way, put) => {
		const printed = (engine: any, root: any, holderOf: (root: any) => any, slot: string, give: Give): string => flat(put(() => holderOf(root), slot, (held, build) => give(held, build, engine.parse), engine.build));

		it.each(nodes)('has its own comments, and none of the other: %s', (_title, language, source, holderOf, slot, give, text) => {
			const engine = engines[language];
			expect(printed(engine, engine.parse(source), holderOf, slot, give)).toBe(text);
		});

		it.each(built)('has them alone where the holder was built: %s', (_title, give, text) => {
			const engine = engines.typescript;
			const held = call(engine.build, 'f');
			held.$update((draft: any) => {
				draft.$trivia.with({ leading: [expression(engine.parse(awaited)).expression().$trivia.leading().find((entry: unknown) => typeof entry === 'object')] });
			});
			expect(printed(engine, engine.build.awaitExpression(held), (node) => node, 'expression', give)).toBe(text);
		});

		it.each(items)('leaves the comments of a list whose items alone are new: those of %s', (_title, language, source, holderOf, slot, give, text) => {
			const engine = engines[language];
			expect(printed(engine, engine.parse(source), holderOf, slot, give)).toBe(text);
		});
	});
});
