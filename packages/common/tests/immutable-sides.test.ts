import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Engine } from '@sittir/types';
import csharp from '../../csharp/src/index.ts';
import go from '../../go/src/index.ts';
import java from '../../java/src/index.ts';
import rust, { type RustAPI } from '../../rust/src/index.ts';
import { updateDraft, withDraft } from '../src/with-draft.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Side = 'leading' | 'trailing';

describe.each(['object', 'arena'] as const)('the comments of an edited node in %s storage', (nodeStorage) => {
	let engine: Engine<RustAPI>;
	beforeAll(async () => void (engine = await rust.createEngine({ nodeStorage })));
	afterAll(() => engine.dispose());

	const statement = (source: string): any => (engine.parse(source) as any).statements()[0];
	const block = (): any => statement('fn f() {\n    vprintf(fmt)\n    // CHECK\n}\n').body();
	const letOf = (value: string): any => statement(`fn f() { let a = ${value}; }`).body().statements()[0];
	const array = (): any => letOf('/* 1 */ [1, 2, /* end */] /* 7 */').value();
	const comments = (node: any, side: Side): string[] => node.$trivia[side]().filter((entry: unknown) => typeof entry === 'object').map((entry: unknown) => String(entry).trim());
	const g = (): any => engine.build.identifier('g');
	const nine = (): any => engine.build.integerLiteral(9);
	const comment = (body: string): any => engine.build.blockComment(body);
	const list = (...items: unknown[]): any => (engine.build as any).arrayExpressionListElements(...items);
	const cleared = (node: any, side: Side): any => withDraft(node, (draft: any) => draft.$trivia.with({ [side]: [] }));
	const byBoth = (edit: (node: any) => unknown, draftEdit: (draft: any) => void): readonly (readonly [string, (node: any) => any])[] => [
		['a setter', edit],
		['a draft', (node) => withDraft(node, draftEdit)]
	];
	const editsOfArray = byBoth((node) => node.$with.elements(nine()), (draft) => void draft.elements.splice(0, 2, nine()));

	it('are those it was read with, while it stands alone', () => {
		expect(comments(block().trailingExpression().$with.function(g()), 'trailing')).toEqual(['// CHECK']);
	});

	const inHolder: readonly (readonly [string, () => any])[] = [
		['by a setter', () => { const node = block(); return node.$with.trailingExpression(node.trailingExpression().$with.function(g())); }],
		['by a draft', () => withDraft(block(), (draft: any) => (draft.trailingExpression.function = g()))]
	];

	it.each(inHolder)('are printed where %s placed it in another node', (_, place) => {
		expect(String(place())).toBe('{\n    g(fmt)\n    // CHECK\n}');
	});

	it.each(inHolder)('are read where %s placed it in another node', (_, place) => {
		expect(comments(place().trailingExpression(), 'trailing')).toEqual(['// CHECK']);
	});

	it.each(editsOfArray)('stay on each side of it and of the list in it through %s', (_, edit) => {
		const made = edit(array());
		expect([comments(made, 'leading'), comments(made, 'trailing'), String(made)]).toEqual([['/* 1 */'], ['/* 7 */'], '/* 1 */ [9, /* end */] /* 7 */']);
	});

	it.each([
		['leading', [[], ['/* 7 */'], '[9, /* end */] /* 7 */']],
		['trailing', [['/* 1 */'], [], '/* 1 */ [9, /* end */]']]
	] as const)('stay on the other side of it when its %s side was cleared before the edit', (side, expected) => {
		for (const [, edit] of editsOfArray) {
			const made = edit(cleared(array(), side));
			expect([comments(made, 'leading'), comments(made, 'trailing'), String(made)]).toEqual(expected);
		}
	});

	it.each(['leading', 'trailing'] as const)('are its own: a comment then set on the %s side of the node it was edited from is not on it, nor one set on it on that node', (side) => {
		for (const source of ['/* 1 */ [1, 2] /* 7 */', '[1, 2]']) {
			const input = letOf(source).value();
			const made = input.$with.elements(nine());
			const before = [comments(made, side), String(made)];
			input.$trivia[side](comment(' input '));
			expect([comments(made, side), String(made)]).toEqual(before);
			made.$trivia[side](comment(' made '));
			expect([comments(input, side), comments(made, side)]).toEqual([['/* input */'], ['/* made */']]);
		}
	});

	it('stay with the keyword they are beside, and go with it when it is turned off', () => {
		const item = statement('async /* b */ unsafe /* c */ fn f() {}');
		expect([
			String(item.$with.name(g())),
			String(item.$with.async(false)),
			String(item.$with.async(false).$with.async(true))
		]).toEqual(['async /* b */ unsafe /* c */ fn g() {}', 'unsafe /* c */ fn f() {}', 'async unsafe /* c */ fn f() {}']);
	});

	it('stay with the second of two equal tokens when the first goes', () => {
		const made: any = withDraft(statement('fn f() {\n    /* a */ ;\n    /* b */ ;\n    x();\n}\n').body(), (draft: any) => void draft.statements.shift());
		const again = made.$with.trailingExpression(g());
		expect([String(made), String(again)]).toEqual(['{\n    /* b */ ;\n    x();\n}', '{\n    /* b */ ;\n    x();\n    g\n}']);
	});

	it.each([
		['read from source', () => letOf('[a /* x */, /* y */ b, c]').value().$with.elements(nine(), nine()).$with.elements(...letOf('[a /* x */, /* y */ b, c]').value().elements())],
		['built', () => {
			const made = engine.build.arrayExpression.list(...['a', 'b', 'c'].map((name) => engine.build.identifier(name) as never)) as any;
			const [a, b] = [...made.elements()];
			a.$trivia.trailing(comment(' x '));
			b.$trivia.leading(comment(' y '));
			return made;
		}]
	])('go with the leaves of a list %s when it is put in another order, by a setter or a draft', (_, listed) => {
		const reversed = (made: any): string => String(made).replace(/\s+/g, ' ');
		const node = listed();
		expect([reversed(node.$with.elements(...[...node.elements()].reverse())), reversed(withDraft(node, (draft: any) => void draft.elements.reverse()))]).toEqual(Array(2).fill('[c, /* y */ b, a /* x */]'));
	});

	it('go with a leaf placed in another node, once for each place', () => {
		const { build } = engine as any;
		const call = build.callExpression({ function: build.identifier('x'), arguments: build.arguments() });
		const leaf = call.function();
		leaf.$trivia.leading(comment(' c '));
		expect(String(build.callExpression({ function: g(), arguments: build.arguments(leaf, leaf) }))).toBe('g(/* c */ x, /* c */ x)');
	});

	it('are on a leaf that stands alone', () => {
		const leaf: any = engine.parse('fn f() { g(/* p */ x /* q */); }').$query().$descendants.ofType(rust.kinds.Identifier).at(2);
		expect([comments(leaf, 'leading'), comments(leaf, 'trailing'), String(leaf)]).toEqual([['/* p */'], ['/* q */'], '/* p */ x /* q */']);
	});

	const filled = byBoth(
		(node) => node.$with.statements((engine.build as any).expressionStatement.withSemi(g())),
		(draft) => void draft.statements.push((engine.build as any).expressionStatement.withSemi(g()))
	);

	it.each(filled)('refuse %s that would leave one inside it beside a child', (_, fill) => {
		const body = statement('fn f() { /* only */ }').body();
		expect(() => fill(body)).toThrow('trivia: block holds inner comments; move them to leading/trailing on the new child');
		expect(String(body)).toBe('{ /* only */ }');
	});

	it.each([
		['whose last item a separator follows', '() => {};', '() => {}; /* c */'],
		['whose last item ends it', '() => {}', '() => {} /* c */']
	])('past the bracket of a list %s stay with the list', (_, rules, kept) => {
		const made = statement(`macro_rules! m [\n    ${rules}\n]/* c */;\n`);
		expect([made.$with.name(g()), made.$with.macroRules(...made.macroRules())].map(String)).toEqual([`macro_rules! g[${kept}];`, `macro_rules! m[\n    ${kept}\n];`]);
	});

	describe('a new list in the place of the one it held', () => {
		it('has the comments and the last separator of the one it replaces', () => {
			expect(String(array().$with.elements(list(nine())))).toBe('/* 1 */ [9, /* end */] /* 7 */');
			expect(String(letOf('[1, 2,]').value().$with.elements(list(nine())))).toBe('[9,]');
		});

		it('keeps its own comments, and none where it was given none', () => {
			const own = list(nine());
			own.$trivia.trailing(comment(' own '));
			expect(String(array().$with.elements(own))).toBe('/* 1 */ [9, /* own */] /* 7 */');
			expect(String(array().$with.elements(cleared(list(nine()), 'trailing')))).toBe('/* 1 */ [9,] /* 7 */');
		});

		it.each(['leading', 'trailing'] as const)('has its own comments apart from the one it replaces, on its %s side', (side) => {
			const statementOf = letOf('/* 1 */ [1, 2] /* 7 */');
			const replaced = statementOf.value();
			const made = statementOf.$with.value(engine.build.arrayExpression.list(nine()));
			const before = String(made);
			replaced.$trivia[side](comment(' late '));
			expect(String(made)).toBe(before);
			expect(comments(made.value(), side)).toEqual([side === 'leading' ? '/* 1 */' : '/* 7 */']);
		});

		it('has the comments beside its keywords of the one it replaces', () => {
			const closure = letOf('async /* k */ move || x');
			const fresh = (engine.build as any).closureExpression.expr({ async: true, move: true, parameters: engine.build.closureParameters(), body: g() });
			expect(String(closure.$with.value(fresh))).toBe('let a = async /* k */ move | | g;');
		});

		it('is that place from then on, with the comments it has there', () => {
			const given = list(nine());
			const whole = engine.build.arrayExpression.list(nine());
			array().$with.elements(given);
			letOf('/* 1 */ [1, 2] /* 7 */').$with.value(whole);
			expect([String(given), String(whole)]).toEqual(['9, /* end */', '/* 1 */ [9] /* 7 */']);
		});

		it('is a copy there when another tree holds it already, which that leaves as it was', () => {
			const given = list(nine());
			const own = engine.build.arrayExpression.list(given);
			const whole = engine.build.letDeclaration({ name: g(), value: engine.build.arrayExpression.list(nine()) });
			const value = whole.value();
			array().$with.elements(given);
			letOf('/* 1 */ [1, 2] /* 7 */').$with.value(value);
			expect([given, own, value, whole].map(String)).toEqual(['9', '[9]', '[9]', 'let g = [9];']);
		});
	});
});

