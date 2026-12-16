import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { writeTrivia } from '@sittir/common/utils';
import rust from '../src/index.ts';

type Engine = { [member: string]: any } & Disposable;
const open = async () => (await createEngine(rust, { nodeStorage: 'arena' })) as unknown as Engine;

describe('rendering a root with written sides', () => {
	it('keeps an edge replacement inside its enclosing declaration', async () => {
		using rs = await open();
		const source = 'fn f() {\n    let y = &mut x;\n    b();\n}\nfn other(  ) {  a( ); }\n';
		const root = rs.parse(source);
		const x = [...root.$query().$descendants.ofType(rs.kinds.Identifier)].find((node) => node.$text() === 'x');
		const old = rs.build.blockComment(rs.build.blockCommentRegular(' old '));
		x.$trivia.trailing(old);
		expect(root.$render()).toBe(source.replace('x;', 'x /* old */;'));
		const comment = rs.build.blockComment(rs.build.blockCommentRegular(' new '));
		x.$trivia.trailing(comment);
		expect(root.$render()).toBe(source.replace('x;', 'x /* new */;'));
		expect(root.$render()).toBe(source.replace('x;', 'x /* new */;'));
		writeTrivia(x, { trailing: [] });
		expect(root.$render()).toBe(source);
		rs.release(root);
		rs.release(comment);
		rs.release(old);
		expect(rs.diagnostics.arenaMemory().live).toBe(0);
	});

	it('keeps comments owned by a reference distinct from those written on its operand', async () => {
		using rs = await open();
		const root = rs.parse('fn f() { let y = &mut x /* ref */; }');
		const ref = root.$query().$descendants.ofType(rs.kinds.ReferenceExpression).at(0);
		const x = [...root.$query().$descendants.ofType(rs.kinds.Identifier)].find((node) => node.$text() === 'x');
		expect(ref.$trivia.trailing()[0].$render()).toBe('/* ref */');
		expect(x.$trivia.trailing()).toEqual([]);
		x.$trivia.trailing(rs.build.blockComment(rs.build.blockCommentRegular(' operand ')));
		expect(root.$render().match(/\/\* [a-z]+ \*\//g)).toEqual(['/* operand */', '/* ref */']);
		ref.$trivia.trailing(rs.build.blockComment(rs.build.blockCommentRegular(' changed ')));
		expect(root.$render().match(/\/\* [a-z]+ \*\//g)).toEqual(['/* operand */', '/* changed */']);
		rs.release(root);
	});

	it('orders reverse writes, skips enclosed edits once, and confines subroot renders', async () => {
		using rs = await open();
		const source = 'fn f() {\n    a();\n    b();\n}\nfn g() {\n    a();\n    b();\n}\n';
		const root = rs.parse(source);
		const [f, g] = root.statements();
		const b = f.body().statements()[1];
		g.body().statements()[1].$trivia.leading(rs.build.lineComment(' g'));
		b.$trivia.leading(rs.build.lineComment(' f'));
		expect(f.$render()).not.toContain('// g');
		const rendered = root.$render();
		expect(rendered.match(/\/\/ [fg]/g)).toEqual(['// f', '// g']);
		b.$trivia.leading(rs.build.lineComment(' again'));
		expect(root.$render()).toBe(rendered.replace('// f', '// again'));
		expect(f.$render()).toContain('// again');
		rs.release(root);
	});
});

describe('default render backing', () => {
	it('uses the same backing on a fully built root, and keeps overrides and adoption separate', async () => {
		using rs = await open();
		const b = rs.build;
		const call = b.expressionStatement(b.callExpression({ function: b.identifier('a'), arguments: b.arguments() }));
		const fn = b.functionItem({ name: 'f', parameters: b.parameters(), body: b.block({ statements: [call] }) });
		const expected = 'fn f() {\n    a();\n}';
		expect(fn.$render()).toBe(expected);
		const fail = () => {
			throw new Error('unexpected second render');
		};
		expect(fn.$tree.arena.renderRoot(fn, 0, fail)).toBe(expected);
		expect(String(rs.render(fn, { layout: { indent: '  ' } }))).toBe('fn f() {\n  a();\n}');
		expect(fn.$render()).toBe(expected);
		const adopted = rs.parse('fn h() {\n\tg();\n}\n', { adoptStyle: true });
		expect(fn.$render()).toBe('fn f() {\n\ta();\n}');
		rs.release(adopted);
		rs.release(fn);
		expect(() => fn.$render()).toThrow();
	});

	it('preserves existing UTF-8 spans, reads and copies after a root changes length', async () => {
		using rs = await open();
		const input = 'fn λ() {\n    a();\n    b();\n}\nfn 東京() {\n    c();\n}\n';
		const root = rs.parse(input);
		const [first, last] = root.statements();
		const leaf = last.name();
		const b = first.body().statements()[1];
		const oldSpan = { ...leaf.$_layout.at.$span };
		expect(oldSpan).toEqual({ start: 33, end: 39 });
		b.$trivia.leading(rs.build.lineComment(' 🦀'));
		const expected = input.replace('    b();', '    // 🦀\n    b();');
		expect(root.$render()).toBe(expected);
		expect(root.$tree.arena.renderRoot(root, 0, () => 'miss')).toBe(expected);
		const arena = root.$tree.arena;
		const source = arena.sourceText(arena.sourceOf(root.$at), root.$at);
		expect(source.raw).toBeNull();
		expect(source.projection?.text).toBe(expected);
		expect(leaf.$text()).toBe('東京');
		expect(first.name().$text()).toBe('λ');
		expect(source.text).toBeUndefined();
		expect(leaf.$_layout.at.$span).toEqual(oldSpan);
		expect(last.$render()).toContain('東京');
		const kept = rs.build.arrayExpressionList({ elements: [leaf, leaf] });
		b.$trivia.leading(rs.build.lineComment(' replacement'));
		expect(root.$render()).toBe(expected.replace('🦀', 'replacement'));
		rs.release(root);
		expect(kept.$render()).toBe('[東京, 東京]');
		rs.diagnostics.arenaMemory();
		expect(source.projection).toBeUndefined();
		rs.release(kept);
	});

	it('does not publish a failed attempt or another engine’s rendering', async () => {
		using rs = await open();
		using other = await open();
		const b = rs.build;
		const call = b.expressionStatement(b.callExpression({ function: b.identifier('a'), arguments: b.arguments() }));
		const fn = b.functionItem({ name: 'f', parameters: b.parameters(), body: b.block({ statements: [call] }) });
		const arena = fn.$tree.arena;
		const root = other.parse('fn g() {\n\tx();\n}\n', { adoptStyle: true });
		const rendered = rs.render(fn);
		expect(String(other.render(fn))).toBe('fn f() {\n\ta();\n}');
		expect(() =>
			arena.renderRoot(fn, 0, () => {
				throw new Error('refused');
			})
		).toThrow('refused');
		const initial = String(rendered);
		expect(initial).toBe('fn f() {\n    a();\n}');
		fn.$trivia.leading(b.lineComment(' added'));
		expect(fn.$render()).toBe('// added\n' + initial);
		expect(String(rendered)).toBe(initial);
		rs.release(fn);
		other.release(root);
	});

	it('invalidates shared built children and never aliases two equal leaf sites', async () => {
		using rs = await open();
		const b = rs.build;
		const child = b.arrayExpressionList({ elements: [b.identifier('x'), b.identifier('x')] });
		const left = b.arrayExpressionList({ elements: [child] });
		const right = b.arrayExpressionList({ elements: [b.identifier('z'), child] });
		expect(left.$render()).toBe('[[x, x]]');
		expect(right.$render()).toBe('[z, [x, x]]');
		child.at(1).$trivia.leading(b.blockComment(b.blockCommentRegular(' second ')));
		expect(left.$render()).toBe('[[x, /* second */ x]]');
		expect(right.$render()).toBe('[z, [x, /* second */ x]]');
		rs.release(left);
		expect(right.$render()).toBe('[z, [x, /* second */ x]]');
		rs.release(right);
		rs.release(child);
	});
});
