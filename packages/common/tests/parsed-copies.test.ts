import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import python from '../../python/src/index.ts';
import rust from '../../rust/src/index.ts';
import typescript from '../../typescript/src/index.ts';
import { parseErrorsOf } from '../src/node-data.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Callback = (draft: any, build: any) => unknown;
const update = (node: any, callback: Callback): void => node.$update(callback);
const edited = (node: any, callback: Callback): any => node.$withEdits(callback);
const lead = (node: any, ...entries: readonly unknown[]): void => update(node, (draft) => void draft.$trivia.with({ leading: entries }));

const givenBack: readonly (readonly [title: string, give: (draft: any, functions: readonly any[], bodyOf?: (fn: any) => any) => void])[] = [
	['in its slot', ({ statements }, functions, bodyOf = (fn) => fn.body()) => functions.forEach((fn, at) => (statements[at].body = bodyOf(fn)))],
	['at its index', ({ statements }, functions) => functions.forEach((fn, at) => (statements[at] = fn))],
	['by a splice', ({ statements }, functions) => void statements.splice(0, functions.length, ...functions)],
	['in a list', (draft, functions) => void (draft.statements = functions)]
];

describe.each(['object', 'arena'] as const)('a copy of a parsed node, in %s storage', (nodeStorage) => {
	let engine: any;
	let build: any;
	beforeAll(async () => {
		engine = await rust.createEngine({ nodeStorage });
		({ build } = engine);
	});
	afterAll(() => engine.dispose());

	const comment = (text: string): any => build.blockComment(build.blockCommentRegular(text));
	const comments = (node: any): any[] => node.$trivia.leading().filter((entry: unknown) => typeof entry === 'object');
	const reader = (source: string): (() => any) => {
		const root = engine.parse(source);
		return () => root.statements()[0];
	};
	const read = (source: string): any => reader(source)();
	const print = (node: unknown): string => String(node).trimEnd();

	const ways: readonly (readonly [title: string, copy: (node: any) => () => any])[] = [
		['a setter', (node) => {
			const made = node.$with.name(build.identifier('g'));
			return () => made;
		}],
		['a draft', (node) => {
			const made = edited(node, (draft) => void (draft.name = 'g'));
			return () => made;
		}],
		['a builder', (node) => {
			const mod = build.modItemInline({ name: 'm', body: build.declarationList(node) });
			return () => mod.body()[0];
		}]
	];
	const named = (way: string, source: string): string => (way === 'a builder' ? source : source.replace('fn k', 'fn g'));

	describe.each(ways)('that %s made', (way, copy) => {
		it('prints a comment set on a part of it, also when its source holds none', () => {
			const fn = read('fn k(a: T) {}\n');
			const made = copy(fn);
			lead(made().parameters()[0], comment(' c '));
			expect([print(made()), print(fn)]).toEqual([named(way, 'fn k(/* c */ a: T) {}'), 'fn k(a: T) {}']);
		});

		it.each([
			['line feeds', '\n'],
			['carriage returns with line feeds', '\r\n']
		])('keeps the blank lines of its source, a source of %s', (_, end) => {
			const lines = ['fn k() {', '    a();', '', '    b();', '}'];
			expect(print(copy(read(lines.join(end) + end))()).split(/\r?\n/)).toEqual(named(way, lines.join('\n')).split('\n'));
		});

		it('holds a comment written on a part of the node before, and none written after', () => {
			const fn = reader('fn k(a: T) {}\n');
			lead(fn().parameters()[0], comment(' before '));
			const made = copy(fn());
			lead(fn().parameters()[0], comment(' after '));
			expect([comments(made().parameters()[0]).map(String), comments(fn().parameters()[0]).map(String)]).toEqual([['/* before */'], ['/* after */']]);
		});

		it.each([
			['the original', 0],
			['the copy', 1]
		])('and its original each have what is written to them alone, and an update of one leaves the handles of the other as they were: %s written first', (_, first) => {
			const root = engine.parse('fn k() {\n    let b = 1;\n}\nfn l() {}\n');
			lead(root.statements()[0].body().statements()[0], comment(' before '));
			const nodes = [() => root.statements()[0], copy(root.statements()[0])];
			const parts = nodes.map((node) => node().body().statements()[0]);
			const held = (): string[] => nodes.map((node) => comments(node().body().statements()[0]).map(String).join());
			const seen = [held()];
			for (const at of [first, 1 - first]) {
				const other = nodes[1 - at]!().body().statements()[0];
				const before = comments(other).map(String);
				lead(nodes[at]!().body().statements()[0], comment(` ${at} `));
				seen.push(held());
				expect(() => lead(parts[at])).toThrow('read it again');
				expect(comments(other).map(String)).toEqual(before);
			}
			const after = ['/* before */', '/* before */'];
			after[first] = `/* ${first} */`;
			expect(seen).toEqual([['/* before */', '/* before */'], after, ['/* 0 */', '/* 1 */']]);
			expect(nodes.map((node) => /\/\*.*\*\//.exec(String(node()))?.[0])).toEqual(['/* 0 */', '/* 1 */']);
		});

		it('is as its original is when it is copied, also from one that has been written to', () => {
			const fn = reader('fn k(a: T) {}\n');
			const part = (node: () => any): any => node().parameters()[0];
			const one = copy(fn());
			lead(part(fn), comment(' 1 '));
			const two = copy(fn());
			lead(part(fn), comment(' 2 '));
			const three = copy(two());
			lead(part(two), comment(' 3 '));
			expect([fn, one, two, three].map((node) => comments(part(node)).map(String).join())).toEqual(['/* 2 */', '', '/* 3 */', '/* 1 */']);
		});

		it.each([
			['inside it', 'fn k(a: T) { b( }\nfn l() {}\n'],
			['after it', 'fn k(a: T) { b() }\nfn l( {}\n'],
			['inside it and after it', 'fn k(a: T) { b( }\nfn l( {}\n']
		])('is printed as its original is where its source has an error %s', (_, source) => {
			const [fn, same] = [read(source), read(source)];
			expect([engine.parse(source).$errors.length > 0, print(copy(fn)())]).toEqual([true, print(way === 'a builder' ? fn : same.$with.name(build.identifier('g')))]);
		});

		it('holds copies of the comments of its source, on itself and on its parts', () => {
			const fn = read('/* on */ fn k(/* in */ a: T) {}\n');
			const made = copy(fn)();
			for (const [one, other] of [[fn, made], [fn.parameters()[0], made.parameters()[0]]]) {
				const [[held], [own]] = [comments(one), comments(other)];
				expect([String(held), String(own), held.$equals(own), own.$equals(held)]).toEqual([String(held), String(held), false, false]);
			}
		});

		it.each([
			['alone', []],
			['before a new one', [' b ']]
		])('is printed as its original is where a side was given its own comment back, %s', (_, added) => {
			const fn = reader('fn k(/* a */ a: T) {}\n');
			const given = fn().parameters()[0];
			lead(given, ...given.$trivia.leading(), ...added.map(comment));
			const printed = (node: any): string[] => [{ blockComment: { after: engine.kinds.Newline } }, {}].map((options) => print(engine.render(node, options)));
			expect(printed(copy(fn())())).toEqual(printed(fn()).map((text) => named(way, text)));
			expect(new Set(printed(fn())).size).toBe(2);
		});

		it.each([
			['the original', 0],
			['the copy', 1]
		])('and its original are each printed with their own comments, both written: %s written first', (_, first) => {
			const root = engine.parse('fn k(a: T) {}\n');
			const nodes = [() => root.statements()[0], copy(root.statements()[0])];
			for (const at of [first, 1 - first]) lead(nodes[at]!().parameters()[0], comment(` ${at} `));
			expect([root, ...nodes.map((node) => node())].map((node) => /\/\*.*\*\//.exec(String(engine.render(node)))?.[0])).toEqual(['/* 0 */', '/* 0 */', '/* 1 */']);
		});

		it('is printed after the tree it was parsed in is released', () => {
			const root = engine.parse('fn k(a: T) {\n    a();\n\n    b();\n}\n');
			const made = copy(root.statements()[0])();
			const text = String(made);
			engine.release(root);
			for (let n = 0; n < 3; n++) engine.release(engine.parse('fn other(q: Q) { q(); }\n'.repeat(20)));
			expect(String(made)).toBe(text);
		});

		it('names the errors of the source it was parsed from in object storage, and none in arena storage, where it names no read', () => {
			const root = engine.parse('fn k(a: T) { a( }\nfn l() {}\n');
			const made = copy(root.statements()[0])();
			expect(root.$errors.length).toBeGreaterThan(0);
			expect(parseErrorsOf(made.parameters()[0])).toEqual(nodeStorage === 'object' ? root.$errors : undefined);
		});
	});

	it('has a node of its own at each of two places, also of one that was edited before', () => {
		const fn = read('/* on */ fn k(/* in */ a: T) {}\n').$with.name(build.identifier('g'));
		const file = build.sourceFile({ statements: [fn, fn] });
		lead(file.statements()[0].parameters()[0], comment(' c '));
		expect(file.statements().map(print)).toEqual(['/* on */ fn g(/* c */ a: T) {}', '/* on */ fn g(/* in */ a: T) {}']);
	});

	it.each([
		['a copy of one that was written to', (fn: () => any) => {
			const made = fn().$with.name(build.identifier('g'));
			return () => made;
		}],
		['the original, copied before and after', (fn: () => any) => (build.declarationList(fn()), fn)]
	])('keeps the comments its source has beside one added to them: %s', (_, next) => {
		const one = next(reader('fn k(/* a */ a: T, b: T) {}\n'));
		lead(one().parameters()[1], comment(' b '));
		const other = next(one);
		const part = (): any => other().parameters()[0];
		for (const text of [' c ', ' d ']) lead(part(), ...part().$trivia.leading(), comment(text));
		expect(comments(part()).map(String)).toEqual(['/* a */', '/* c */', '/* d */']);
	});

	it('prints a comment set in its content with a blank before it, also under a comment that ends its line', () => {
		const line = (): any => build.lineComment(' one');
		const above: readonly (readonly [source: string, added: readonly (() => any)[]])[] = [['', []], ['// one\n    ', []], ['', [line]], ['/* one */ ', []]];
		const made = above.map(([source, added]) => {
			const statement = read(`fn f() {\n    ${source}x(1, 2);\n}\n`).body().statements()[0];
			const node = statement.$with.content(statement.content());
			lead(node, ...node.$trivia.leading(), ...added.map((build) => build()));
			lead(node.content().expression().arguments()[0], line());
			lead(node.content().expression().arguments()[1], comment(' n '));
			return print(node);
		});
		expect(made).toEqual(['', '// one\n', '// one\n', '/* one */ '].map((printed) => `${printed}x(// one\n1, /* n */ 2);`));
	});

	it('keeps text that did not parse beside another node it was moved to, with a comment added there', () => {
		const [one, two] = engine.parse('@@ fn a() {}\nfn b() {}\n').statements();
		const made = two.$with.name(build.identifier('c'));
		lead(made, ...one.$trivia.leading());
		lead(made, ...made.$trivia.leading(), comment(' n '));
		expect([print(made), engine.isErrorNode(made.$trivia.leading()[0])]).toEqual(['@@ /* n */ fn c() {}', true]);
	});

	it('prints a comment of another source as it prints a new one', () => {
		const other = read('/* c */ fn l() {}\n');
		const printed = [comments(other)[0], comments(other.$with.name(build.identifier('g')))[0], comment(' c ')].flatMap((entry) => {
			const [fn, item] = [reader('fn k(a: T) {}\n'), build.tryExpression(build.identifier('x'))];
			lead(fn().parameters()[0], entry);
			lead(item, entry);
			return [[print(fn()), print(fn().$with.name(build.identifier('k'))), print(build.parenthesizedExpression(item))]];
		});
		expect(printed).toEqual([printed[2], printed[2], ['fn k(/* c */ a: T) {}', 'fn k(/* c */ a: T) {}', '(/* c */ x?)']]);
	});

	it('keeps the comments beside it where it stands inside a changed copy of itself', () => {
		const find = (source: string, kind: string): any => engine.parse(source).$query().$descendants.ofType(engine.kinds[kind]).at(0);
		const sum = find('fn f() { a /* c */ + b /* d */; }\n', 'BinaryExpression');
		const parenthesized = find('fn f() { (x) /* t */; }\n', 'ParenthesizedExpression');
		expect([sum.$with.left(sum), edited(sum, (draft) => void (draft.left = sum)), parenthesized.$with.expression(parenthesized)].map(print)).toEqual([
			'a /* c */ + b /* d */ + b /* d */',
			'a /* c */ + b /* d */ + b /* d */',
			'((x) /* t */) /* t */'
		]);
	});

	it('keeps its place in a list edited by a draft, with the comments on the tokens beside it', () => {
		const fn = read('fn k(a: T, /* c */ b: T) {}\n');
		const made = edited(fn, (draft) => {
			draft.parameters = [...draft.parameters, build.parameter({ name: 'z', type: build.identifier('T') })];
		});
		expect(print(made)).toBe('fn k(a: T, /* c */ b: T, z: T) {}');
		const root = engine.parse('fn k(a: T, /* c */ b: T) {}\n');
		update(root.statements()[0], (draft) => {
			draft.parameters = [draft.parameters[1], draft.parameters[0]];
		});
		expect(print(root)).toBe('fn k( /* c */ b: T, a: T) {}');
	});

	it.each(givenBack)('is not made of a node an update gives back to the place it has, %s', (_, give) => {
		const root = engine.parse('fn k() {}\nfn l() { x(); }\nfn m() {}\n');
		const inside = (): any => root.statements()[1].body().statements()[0];
		const held = inside();
		update(root, (draft) => {
			give(draft, root.statements());
			draft.statements[0].name = 'g';
		});
		expect(() => lead(held, comment(' c '))).toThrow('read it again');
		if (nodeStorage === 'object') expect(held.$equals(inside())).toBe(true);
		expect(print(root)).toBe('fn g() {}\nfn l() { x(); }\nfn m() {}');
	});
});

describe.each(['object', 'arena'] as const)('an update of an engine that checks what is stored, in %s storage', (nodeStorage) => {
	it.each<readonly [title: string, language: { readonly createEngine: (options: any) => Promise<any> }, source: string, edit: Callback, printed: string]>([
		['python', python, 'def a(*rest):\n    b\n', ({ parameters }, build) => parameters.push(build.identifier('c')), 'def a(*rest, c):\n    b\n'],
		['rust', rust, 'trait T: Eq + fmt::Debug {}\n', ({ bounds }) => bounds.reverse(), 'trait T: fmt::Debug + Eq {}\n'],
		['typescript', typescript, "import a from 'b' assert { type: 'css' };\n", ({ attributes: { elements } }) => elements.reverse(), "import a from 'b' assert { type: 'css' };\n"]
	])('reads into the items it leaves alone: %s', async (_, language, source, edit, printed) => {
		using engine = await language.createEngine({ nodeStorage, verifyStructure: 'runtime' });
		const root = engine.parse(source);
		update(root.statements()[0], edit);
		expect(String(root)).toBe(printed);
	});
});

describe('the memory of a parsed node and its copy, in arena storage', () => {
	it.each([
		['the original', 0],
		['the copy', 1]
	])('is given back with each, both written to: %s released first', async (_, first) => {
		using engine: any = await rust.createEngine({ nodeStorage: 'arena' });
		const { build } = engine;
		const comment = (text: string): any => build.blockComment(build.blockCommentRegular(text));
		const leaves = (): unknown => {
			const root = engine.parse('/* on */ fn k(/* in */ a: T) {\n    let b = 1;\n}\n');
			const made = root.statements()[0].$with.name(build.identifier('g'));
			for (const node of [root.statements()[0], made]) lead(node.body().statements()[0], comment(' c '));
			const roots = [root, made];
			engine.release(roots[first]);
			expect(String(roots[1 - first])).toContain('/* c */');
			engine.release(roots[1 - first]);
			return engine.diagnostics.arenaMemory();
		};
		const before = leaves();
		expect([leaves(), leaves()]).toEqual([before, before]);
	});

	it.each(givenBack)('is the same for a node an update gives back to the place it has as for the part of the draft at that place, %s', async (_, give) => {
		const taken = async (edit: (draft: any, root: any) => void): Promise<unknown> => {
			using engine: any = await rust.createEngine({ nodeStorage: 'arena' });
			const root = engine.parse('fn k(a: T) { x(); }\n'.repeat(100));
			for (const fn of root.statements()) fn.body();
			update(root, (draft) => {
				edit(draft, root);
				draft.statements[0].name = 'g';
			});
			return engine.diagnostics.arenaMemory();
		};
		expect(await taken((draft, root) => give(draft, root.statements()))).toEqual(await taken((draft) => give(draft, [...draft.statements], (fn) => fn.body)));
	});
});