describe.each(['object', 'arena'] as const)('what a parse could not read between two words of a node in %s storage', (nodeStorage) => {
	const nodeOf = (engine: any, source: string, kind: number): any => engine.parse(source).$query().$descendants.ofType(kind).at(0);
	const unread = (node: any): string[] => node.$trivia.inner().filter((entry: unknown) => typeof entry === 'object').map(String);

	it.each([
		['a setter', (node: any, value: any) => node.$with.expression(value)],
		['a draft', (node: any, value: any) => withDraft(node, (draft: any) => (draft.expression = value))]
	] as const)('stays in the node through %s, and through a second one', async (_, edit) => {
		using engine: any = await csharp.createEngine({ nodeStorage });
		const once = edit(nodeOf(engine, 'class A { IEnumerable<int> M() { yield $$$ return x; } }', csharp.kinds.YieldStatement), engine.build.identifier('y'));
		const twice = edit(once, engine.build.identifier('z'));
		expect([once, twice].map((made) => [String(made), unread(made)])).toEqual([['yield $$$ return y;', ['$$$']], ['yield $$$ return z;', ['$$$']]]);
	});

	it('goes inside the brackets of a list set with items', async () => {
		using engine: any = await go.createEngine({ nodeStorage });
		const node = nodeOf(engine, 'package p\n\nfunc f() {\n\tselect $$$ {\n\tcase <-c:\n\t}\n}\n', go.kinds.SelectStatement);
		expect(String(node.$with.elements(...node.elements()))).toBe('select { $$$ case <-c:\n}');
	});

	it('is not left beside the first child of a node that had none', async () => {
		using engine: any = await rust.createEngine({ nodeStorage });
		const node = nodeOf(engine, 'fn f() { $$$ }', rust.kinds.Block);
		expect(() => node.$with.trailingExpression(engine.build.identifier('g'))).toThrow('trivia: block holds inner comments; move them to leading/trailing on the new child');
	});
});

