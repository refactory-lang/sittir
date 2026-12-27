import { describe, expect, it } from 'vitest';
import { createEngine, snapshotOf } from '@sittir/common';
import language from '../src/index.ts';
import { constructions, type Engine } from './constructions.mts';

const engine = await createEngine(language);
const WHOLE = { deep: true, depth: Infinity };
const namesATree = (value: unknown): boolean => /"\$(treeHandle|end)"|"at":/.test(JSON.stringify(value));

describe('$snapshot()', () => {
	it('names no tree and renders as the source, the blank line before an item the source set apart included', () => {
		const source = '\n\nuse a;\n\nuse b;\n';
		const snap = engine.parse(source, WHOLE).$snapshot();
		expect(namesATree(snap)).toBe(false);
		expect(engine.render(snap).toString()).toBe(source);
	});
	it.each([
		['a comment leading the first item', '\n/* c */\nfn main() {}\n'],
		['a comment trailing the last item', 'fn main() {}\n// end\n\n'],
		["a root's only trivia", '\n\n// only\n\n'],
	])('measures a root edge past %s', (_, source) => {
		const root = engine.parse(source, WHOLE);
		expect(engine.render(root).toString()).toBe(source);
		expect(engine.render(root.$snapshot()).toString()).toBe(source);
	});
	it.each(['object', 'arena'] as const)('takes a tree with a comment inside a token a slot stores as its kind, in %s storage', async (nodeStorage) => {
		using own = await createEngine(language, { nodeStorage });
		expect(own.render(own.parse('let x = (/* c */);\n').$snapshot()).toString()).toMatch(/^let x = \(.*\);\n$/);
	});
	it('is refused of an edited tree, whose data a snapshot of the node keeps with the edit', () => {
		const root = engine.parse('fn f() {\n    let x = 1; // keep\n}\n', WHOLE);
		const fn = root.statements()[0]!;
		if (!engine.is.functionItem(fn)) throw new Error('expected a function');
		const stmt = fn.body().statements()[0];
		if (stmt === undefined || !engine.is.letDeclaration(stmt)) throw new Error('expected a let declaration');
		stmt.$update((draft) => {
			draft.$trivia.with({ leading: ['// new'] });
		});
		expect(() => root.$snapshot()).toThrow('$snapshot: this node holds no parsed tree: it was changed after it was read');
		const snapped = JSON.stringify(snapshotOf(root));
		expect(namesATree(JSON.parse(snapped))).toBe(false);
		expect(snapped).toContain(`"leading":[{"$type":${engine.kinds.LineComment},"_content":{"$type":${engine.kinds.LineCommentRegular},"$text":" new"}}]`);
		expect(snapped).toContain(`"trailing":[{"$type":${engine.kinds.LineComment},"_content":{"$type":${engine.kinds.LineCommentRegular},"$text":" keep"}}]`);
	});
	it('writes a built node and an edited tree the same under every construction, but for the spans of the leaves an edit kept', () => {
		const withoutSpans = (snapshot: object): string => JSON.stringify(snapshot, (key, value: unknown) => (key === 'span' ? undefined : value)).replaceAll(',"$_layout":{}', '');
		const snapshots = (engine: Engine) => {
			const root = engine.parse('fn f() {\n    let x = 1;\n}\n', WHOLE);
			const fn = root.statements()[0]!;
			if (!engine.is.functionItem(fn)) throw new Error('expected a function');
			const stmt = fn.body().statements()[0];
			if (stmt === undefined || !engine.is.letDeclaration(stmt)) throw new Error('expected a let declaration');
			stmt.$update((draft) => {
				draft.$trivia.with({ leading: ['// new'] });
			});
			return { side: withoutSpans(snapshotOf(root)), built: JSON.stringify(snapshotOf(engine.build.lineComment('// c'))) };
		};
		const each = constructions.map(([name, engine]) => [name, snapshots(engine)] as const);
		const first = each[0]![1];
		expect(first.built).toBe(`{"$type":${engine.kinds.LineComment},"_content":{"$type":${engine.kinds.LineCommentRegular},"$text":" c"}}`);
		for (const [name, snapshot] of each) expect(snapshot, name).toEqual(first);
	});
	it('a node a read left is measured no more once a built parent holds it', () => {
		const root = engine.parse('\n\nfn f() {}\n', WHOLE);
		const built = engine.build.sourceFile({ statements: [root.statements()[0]!] });
		const data = JSON.parse(JSON.stringify(snapshotOf(built)));
		expect(data._statements[0]).toMatchObject({ $type: engine.kinds.FunctionItem, _name: { $text: 'f' } });
		expect(data._statements[0].$_layout).toBeUndefined();
	});
	it('a node a read left keeps its comment, without a span, once a built parent holds it', () => {
		const root = engine.parse('// c\nfn f() {}\n', WHOLE);
		const built = engine.build.sourceFile({ statements: [root.statements()[0]!] });
		const data = JSON.parse(JSON.stringify(snapshotOf(built)));
		const fn = data._statements[0];
		expect(fn.$_layout.span).toBeUndefined();
		expect(fn.$_layout.trivia.leading).toEqual([{ $type: engine.kinds.LineComment, _content: { $type: engine.kinds.LineCommentRegular, $text: ' c' } }]);
	});
	it.each([
		['a doc comment', 'struct S {\n    /// a\n    x: u8,\n}\n', 'struct S {\n    /// a\n    x: u8,\n}\n'],
		['a block comment', 'struct S { /* a */ x: u8 }\n', 'struct S { /* a */ x: u8\n}\n'],
		['a comment before a parameter', 'fn f(\n    // a\n    x: u8,\n) {}\n', 'fn f(// a\nx: u8,) {}\n'],
	])('measures a first item past %s its list passes it', (_, source, expected) => {
		const snap = engine.parse(source, WHOLE).$snapshot();
		expect(JSON.stringify(snap)).not.toMatch(/4294967\d\d\d/);
		expect(engine.render(snap).toString()).toBe(expected);
	});
	it('is a new graph of plain data, not the node', () => {
		const root = engine.parse('fn f() {}\n', WHOLE);
		const snap = root.$snapshot();
		expect(snap).not.toBe(root);
		expect('statements' in snap).toBe(false);
	});
});
