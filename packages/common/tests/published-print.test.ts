// A print that was published takes the place of the text its tree was read
// from: the tree then prints, and takes its next edit, as a read of that print
// would.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import go from '@semmetree/go';
import java from '@semmetree/java';
import python from '@semmetree/python';
import rust from '@semmetree/rust';
import typescript from '@semmetree/typescript';
import { Delimiter } from '@semmetree/common/utils';
import { publication } from '../src/built-arena.ts';
import { arenaRefOf } from '../src/built-ref.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const LANGUAGES: Record<string, any> = { go, java, python, rust, typescript };
const opened = async (language: string): Promise<any> => LANGUAGES[language].createEngine({ nodeStorage: 'arena' });
const standsAsRead = (node: object): boolean => {
	const { arena, at } = arenaRefOf(node)!;
	return arena.standsAsRead(at!);
};

beforeAll(() => void (publication.on = true));
afterAll(() => void (publication.on = false));

describe('a tree whose print was published', () => {
	it('prints a change inside a built node it holds, made through that node', async () => {
		using engine = await opened('python');
		const { build } = engine;
		const item = build.attribute({ object: build.identifier('m'), property: build.identifier('n') });
		const made = engine.parse('class C(a, b):\n    pass\n').statements()[0].$with.bases({ delimiter: Delimiter.Trailing }, item);
		expect(String(made)).toBe('class C(m.n,):\n    pass');
		expect(standsAsRead(made)).toBe(true);
		item.$update((draft: any) => void (draft.property = build.identifier('z')));
		expect(String(made)).toBe('class C(m.z,):\n    pass');
	});

	it('prints a comment written on a built node it holds', async () => {
		using engine = await opened('rust');
		const { build } = engine;
		const root = engine.parse('fn f() {\n    x;\n    y;\n}\n');
		const block = (): any => root.statements()[0].body();
		block().$update((draft: any) => void (draft.statements[0] = build.expressionStatement.terminated(build.identifier('w'))));
		expect(String(root)).toBe('fn f() {\n    w;\n    y;\n}\n');
		block().statements()[0].$update((draft: any) => void (draft.$trivia.leading = [build.lineComment(' note')]));
		expect(String(root)).toBe('fn f() {\n    // note\n    w;\n    y;\n}\n');
	});

	it('is published again once a comment was written inside a built node it holds', async () => {
		using engine = await opened('rust');
		const { build } = engine;
		const root = engine.parse('fn f() { x }\nfn g() {}\n');
		const fn = (): any => root.statements()[0];
		fn().$update((draft: any) => void (draft.body = build.block({ statements: [] })));
		expect(String(root)).toBe('fn f() {}\nfn g() {}\n');
		fn()
			.body()
			.$update((draft: any) => void (draft.$trivia.inner = [build.blockComment(build.blockCommentRegular(' n '))]));
		expect(String(root)).toBe('fn f() {\n    /* n */\n}\nfn g() {}\n');
		expect([root, fn()].map(standsAsRead)).toEqual([true, true]);
	});

	describe.each([
		['leading', '/* c */ g()'],
		['trailing', 'g() /* c */']
	])('with a %s comment on a built node', (side, spelled) => {
		const commented = ({ build }: any): any => {
			const made = build.callExpression({ function: build.identifier('g'), arguments: [] });
			made.$update((draft: any) => void (draft.$trivia[side] = [build.blockComment(build.blockCommentRegular(' c '))]));
			return made;
		};

		it('takes an edit beside it', async () => {
			using engine = await opened('rust');
			const root = engine.parse('fn f() { h(a, x, b); }\n');
			const call = (): any => root.statements()[0].body().statements()[0].content().expression();
			call().$update((draft: any) => void (draft.arguments[1] = commented(engine)));
			expect(String(root)).toBe(`fn f() { h(a, ${spelled}, b); }\n`);
			expect(standsAsRead(root)).toBe(true);
			call().$update((draft: any) => void (draft.arguments[2] = engine.build.identifier('d')));
			expect(String(root)).toBe(`fn f() { h(a, ${spelled}, d); }\n`);
		});

		it('keeps it where it stands at an edge of a node that moves', async () => {
			using engine = await opened('rust');
			const root = engine.parse('fn f() { h(a, x + y, b); }\n');
			const call = (): any => root.statements()[0].body().statements()[0].content().expression();
			call().$update((draft: any) => void (draft.arguments[1].expression[side === 'leading' ? 'left' : 'right'] = commented(engine)));
			const sum = side === 'leading' ? `${spelled} + y` : `x + ${spelled}`;
			expect(String(root)).toBe(`fn f() { h(a, ${sum}, b); }\n`);
			call().$update((draft: any) => void draft.arguments.reverse());
			expect(String(root)).toBe(`fn f() { h(b, ${sum}, a); }\n`);
		});
	});

	it('holds a new item past as many as one address counts words', async () => {
		using engine = await opened('typescript');
		const root = engine.parse(`const a = [${Array.from({ length: 70_000 }, (_, n) => n).join(', ')}];\n`);
		const list = (): any => root.statements()[0].declarators()[0].value();
		const put = (text: string): void => list().$update((draft: any) => void (draft.elements[69_999] = engine.build.number(text)));
		put('7');
		expect(String(root).endsWith(' 69998, 7];\n')).toBe(true);
		expect(standsAsRead(root)).toBe(true);
		put('8');
		expect(String(root).endsWith(' 69998, 8];\n')).toBe(true);
	});

	it('that is a file prints a comment of its own once', async () => {
		using engine = await opened('rust');
		const root = engine.parse('\nfn f() {}\n');
		root.$update((draft: any) => void (draft.$trivia.leading = [engine.build.lineComment(' head')]));
		const printed = String(root);
		expect(printed.match(/head/g)).toEqual(['head']);
		expect(String(root)).toBe(printed);
	});

	it.each([
		['the last line kept', (items: any[]) => void items.shift()],
		['the last line gone', (items: any[]) => void items.pop()],
		['its lines reversed', (items: any[]) => void items.reverse()]
	])('that is a file takes a comment after its last line as a read of it does, with %s', async (_how, edit) => {
		using engine = await opened('rust');
		const root = engine.parse('\n&a;\n&b;\n&c;\n');
		root.$update((draft: any) => edit(draft.statements));
		const printed = String(root);
		expect(standsAsRead(root)).toBe(true);
		const [published, fresh] = [root, engine.parse(printed)];
		for (const file of [published, fresh]) file.$update((draft: any) => void (draft.$trivia.trailing = [engine.build.lineComment(' end')]));
		expect(String(published)).toBe(String(fresh));
	});

	it('keeps the gaps of that print where a later one is given options, as a read of it does', async () => {
		using engine = await opened('rust');
		const { build, kinds } = engine;
		const root = engine.parse('fn k(a: T) {}\n');
		root.statements()[0].parameters()[0].$update((draft: any) => void (draft.$trivia.leading = [build.blockComment(build.blockCommentRegular(' c '))]));
		const print = (node: object): string => String(engine.render(node, { blockComment: { after: kinds.Newline } }));
		expect(print(root)).toBe('fn k(/* c */\na: T) {}\n');
		const printed = String(root);
		expect(printed).toBe('fn k(/* c */ a: T) {}\n');
		expect([print(root), print(engine.parse(printed))]).toEqual([printed, printed]);
	});

	it.each([65_533, 65_534, 65_535, 65_540])('ends a list of %i bytes that has a delimiter of its own at its last value, where a comment stands behind that', async (length) => {
		using engine = await opened('python');
		const last = 'z'.repeat(length - 3);
		const root = engine.parse(`a; b; ${last} # bye\nc\n`);
		const line = (): any => root.statements()[0].statements();
		const made = line().$with.items({ delimiter: Delimiter.None }, ...[...line().items()].slice(1));
		root.$update((draft: any) => void (draft.statements[0].statements = made));
		expect(String(root)).toBe(`b; ${last} # bye\nc\n`);
		const { arena, at } = arenaRefOf(line())!;
		expect(arena.standingText(at!)).toBe(`b; ${last}`);
		line().$update((draft: any) => void draft.items.shift());
		expect(String(root)).toBe(`${last} # bye\nc\n`);
	});

	it('that is no file prints its own comments once', async () => {
		using engine = await opened('rust');
		const made = engine.parse('// lead\nfn f() {} // trail\n').statements()[0].$withEdits((draft: any) => void (draft.name = 'g'));
		const printed = String(made);
		expect(printed.match(/lead|trail/g)).toEqual(['lead', 'trail']);
		expect(standsAsRead(made)).toBe(true);
		expect(String(made)).toBe(printed);
	});

	it.each([
		['put in', (items: any[], nine: unknown) => void items.splice(1, 0, nine), '[\n    9,\n    2,\n    3,\n]'],
		['put in place of another', (items: any[], nine: unknown) => void (items[1] = nine), '[\n    9,\n    3,\n]']
	])('keeps the lines of a list a built item was %s', async (_how, edit, expected) => {
		using engine = await opened('rust');
		const root = engine.parse('const A: T = [\n    1,\n    2,\n    3,\n];\n');
		const list = (): any => root.statements()[0].value();
		list().$update((draft: any) => edit(draft.elements, engine.build.integerLiteral('9')));
		String(root);
		expect(standsAsRead(root)).toBe(true);
		list().$update((draft: any) => void draft.elements.shift());
		expect(String(list())).toBe(expected);
	});

	it('takes an edit of a list at an edge of which a built node stands', async () => {
		using engine = await opened('java');
		const { build } = engine;
		const root = engine.parse('if (x) {\n  y;\n}\n');
		const made = build.ifStatement({ condition: root.statements()[0].condition(), consequence: root.statements()[0].consequence() });
		root.$update((draft: any) => void (draft.statements[0] = made));
		const printed = String(root);
		expect(standsAsRead(root)).toBe(true);
		root.$update((draft: any) => void draft.statements.push(draft.statements[0]));
		const fresh = engine.parse(printed);
		fresh.$update((draft: any) => void draft.statements.push(draft.statements[0]));
		expect(String(root)).toBe(String(fresh));
	});

	it('spans an item put after the last of a list no token closes', async () => {
		using engine = await opened('python');
		const root = engine.parse('a, b = c, d\n');
		const right = (): any => root.statements()[0].statements().items()[0].content().value();
		right().$update((draft: any) => void draft.elements.push(draft.elements[0]));
		expect(String(root)).toBe('a, b = c, d, c\n');
		expect(standsAsRead(root)).toBe(true);
		expect(String(right())).toBe('c, d, c');
	});

	it.each([
		['the first item removed', (items: any[]) => void items.shift(), 'f(bb, cc)'],
		['the last item removed', (items: any[]) => void items.pop(), 'f(aa, bb)'],
		['the first item replaced', (items: any[], nine: unknown) => void (items[0] = nine), 'f(9, bb, cc)'],
		['the last item replaced', (items: any[], nine: unknown) => void (items[2] = nine), 'f(aa, bb, 9)'],
		['an item put after the last', (items: any[], nine: unknown) => void items.push(nine), 'f(aa, bb, cc, 9)'],
		['its items reversed', (items: any[]) => void items.reverse(), 'f(cc, bb, aa)']
	])('spans a list no token closes, inside a changed statement, with %s', async (_how, edit, expected) => {
		using engine = await opened('python');
		const root = engine.parse('x = 1\nd = aa, bb, cc # end\ny = 2\n');
		const list = (): any => root.statements()[1].statements().items()[0].content().value();
		const text = expected.slice(2, -1);
		list().$update((draft: any) => edit(draft.elements, engine.build.integer('9')));
		expect(String(root)).toBe(`x = 1\nd = ${text} # end\ny = 2\n`);
		expect(standsAsRead(root)).toBe(true);
		expect(standsAsRead(list())).toBe(true);
		expect(String(list())).toBe(text);
		list().$update((draft: any) => void draft.elements.push(engine.build.identifier('zz')));
		expect(String(root)).toBe(`x = 1\nd = ${text}, zz # end\ny = 2\n`);
	});

	it('spans each of two lists an item went from the one to the other of', async () => {
		using engine = await opened('python');
		const root = engine.parse('d = aa, bb, cc\ne = dd, ee\n');
		const list = (at: number): any => root.statements()[at].statements().items()[0].content().value();
		const moved = list(0).elements()[2];
		root.$update((draft: any) => {
			const [from, to] = [0, 1].map((at) => draft.statements[at].statements.items[0].content.value);
			from.elements.pop();
			to.elements.push(moved);
		});
		expect(String(root)).toBe('d = aa, bb\ne = dd, ee, cc\n');
		expect([0, 1].map((at) => String(list(at)))).toEqual(['aa, bb', 'dd, ee, cc']);
	});

	it('takes an edit of a template string beside a blank of its text', async () => {
		using engine = await opened('typescript');
		const { build } = engine;
		const root = engine.parse('const s = `Hello ${name} !`;\n');
		const string = (): any => root.statements()[0].declarators()[0].value();
		const put = (name: string): void => string().$update((draft: any) => void (draft.elements[1] = build.templateSubstitution(build.identifier(name))));
		put('other');
		expect(String(root)).toBe('const s = `Hello ${other} !`;\n');
		expect(standsAsRead(root)).toBe(true);
		put('last');
		expect(String(root)).toBe('const s = `Hello ${last} !`;\n');
	});

	it('keeps the blanks at the ends of a piece of a string it moved', async () => {
		using engine = await opened('java');
		const root = engine.parse('x = "\\n one two \\t";\n');
		const string = (): any => root.statements()[0].expression().right();
		string().$update((draft: any) => void draft.elements.reverse());
		expect(String(root)).toBe('x = "\\t one two \\n";\n');
		expect(standsAsRead(root)).toBe(true);
		expect([...string().elements()].map(String)).toEqual(['\\t', ' one two ', '\\n']);
	});

	it.each<[string, string, string, (root: any) => any]>([
		['starts with a line break before a form feed', 'python', 'if a:\n\f    b\n    c\n', (root) => root.statements()[0].consequence().$withEdits((draft: any) => void draft.block.pop())],
		['ends in a line break after a no-break space', 'go', 'package p\n\nfunc f() {\n\tswitch x {\n\tcase 1:\n\t\ta()\n\t\tb() // c\u00a0\n\tcase 2:\n\t}\n}\n', (root) => root.statements().at(-1).body().statements()[0].cases()[0].$withEdits((draft: any) => void draft.statements.shift())]
	])('that is no file and %s prints it each time', async (_what, language, source, copyOf) => {
		using engine = await opened(language);
		const copy = copyOf(engine.parse(source));
		const printed = String(copy);
		expect(printed.trim()).not.toBe(printed);
		expect(String(copy)).toBe(printed);
	});

	it('whose print spells the text it was read from takes an edit of what changed places', async () => {
		using engine = await opened('rust');
		const root = engine.parse('fn f(a: A, a: A) {}\n');
		const fn = (): any => root.statements()[0];
		fn().$update((draft: any) => void draft.parameters.reverse());
		expect(String(root)).toBe('fn f(a: A, a: A) {}\n');
		expect(standsAsRead(root)).toBe(true);
		fn().$update((draft: any) => void draft.parameters.shift());
		expect(String(root)).toBe('fn f(a: A) {}\n');
	});

	it.each([
		['of the tree', (root: any): any => root.statements()[0].name()],
		['a builder made', (_root: any, built: any): any => built]
	])('has a leaf %s, held over the print, edited through it', async (_which, leafOf) => {
		using engine = await opened('rust');
		const root = engine.parse('fn f(a: A) {}\nfn g() {}\n');
		const built = engine.build.identifier('h');
		root.$update((draft: any) => void (draft.statements[0].name = built));
		const leaf = leafOf(root, built);
		expect(String(root)).toBe('fn h(a: A) {}\nfn g() {}\n');
		leaf.$update((draft: any) => void (draft.text = 'm'));
		expect(String(root)).toBe('fn m(a: A) {}\nfn g() {}\n');
	});

	it.each(['leading', 'trailing'])('prints an ERROR of another file as the %s side of a copy, again and after an edit', async (side) => {
		using engine = await opened('python');
		const stray = engine.parse('a = 1\n( x try:\n  a\nelse:\n  b # c').statements()[0].$trivia.trailing();
		expect(stray.some((entry: any) => engine.isErrorNode(entry))).toBe(true);
		const copy = engine.parse('z = 3').statements()[0].$trivia.with({ [side]: stray });
		const printed = String(copy);
		expect(printed).toContain('( x try:');
		expect(String(copy)).toBe(printed);
		const other = side === 'leading' ? 'trailing' : 'leading';
		copy.$update((draft: any) => void (draft.$trivia[other] = ['# n']));
		expect(String(copy)).toContain('( x try:');
		expect(String(copy)).toContain('# n');
	});

	it.each([
		['line comment', '// c'],
		['doc comment', '/// c'],
		['block comment', '/* c */']
	])('takes an edit of a copy whose %s was read with other line breaks than it is printed with', async (_what, comment) => {
		using engine = await opened('rust');
		const read = engine.parse(`${comment}\r\nfn f(a: A) {}\r\n`).statements()[0];
		const copy = read.$withEdits((draft: any) => void (draft.parameters = [...read.parameters()]));
		expect(String(copy)).toBe(`${comment}\nfn f(a: A) {}`);
		copy.$update((draft: any) => void (draft.name = 'g'));
		expect(String(copy)).toBe(`${comment}\nfn g(a: A) {}`);
	});

	it('is not published by the print an edit reads a string back with', async () => {
		using engine = await opened('java');
		const root = engine.parse('x = """\n a \\""" b\n""";\n');
		const string = (): any => root.statements()[0].expression().right();
		string().$update((draft: any) => void (draft.elements[0].text += 'q'));
		const text = string();
		text.$update((draft: any) => void (draft.elements = [...text.elements()]));
		engine.parse('y = 1;\n');
		expect(String(root)).toBe('x = """\n a q\\""" b\n""";\n');
		expect(standsAsRead(root)).toBe(true);
	});

	describe.each(['$update', '$withEdits'])('changed by %s, is searched as before the print', (editor) => {
		const texts = (root: any): string[] => [...root.$query().$descendants].map(String);
		const edited = (root: any, edit: (draft: any, build: any) => void): any => root[editor](edit) ?? root;

		it.each([
			['a change of a name', 'fn k(a: A) { m(); }\nfn g() {}\n', (draft: any) => void (draft.statements[0].name = 'k')],
			['a built parameter', 'fn f(a: A, q: Q) { m(); }\nfn g() {}\n', (draft: any, build: any) => void draft.statements[0].parameters.push(build.parameter({ name: 'q', type: 'Q' }))],
			['a built function around an unchanged body', 'fn k() { m(); }\nfn g() {}\n', (draft: any, build: any) => void (draft.statements[0] = build.functionItem({ name: 'k', parameters: [], body: draft.statements[0].body }))]
		])('with %s', async (_what, printed, edit) => {
			using engine = await opened('rust');
			const root = edited(engine.parse('fn f(a: A) { m(); }\nfn g() {}\n'), edit);
			const before = texts(root);
			expect(String(root)).toBe(printed);
			expect(standsAsRead(root)).toBe(true);
			expect(texts(root)).toEqual(before);
			expect(before).toEqual(texts(engine.parse(printed)));
		});

		it('with a built parameter that an earlier print published, beside a later change', async () => {
			using engine = await opened('rust');
			const first = edited(engine.parse('mod m {\n    fn f(a: A) {}\n    fn g() {}\n}\n'), (draft, build) => void draft.statements[0].body[0].parameters.push(build.parameter({ name: 'q', type: 'Q' })));
			String(first);
			const root = edited(first, (draft) => void (draft.statements[0].body[1].name = 'k'));
			const printed = String(root);
			expect(printed).toBe('mod m {\n    fn f(a: A, q: Q) {}\n    fn k() {}\n}\n');
			expect(standsAsRead(root)).toBe(true);
			expect(texts(root)).toEqual(texts(engine.parse(printed)));
		});

		it('with a built node in a statement a comment stands behind', async () => {
			using engine = await opened('python');
			const root = edited(engine.parse('b(2) # bye\nc\n'), (draft, build) => void (draft.statements[0].statements.items[0].content = build.call({ callee: 'k', arguments: [build.integer('1')] })));
			const printed = String(root);
			expect(printed).toBe('k(1) # bye\nc\n');
			expect(standsAsRead(root)).toBe(true);
			expect(texts(root)).toEqual(texts(engine.parse(printed)));
		});

		it.each<[string, string, string, string, (draft: any, name: string) => void]>([
			['behind its last value', 'python', 'b # bye\nc\n', 'bx # bye\nc\n', (draft, name) => void (draft.statements[0].statements.items[0].content = name)],
			['behind the last value of its last value', 'python', 'if a:\n    b # bye\nc\n', 'if a:\n    bx # bye\nc\n', (draft, name) => void (draft.statements[0].consequence.block[0].statements.items[0].content = name)],
			['before its first value', 'go', 'package p\n\ntype t struct {\n\t// first\n\tb int\n\tc int\n}\n', 'package p\n\ntype t struct {\n\t// first\n\tbx int\n\tc int\n}\n', (draft, name) => void (draft.statements[0].declarators.value.members[0].names[0] = name)],
			['between its last value and a token', 'rust', 'fn f() { g(b) /* c */ }\n', 'fn f() { g(bx) /* c */ }\n', (draft, name) => void (draft.statements[0].body.trailingExpression.arguments[0] = name)]
		])('by the text of a node with a comment %s, which a read leaves out of it or not', async (_where, language, source, printed, edit) => {
			using engine = await opened(language);
			const ownTexts = (root: any): (string | undefined)[] => [root, ...root.$query().$descendants].flatMap((node) => { const ref = typeof node === 'object' ? arenaRefOf(node) : undefined; return ref?.at === undefined ? [] : [ref.arena.standingText(ref.at)]; });
			const root = ['by', 'bx'].reduce((tree, name) => edited(tree, (draft) => edit(draft, name)), engine.parse(source));
			for (let print = 0; print < 2; print++) {
				expect(String(root)).toBe(printed);
				expect(standsAsRead(root)).toBe(true);
				const read = ownTexts(engine.parse(printed));
				expect(ownTexts(root).map((text, n) => text ?? read[n])).toEqual(read);
			}
		});

		it.each(['leading', 'trailing'])('and prints a comment written on the %s side of its value at that edge each time', async (side) => {
			using engine = await opened('rust');
			const sum = engine.parse('fn f() { [a] + [b]; }\n').statements()[0].body().statements()[0].content().expression();
			const [note] = engine.parse('/* n */').$trivia.inner();
			const made = edited(sum.$withEdits((draft: any) => void draft.left.elements.push(engine.build.identifier('c'))), (draft) => void (draft[side === 'leading' ? 'left' : 'right'].$trivia[side] = [note]));
			const printed = side === 'leading' ? '/* n */ [a, c] + [b]' : '[a, c] + [b] /* n */';
			for (let print = 0; print < 3; print++) expect(String(made)).toBe(printed);
			expect(standsAsRead(made)).toBe(true);
		});

		it('by the text of a part whose bytes are still to move', async () => {
			using engine = await opened('python');
			const { kinds } = python;
			const root = edited(engine.parse('def f(a):\n    k(1)\n\ndef g(b):\n    k(2)\n'), (draft) => void (draft.statements[0].name = 'h'));
			const found = (): string[] => [...root.$query().$descendants.ofType(kinds.Call).where((call: any) => call.callee.eq('k'))].map(String);
			const query = root.$query().$descendants.ofType(kinds.Call).where((call: any) => call.callee.eq('k'))[Symbol.iterator]();
			String(root);
			expect(found()).toEqual(['k(1)', 'k(2)']);
			expect(String(query.next().value)).toBe('k(1)');
			root.statements()[1].$update((draft: any) => void (draft.name = 'j'));
			String(root);
			expect(found()).toEqual(['k(1)', 'k(2)']);
		});
	});
});