describe.each(['object', 'arena'] as const)('the comments of a text between delimiters in %s storage', (nodeStorage) => {
	it.each([
		['a setter', (node: any) => node.$with.elements(...node.elements(), ...node.elements())],
		['a draft', (node: any) => withDraft(node, (draft: any) => void draft.elements.push(...node.elements()))]
	] as const)('stay beside it through %s, which its content is checked without', async (_, edit) => {
		using engine: any = await java.createEngine({ nodeStorage });
		const source = 'class A { String s = f(/* 1 */ """\na "b" c\n""" /* 2 */, x); }';
		const node = engine.parse(source).$query().$descendants.ofType(java.kinds.StringLiteralTextBlock).at(0);
		expect(String(edit(node))).toBe('/* 1 */ """\na "b" c\na "b" c\n""" /* 2 */');
	});
});

describe('a comment of a read that is placed on another node or carried by an edit', () => {
	const commentOf = (node: any): any => node.$trivia.leading().find((entry: unknown) => typeof entry === 'object');
	const read = (comment: any): unknown => {
		const content = comment.content?.();
		const doc = content?.doc?.();
		return [comment, content, doc].map((node) => (node === undefined ? undefined : [node.$type, String(node), node.$text?.()]));
	};
	const placed = (engine: any, comment: unknown): any => {
		const host = engine.build.expressionStatement.withSemi(engine.build.identifier('y'));
		host.$trivia.leading(comment);
		return host;
	};
	const forms = ['// line', '//', '////', '/// outer', '///', '//! inner', '/* block */', '/**/', '/***/', '/** outer */', '/*! inner */', '/* two\n   lines */', '/** é 😀 */', '/// a\r', '/* a\r\nb */'];

	describe.each(['object', 'arena'] as const)('in %s storage', (nodeStorage) => {
		it.each(forms)('reads and prints as it did, after its read is released: %j', async (text) => {
			using engine: any = await rust.createEngine({ nodeStorage });
			const root = engine.parse(`fn a() {}\n${text}\nfn f() {}\n`);
			const from = root.statements()[1];
			const was = read(commentOf(from));
			const made = [placed(engine, commentOf(from)), from.$with.name(engine.build.identifier('h'))];
			const printed = made.map(String);
			engine.release(root);
			expect(printed[1]).toBe(`${text.replaceAll('\r', '')}\nfn h() {}`);
			expect([made.map((node) => read(commentOf(node))), made.map(String)]).toEqual([[was, was], printed]);
		});

		it.each([
			['/// doc', (build: any) => build.lineComment.docOuter(' doc\n')],
			['//! doc', (build: any) => build.lineComment.docInner(' doc\n')],
			['// line', (build: any) => build.lineComment.regular(' line')],
			['/** doc */', (build: any) => build.blockComment.docOuter(' doc ')],
			['/*! doc */', (build: any) => build.blockComment.docInner(' doc ')],
			['/* block */', (build: any) => build.blockComment.regular(' block ')]
		] as const)('reads and prints as the one a builder makes: %s', async (text, make) => {
			using engine: any = await rust.createEngine({ nodeStorage });
			const given = placed(engine, commentOf(engine.parse(`fn a() {}\n${text}\nfn f() {}\n`).statements()[1]));
			const built = placed(engine, make(engine.build));
			expect([String(given), read(commentOf(given))]).toEqual([String(built), read(commentOf(built))]);
		});
	});

	describe('when a write of its own side gives it back beside a new one', () => {
		const source = 'fn a() {}\n/// one\n// two\nfn /* three */ f(b: /* four */ T) {}\n';
		const parsed = (engine: any): any => engine.parse(source).statements()[1];
		const edited = (engine: any): any => parsed(engine).$with.body(engine.build.block({ statements: [] }));
		const comments = (node: any): any[] => node.$trivia.leading().filter((entry: unknown) => typeof entry === 'object');
		const nodes: readonly (readonly [string, (engine: any) => any, number])[] = [
			['a parsed node', parsed, 2],
			['an edited node', edited, 2],
			['a leaf of a parsed node', (engine) => parsed(engine).name(), 1],
			['a leaf of an edited node', (engine) => edited(engine).name(), 1],
			['a type of an edited node', (engine) => edited(engine).parameters()[0].type(), 1]
		];

		describe.each(['object', 'arena'] as const)('in %s storage', (nodeStorage) => {
			it.each(nodes)('stays the comment it was, on %s', async (_, make, held) => {
				using engine: any = await rust.createEngine({ nodeStorage });
				const node = make(engine);
				const was = comments(node);
				node.$trivia.leading(engine.build.blockComment(' new '), ...node.$trivia.leading());
				const now = comments(node);
				expect([was.length, now.map(String), now.slice(1).map((comment, n) => comment.$equals(was[n]))]).toEqual([held, ['/* new */', ...was.map(String)], was.map(() => true)]);
			});

			it.each(nodes.filter(([on]) => on.includes('parsed')))('is that comment again when a second write gives back what the first took away, on %s', async (_, make) => {
				using engine: any = await rust.createEngine({ nodeStorage });
				const node = make(engine);
				const was = comments(node);
				node.$trivia.leading(engine.build.blockComment(' new '));
				node.$trivia.leading(...was);
				expect(comments(node).map((comment, n) => comment.$equals(was[n]))).toEqual(was.map(() => true));
			});
		});

		it('is not copied in arena storage: the new one is all the write adds', async () => {
			using engine: any = await rust.createEngine({ nodeStorage: 'arena' });
			const live = (): number => engine.diagnostics.arenaMemory().live;
			const node = edited(engine);
			const given = node.$trivia.leading();
			const before = live();
			const added = engine.build.blockComment(' new ');
			const made = live() - before;
			node.$trivia.leading(added, ...given);
			expect([made > 0, live() - before]).toEqual([true, made]);
		});
	});

	it('is a record of its own at each place in arena storage, as the one a builder makes is', async () => {
		using engine: any = await rust.createEngine({ nodeStorage: 'arena' });
		const live = (): number => engine.diagnostics.arenaMemory().live;
		const given = commentOf(engine.parse('fn a() {}\n/// doc\nfn f() {}\n').statements()[1]);
		const count = (comment: () => unknown): number => {
			const before = live();
			placed(engine, comment());
			return live() - before;
		};
		expect(count(() => given)).toBe(count(() => engine.build.lineComment.docOuter(' doc')));
		const [one, two] = [placed(engine, given), placed(engine, given)].map(commentOf);
		expect([one.$equals(one), one.$equals(two), given.$equals(one)]).toEqual([true, false, false]);
	});

	it('keeps none of the source it was read from in arena storage', async () => {
		using engine: any = await rust.createEngine({ nodeStorage: 'arena' });
		const bytes = (): number => engine.diagnostics.arenaMemory().chunks;
		const root = engine.parse(`/* ${'x'.repeat(2 ** 20)} */\nfn a() {}\n/// doc\nfn f() {}\n`);
		const host = placed(engine, commentOf(root.statements()[1]));
		const held = bytes();
		engine.release(root);
		expect([String(host), held > 2 ** 20, bytes() < 2 ** 16]).toEqual(['/// doc\ny;', true, true]);
	});
});

