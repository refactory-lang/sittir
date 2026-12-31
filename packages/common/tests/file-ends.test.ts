import { describe, expect, it } from 'vitest';
import rust from '../../rust/src/index.ts';
import go from '../../go/src/index.ts';
import java from '../../java/src/index.ts';
import typescript from '../../typescript/src/index.ts';

type Edit = (root: any, engine: any) => any;

const endsOf = (printed: string): readonly [string, string] => [/^\s*/.exec(printed)![0], /\s*$/.exec(printed)![0]];

describe.each(['object', 'arena'] as const)("the blank space at a file's ends, in %s storage", (nodeStorage) => {
	const both = ['\n\n\n', '\n\n\n'];
	const first = ['\n\n\n', '\n'];
	const last = ['', '\n\n\n'];
	const neither = ['', '\n'];
	const source = '\n\n\nfn a() {}\n/* b */ fn b() {}\nfn c() {}\n\n\n';
	const update = (change: (draft: any, engine: any) => void): Edit => (root, engine) => {
		root.$update((draft: any) => void change(draft, engine));
		return root;
	};
	const copy = (change: (draft: any, engine: any) => void): Edit => (root, engine) => root.$withEdits((draft: any) => void change(draft, engine));
	const set = (pick: (own: any[], engine: any) => readonly unknown[]): Edit => (root, engine) => root.$with.statements(...pick([...root.statements()], engine));
	const renamed = (item: any, { build }: any): any => item.$with.name(build.identifier('z'));

	const edits: readonly (readonly [name: string, edit: Edit, ends: readonly string[]])[] = [
		['its own items, by a setter', set((own) => own), both],
		['its own items, by a draft', copy((draft) => (draft.statements = [...draft.statements])), both],
		['its own items twice', (root, engine) => set((own) => own)(set((own) => own)(root, engine), engine), both],
		['an item added at the end', set((own, { build }) => [...own, build.functionItem({ name: 'd', parameters: [], body: build.block() })]), first],
		['an item added at the start', copy((draft, { build }) => draft.statements.unshift(build.functionItem({ name: 'd', parameters: [], body: build.block() }))), last],
		['the last item dropped', update((draft) => draft.statements.pop()), first],
		['the first item dropped', set((own) => own.slice(1)), last],
		['an item in the middle dropped', copy((draft) => draft.statements.splice(1, 1)), both],
		['its items turned round, by a setter', set((own) => own.reverse()), neither],
		['its items turned round, by a draft', copy((draft) => draft.statements.reverse()), neither],
		['its last item given twice', set((own) => [...own, own.at(-1)]), both],
		['its first item changed in place in a copy', copy((draft) => (draft.statements[0].name = 'z')), both],
		['its first item changed in place', update((draft) => (draft.statements[0].name = 'z')), both],
		['its last item changed in place', update((draft) => (draft.statements.at(-1).name = 'z')), both],
		['its first item updated by itself', (root) => (root.statements()[0].$update((draft: any) => (draft.name = 'z')), root), both],
		["its first item's comment replaced", (root, { build }) => (root.statements()[0].$update((draft: any) => draft.$trivia.with({ leading: [build.lineComment(' new')] })), root), both],
		['its first item changed and set to the end', copy((draft) => { draft.statements[0].name = 'z'; draft.statements.push(draft.statements.shift()); }), neither],
		['its first item changed and given where it stood', copy((draft) => { draft.statements[0].name = 'z'; draft.statements = [...draft.statements]; }), both],
		['a changed copy put in the place of its first item, by a setter', set(([head, ...rest], engine) => [renamed(head, engine), ...rest]), last],
		['a changed copy put in the place of its last item, by a draft', (root, engine) => root.$withEdits((draft: any) => void (draft.statements[2] = renamed(root.statements()[2], engine))), first],
		['a built item in the place of its first', copy((draft, { build }) => (draft.statements[0] = build.functionItem({ name: 'd', parameters: [], body: build.block() }))), last]
	];

	it.each(edits)('stays while what stood there still stands there: %s', async (_, edit, ends) => {
		using engine: any = await rust.createEngine({ nodeStorage });
		const root = engine.parse(source);
		expect(endsOf(String(edit(root, engine)))).toEqual(ends);
	});

	it.each(edits)('is the same after the parsed tree is released: %s', async (_, edit, ends) => {
		using engine: any = await rust.createEngine({ nodeStorage });
		const root = engine.parse(source);
		const own = root.$withEdits((draft: any) => (draft.statements = [...draft.statements]));
		engine.release(root);
		expect(endsOf(String(edit(own, engine)))).toEqual(ends);
	});

	it.each([
		['\tfn a() {}\nfn b() {}\t', ['\t', '\t']],
		[' fn a() {}\nfn b() {}  ', [' ', ' ']],
		['\r\n\r\nfn a() {}\r\nfn b() {}\r\n', ['\n\n', '\n']],
		['fn a() {}\nfn b() {}', ['', '']],
		['\n;fn a() {};\n\n', ['\n', '\n\n']],
		['\n// a\nfn a() {} // b\n\n', ['\n', '\n\n']],
		['\n//! a\nfn a() {}\n', ['\n', '\n']],
		['\n\n\n\n\nfn a() {}\n\n\n\n\n', ['\n\n\n', '\n\n\n']]
	] as const)('is its text in an edited file and its kind in a snapshot: %j', async (written, ends) => {
		using engine: any = await rust.createEngine({ nodeStorage });
		const root = engine.parse(written);
		const texts = endsOf(written).map((end) => end.replaceAll('\r\n', '\n'));
		expect([set((own) => own), set((own) => [own[0], ...own])].map((edit) => endsOf(String(edit(root, engine))))).toEqual([texts, texts]);
		expect(endsOf(String(engine.render(root.$snapshot())))).toEqual(ends);
	});

	it('goes with a slot that is given nothing, and stays with the slot beside it', async () => {
		using engine: any = await rust.createEngine({ nodeStorage });
		const root = engine.parse('\n#!/bin/sh\nfn a() {}\n\n\n');
		expect(endsOf(String(root.$withEdits((draft: any) => (draft.shebang = undefined))))).toEqual(['', '\n\n\n']);
	});

	it.each([
		[go, '\n\npackage a\n\nvar b int\n\n\n'],
		[java, '\n\nclass A {}\n;\n\n']
	] as const)('lies beside what stands in the file, not beside a separator: %#', async (language, written) => {
		using engine: any = await (language as any).createEngine({ nodeStorage });
		const root = engine.parse(written);
		const slot = Object.keys(root.$with).find((name) => root[name]()?.length > 0)!;
		expect(endsOf(String(root.$with[slot](...root[slot]())))).toEqual(endsOf(written));
	});

	it.each([
		['pops one', (statements: any[]): unknown => statements.pop(), first],
		['shifts one', (statements: any[]): unknown => statements.shift(), last],
		['replaces one in the middle', (statements: any[]): unknown => (statements[3] = statements[1]), both],
		['swaps the ends', (statements: any[]): unknown => ([statements[0], statements[8]] = [statements[8], statements[0]]), neither],
		['changes the last in place', (statements: any[]): unknown => (statements[8].name = 'z'), both]
	] as const)('stays in a longer list a draft %s', async (_, change, ends) => {
		using engine: any = await rust.createEngine({ nodeStorage });
		const written = `\n\n\n${Array.from({ length: 9 }, (__, at) => `fn f${at}() {}`).join('\n')}\n\n\n`;
		expect(endsOf(String(engine.parse(written).$withEdits((draft: any) => void change(draft.statements))))).toEqual(ends);
		const root = engine.parse(written);
		root.$update((draft: any) => void change(draft.statements));
		expect(endsOf(String(root))).toEqual(ends);
	});

	it('stays beside a semicolon that another takes the place of, since nothing tells the two apart', async () => {
		using engine: any = await rust.createEngine({ nodeStorage });
		const root = engine.parse('\n;fn a() {};\n\n');
		const turned = [set((own) => own.reverse())(root, engine), copy((draft) => draft.statements.reverse())(root, engine)];
		expect(turned.map((made) => endsOf(String(made)))).toEqual(Array(2).fill(['\n', '\n\n']));
	});

	it('stays beside text that did not parse, however often it is given back', async () => {
		using engine: any = await typescript.createEngine({ nodeStorage });
		const written = '\n\nlet x: Array<*>\n\n';
		const root = engine.parse(written);
		const own = (node: any): any => node.$trivia.with({ inner: [...node.$trivia.inner()] });
		const other = (node: any): any => node.$trivia.with({ inner: [engine.build.comment('// c')] });
		expect([own(root), own(own(root)), other(root)].map((made) => endsOf(String(made)))).toEqual([['\n\n', '\n\n'], ['\n\n', '\n\n'], ['', '\n']]);
	});

	it('stays in a file that is nothing but text that did not parse, given its own statements', async () => {
		using engine: any = await typescript.createEngine({ nodeStorage });
		const written = '\n\nlet x: Array<*>\n\n';
		const root = engine.parse(written);
		expect(root.statements()).toHaveLength(0);
		expect(String(set((own) => own)(root, engine))).toBe(written);
	});

	it('is not that of a new file its items are put into', async () => {
		using engine: any = await rust.createEngine({ nodeStorage });
		const built = engine.build.sourceFile({ statements: [...engine.parse(source).statements()] });
		expect(endsOf(String(built))).toEqual(neither);
	});

	it('is in the data of a snapshot, which says it whatever its first item is replaced by', async () => {
		using engine: any = await rust.createEngine({ nodeStorage });
		const data = JSON.parse(JSON.stringify(engine.parse(source).$snapshot()));
		delete data._statements[0].$_layout;
		const kept = String(engine.render(data));
		delete data.$_layout.flanks;
		expect([kept, String(engine.render(data))].map(endsOf)).toEqual([both, neither]);
	});
});
