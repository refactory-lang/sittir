import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import python from '../../python/src/index.ts';
import rust from '../../rust/src/index.ts';
import typescript from '../../typescript/src/index.ts';
import { parseErrorsOf } from '../src/node-data.ts';
import { updateDraft, withDraft } from '../src/with-draft.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Callback = (draft: any, build: any) => unknown;
const update = updateDraft as (node: any, callback: Callback) => void;
const edited = withDraft as (node: any, callback: Callback) => any;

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
	const read = (source: string): any => engine.parse(source).statements()[0];
	const print = (node: unknown): string => String(node).trimEnd();

	const ways: readonly (readonly [title: string, copy: (node: any) => any])[] = [
		['a setter', (node) => node.$with.name(build.identifier('g'))],
		['a draft', (node) => edited(node, (draft) => void (draft.name = 'g'))],
		['a builder', (node) => build.modItemInline({ name: 'm', body: build.declarationList(node) }).body()[0]]
	];
	const named = (way: string, source: string): string => (way === 'a builder' ? source : source.replace('fn k', 'fn g'));

	describe.each(ways)('that %s made', (way, copy) => {
		it('prints a comment set on a part of it, also when its source holds none', () => {
			const fn = read('fn k(a: T) {}\n');
			const made = copy(fn);
			made.parameters()[0].$trivia.leading(comment(' c '));
			expect([print(made), print(fn)]).toEqual([named(way, 'fn k( /* c */ a: T) {}'), 'fn k(a: T) {}']);
		});

		it.each([
			['line feeds', '\n'],
			['carriage returns with line feeds', '\r\n']
		])('keeps the blank lines of its source, a source of %s', (_, end) => {
			const lines = ['fn k() {', '    a();', '', '    b();', '}'];
			expect(print(copy(read(lines.join(end) + end))).split(/\r?\n/)).toEqual(named(way, lines.join('\n')).split('\n'));
		});

		it('holds a comment written on a part of the node before, and none written after', () => {
			const fn = read('fn k(a: T) {}\n');
			fn.parameters()[0].$trivia.leading(comment(' before '));
			const made = copy(fn);
			fn.parameters()[0].$trivia.leading(comment(' after '));
			expect([comments(made.parameters()[0]).map(String), comments(fn.parameters()[0]).map(String)]).toEqual([['/* before */'], ['/* after */']]);
		});

		it.each([
			['the original', 0],
			['the copy', 1]
		])('and its original each have what is written to them alone, in every handle taken before: %s written first', (_, first) => {
			const root = engine.parse('fn k() {\n    let b = 1;\n}\nfn l( {}\n');
			const fn = root.statements()[0];
			fn.body().statements()[0].$trivia.leading(comment(' before '));
			const nodes = [fn, copy(fn)];
			const bodies = nodes.map((node) => node.body());
			const parts = bodies.map((body) => body.statements()[0]);
			const found = bodies.map((body) => body.$query().$descendants.ofType(engine.kinds.LetDeclaration));
			const errors = bodies.map(parseErrorsOf);
			const handles = (at: number): any[] => [parts[at], bodies[at].statements()[0], nodes[at].body().statements()[0], found[at]!.at(0), bodies[at].$query().$descendants.ofType(engine.kinds.LetDeclaration).at(0)];
			const held = (): string[][] => nodes.map((_node, at) => [...new Set(handles(at).map((part) => comments(part).map(String).join()))]);
			const seen = [held()];
			for (const at of [first, 1 - first]) {
				parts[at].$trivia.leading(comment(` ${at} `));
				seen.push(held());
			}
			const after = [['/* before */'], ['/* before */']];
			after[first] = [`/* ${first} */`];
			expect(seen).toEqual([[['/* before */'], ['/* before */']], after, [['/* 0 */'], ['/* 1 */']]]);
			expect(nodes.map((node) => /\/\*.*\*\//.exec(String(node))?.[0])).toEqual(['/* 0 */', '/* 1 */']);
			expect([errors[0]!.length > 0, bodies.map(parseErrorsOf)]).toEqual([true, [root.$errors, root.$errors]]);
			expect(errors).toEqual([root.$errors, root.$errors]);
		});

		it('is as its original is when it is copied, also from one that has been written to', () => {
			const fn = read('fn k(a: T) {}\n');
			const one = copy(fn);
			const part = (node: any): any => node.parameters()[0];
			part(fn).$trivia.leading(comment(' 1 '));
			const two = copy(fn);
			part(fn).$trivia.leading(comment(' 2 '));
			const three = copy(two);
			part(two).$trivia.leading(comment(' 3 '));
			expect([fn, one, two, three].map((node) => comments(part(node)).map(String).join())).toEqual(['/* 2 */', '', '/* 3 */', '/* 1 */']);
		});

		it.each([
			['inside it', 'fn k(a: T) { b( }\nfn l() {}\n'],
			['after it', 'fn k(a: T) { b() }\nfn l( {}\n'],
			['inside it and after it', 'fn k(a: T) { b( }\nfn l( {}\n']
		])('is printed as its original is where its source has an error %s', (_, source) => {
			const [fn, same] = [read(source), read(source)];
			expect([engine.parse(source).$errors.length > 0, print(copy(fn))]).toEqual([true, print(way === 'a builder' ? fn : same.$with.name(build.identifier('g')))]);
		});

		it('holds copies of the comments of its source, on itself and on its parts', () => {
			const fn = read('/* on */ fn k(/* in */ a: T) {}\n');
			const made = copy(fn);
			for (const [one, other] of [[fn, made], [fn.parameters()[0], made.parameters()[0]]]) {
				const [[held], [own]] = [comments(one), comments(other)];
				expect([String(held), String(own), held.$equals(own), own.$equals(held)]).toEqual([String(held), String(held), false, false]);
			}
		});

		it.each([
			['alone', []],
			['before a new one', [' b ']]
		])('is printed as its original is where a side was given its own comment back, %s', (_, added) => {
			const fn = read('fn k(/* a */ a: T) {}\n');
			const { $trivia } = fn.parameters()[0];
			$trivia.leading(...$trivia.leading(), ...added.map(comment));
			const printed = (node: any): string[] => [{}, { blockComment: { after: engine.kinds.Newline } }].map((options) => print(engine.render(node, options)));
			expect(printed(copy(fn))).toEqual(printed(fn).map((text) => named(way, text)));
			expect(new Set(printed(fn)).size).toBe(2);
		});

		it.each([
			['the original', 0],
			['the copy', 1]
		])('and its original are each printed with their own comments by a render made before both were written: %s written first', (_, first) => {
			const root = engine.parse('fn k(a: T) {}\n');
			const nodes = [root.statements()[0], copy(root.statements()[0])];
			const renders = [root, ...nodes].map((node) => engine.render(node));
			for (const at of [first, 1 - first]) nodes[at].parameters()[0].$trivia.leading(comment(` ${at} `));
			expect(renders.map((render) => /\/\*.*\*\//.exec(String(render))?.[0])).toEqual(['/* 0 */', '/* 0 */', '/* 1 */']);
		});

		it('is printed after the tree it was parsed in is released', () => {
			const root = engine.parse('fn k(a: T) {\n    a();\n\n    b();\n}\n');
			const made = copy(root.statements()[0]);
			const text = String(made);
			engine.release(root);
			for (let n = 0; n < 3; n++) engine.release(engine.parse('fn other(q: Q) { q(); }\n'.repeat(20)));
			expect(String(made)).toBe(text);
		});

		it('names the errors of the source it was parsed from', () => {
			const root = engine.parse('fn k(a: T) { a( }\nfn l() {}\n');
			const made = copy(root.statements()[0]);
			expect(root.$errors.length).toBeGreaterThan(0);
			expect(parseErrorsOf(made.parameters()[0])).toEqual(root.$errors);
		});
	});

	it('has a node of its own at each of two places, also of one that was edited before', () => {
		const fn = read('/* on */ fn k(/* in */ a: T) {}\n').$with.name(build.identifier('g'));
		const [one, other] = build.sourceFile({ statements: [fn, fn] }).statements();
		one.parameters()[0].$trivia.leading(comment(' c '));
		expect([one, other].map(print)).toEqual(['/* on */ fn g( /* c */ a: T) {}', '/* on */ fn g(/* in */ a: T) {}']);
	});

	it.each([
		['a copy of one that was written to', (fn: any) => fn.$with.name(build.identifier('g')), (one: any) => one.$with.name(build.identifier('h'))],
		['the original, copied before and after', (fn: any) => (build.declarationList(fn), fn), (fn: any) => (build.declarationList(fn), fn)]
	])('keeps the comments its source has beside one added to them: %s', (_, first, second) => {
		const one = first(read('fn k(/* a */ a: T, b: T) {}\n'));
		one.parameters()[1].$trivia.leading(comment(' b '));
		const part = second(one).parameters()[0];
		for (const text of [' c ', ' d ']) part.$trivia.leading(...part.$trivia.leading(), comment(text));
		expect(comments(part).map(String)).toEqual(['/* a */', '/* c */', '/* d */']);
	});

	it('prints a comment set in its content with a blank before it, also under a comment that ends its line', () => {
		const line = build.lineComment(' one');
		const above: readonly (readonly [source: string, added: readonly unknown[]])[] = [['', []], ['// one\n    ', []], ['', [line]], ['/* one */ ', []]];
		const made = above.map(([source, added]) => {
			const statement = read(`fn f() {\n    ${source}x(1, 2);\n}\n`).body().statements()[0];
			const node = statement.$with.content(statement.content());
			node.$trivia.leading(...node.$trivia.leading(), ...added);
			const [one, two] = node.content().expression().arguments();
			one.$trivia.leading(line);
			two.$trivia.leading(comment(' n '));
			return print(node);
		});
		expect(made).toEqual(['', '// one\n', '// one\n', '/* one */ '].map((printed) => `${printed}x( // one\n1, /* n */ 2);`));
	});

	it('keeps text that did not parse beside another node it was moved to, with a comment added there', () => {
		const [one, two] = engine.parse('@@ fn a() {}\nfn b() {}\n').statements();
		const made = two.$with.name(build.identifier('c'));
		made.$trivia.leading(...one.$trivia.leading());
		made.$trivia.leading(...made.$trivia.leading(), comment(' n '));
		expect([print(made), engine.isErrorNode(made.$trivia.leading()[0])]).toEqual(['@@ /* n */ fn c() {}', true]);
	});

	it('prints a comment of another source as it prints a new one', () => {
		const other = read('/* c */ fn l() {}\n');
		const printed = [comments(other)[0], comments(other.$with.name(build.identifier('g')))[0], comment(' c ')].flatMap((entry) => {
			const [fn, item] = [read('fn k(a: T) {}\n'), build.tryExpression(build.identifier('x'))];
			fn.parameters()[0].$trivia.leading(entry);
			item.$trivia.leading(entry);
			return [[print(fn), print(fn.$with.name(build.identifier('k'))), print(build.parenthesizedExpression(item))]];
		});
		expect(printed).toEqual([printed[2], printed[2], ['fn k( /* c */ a: T) {}', 'fn k( /* c */ a: T) {}', '(/* c */ x?)']]);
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
		const held = root.statements()[1].body().statements()[0];
		update(root, (draft) => {
			give(draft, root.statements());
			draft.statements[0].name = 'g';
		});
		const write = (): void => void held.$trivia.leading(comment(' c '));
		if (nodeStorage === 'arena') expect(write).toThrow('read it again');
		else write();
		expect(print(root)).toBe(`fn g() {}\n\nfn l() { ${nodeStorage === 'arena' ? '' : '/* c */ '}x(); }\n\nfn m() {}`);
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
			for (const node of [root.statements()[0], made]) node.body().statements()[0].$trivia.leading(comment(' c '));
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