describe.each(['object', 'arena'] as const)('a directive of a C# file, whose spaces and own comment are in none of its slots, in %s storage', (nodeStorage) => {
	const directives = '#pragma  warning disable 414,3021 // why\n#line (1, 1) - (1, 3) 1 "a.cs"\n#region  a';
	const file = (inside: string): string => `class A {\n  void M() {\n${inside}\n  }\n}\n`;
	const bodyOf = (root: any): any => root.topLevelItems()[0].declarationListBody().body()[0].body();
	const read = (node: any): unknown => node.$trivia.inner().filter((entry: unknown) => typeof entry === 'object').map((entry: any) => [entry.$type, String(entry), String(entry.content())]);

	it('reads and prints as it did through an edit, an edit of that and on another node, after its read is released', async () => {
		using engine: any = await csharp.createEngine({ nodeStorage });
		const root = engine.parse(file(directives));
		const body = bodyOf(root);
		const was = read(body);
		const edited = body.$with.statements();
		const other = bodyOf(engine.parse(file('')));
		other.$trivia.inner(...body.$trivia.inner());
		const made = [edited, edited.$with.statements(), other];
		engine.release(root);
		const printed = `{\n${directives.replace(/^/gm, '    ')}\n}`;
		expect([made.map(String), made.map(read)]).toEqual([[printed, printed, printed], [was, was, was]]);
	});
});

describe.each(['object', 'arena'] as const)('the blank start and the last line break of a document of comments alone, or of text that did not parse, in %s storage', (nodeStorage) => {
	const edit = (root: any): any => root.$with.statements();
	const documents = ['//! doc', '//! doc\n', '\n//! doc\n', '\n\n/* c */', ' /* c */ ', '//! a\n\n//! b\n', '#', '\n#\n', '\n\n) a', '\n// c\n#\n', ' # '];

	it.each(documents)('stay as the source has them through an edit, and an edit of that: %j', async (source) => {
		using engine: any = await rust.createEngine({ nodeStorage });
		const edited = edit(engine.parse(source));
		expect([String(edited), String(edit(edited))]).toEqual([source, source]);
	});

	const source = '\n/* a */\n/* b */\n/* c */';
	const picks: readonly (readonly [string, (own: readonly unknown[], engine: any) => readonly unknown[], string])[] = [
		['all of them', (own) => own, source],
		['all but the first', (own) => own.slice(1), '/* b */\n/* c */'],
		['all but the last', (own) => own.slice(0, -1), '\n/* a */\n/* b */\n'],
		['a new one too', (own, { build }) => [...own, build.blockComment(' d ')], '/* a */\n/* b */\n/* c */\n/* d */\n']
	];

	it.each(picks)('stay at an end whose comment is given back, unless a new one is given: %s', async (_, pick, printed) => {
		using engine: any = await rust.createEngine({ nodeStorage });
		const read = (): any => engine.parse(source);
		const given = (document: any): any => document.$trivia.inner(...pick(document.$trivia.inner(), engine));
		expect([given(read()), edit(given(read())), given(edit(read())), edit(given(edit(read())))].map(String)).toEqual([printed, printed, printed, printed]);
	});

	it.each([...picks, ['all of them in another order', (own: readonly unknown[]) => own.toReversed(), '\n/* c */\n/* b */\n/* a */'], ['one of them twice', (own: readonly unknown[]) => [own[0], ...own], '/* a */\n/* a */\n/* b */\n/* c */\n']] as typeof picks)('stay at an end whose comment a draft gives back: %s', async (_, pick, printed) => {
		using engine: any = await rust.createEngine({ nodeStorage });
		const give = (draft: any): void => draft.$trivia.with({ inner: pick(draft.$trivia.inner(), engine) });
		const [read, edited, updated] = [engine.parse(source), edit(engine.parse(source)), engine.parse(source)];
		updateDraft(updated, give);
		expect([withDraft(read, give), withDraft(edited, give), updated, read, edited].map(String)).toEqual([printed, printed, printed, source, source]);
	});

	it("are the document's own, so a comment of it placed in another brings none", async () => {
		using engine: any = await rust.createEngine({ nodeStorage });
		const made = engine.build.sourceFile({ statements: [] });
		made.$trivia.inner(...engine.parse('\n\n/* a */').$trivia.inner());
		expect(String(made)).toBe('/* a */\n');
	});
});

describe('the records an edit writes in arena storage', () => {
	const leftBy = (engine: any, edit: () => object): number => {
		const live = (): number => engine.diagnostics.arenaMemory().live;
		engine.release(edit());
		const before = live();
		engine.release(edit());
		return live() - before;
	};

	it('go when the edited node is released', async () => {
		using engine: any = await rust.createEngine({ nodeStorage: 'arena' });
		const { build } = engine;
		const nine = (): any => build.integerLiteral(9);
		const statement = engine.parse('fn f() { let a = /* 1 */ [1, 2, /* end */] /* 7 */; }').statements()[0].body().statements()[0];
		const given = (donor: any, edit: (donor: any) => any): any => {
			const made = edit(donor);
			engine.release(donor);
			return made;
		};
		expect({
			items: leftBy(engine, () => statement.value().$with.elements(nine())),
			list: leftBy(engine, () => given(build.arrayExpressionListElements(nine()), (list) => statement.value().$with.elements(list))),
			value: leftBy(engine, () => given(build.arrayExpression.list(nine()), (array) => statement.$with.value(array))),
			draft: leftBy(engine, () => withDraft(statement.value(), (draft: any) => (draft.elements[0] = nine())))
		}).toEqual({ items: 0, list: 0, value: 0, draft: 0 });
	});

	it('go when the setter made the list that took the place of the one it held', async () => {
		using engine: any = await csharp.createEngine({ nodeStorage: 'arena' });
		const source = 'unsafe class A { delegate* unmanaged[Cdecl, Stdcall] /* 1 */ <int> f; }';
		const node = engine.parse(source).$query().$descendants.ofType(csharp.kinds.CallingConvention).at(0);
		const edit = (): any => node.$with.callingConventionArm(...node.callingConventionArm().elements());
		expect([String(edit()), leftBy(engine, edit)]).toEqual(['unmanaged [Cdecl, Stdcall] /* 1 */', 0]);
	});
});
