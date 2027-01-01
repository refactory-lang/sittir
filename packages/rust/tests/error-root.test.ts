import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { isErrorNode } from '@semmetree/common/utils';
import rust from '../src/index.ts';

type Snapshotted = { $snapshot(): unknown };

describe('an ERROR root', () => {
	for (const nodeStorage of ['object', 'arena'] as const) {
		it(`${nodeStorage}: answers $query and $snapshot, since ERROR is the parser's error kind and not a leaf`, async () => {
			using rs = await createEngine(rust, { nodeStorage });
			const root = rs.parse('{\n  (a, ..) => a,\n  B(..) => c,\n  D::E{f: g, ..} => g\n}');
			expect(isErrorNode(root)).toBe(true);
			expect(typeof (root as { $query?: unknown }).$query).toBe('function');
			expect(typeof (root as { $snapshot?: unknown }).$snapshot).toBe('function');
		});

		it(`${nodeStorage}: lists the region of its source that did not parse`, async () => {
			using rs = await createEngine(rust, { nodeStorage });
			const source = '{\n  (a, ..) => a,\n  B(..) => c,\n  D::E{f: g, ..} => g\n}';
			expect(rs.parse(source).$errors).toEqual([{ kind: 'error', span: { start: 0, end: source.length } }]);
		});

		it(`${nodeStorage}: renders as its source, untouched and as a snapshot`, async () => {
			using rs = await createEngine(rust, { nodeStorage });
			const arms = '{\n  (a, ..) => a,\n  B(..) => c,\n  D::E{f: g, ..} => g\n}';
			for (const source of [arms, `\n\n  ${arms}  \n\n`, `\n// c\n${arms}\n`]) {
				const root = rs.parse(source);
				expect(isErrorNode(root), source).toBe(true);
				expect(rs.render(root as never).toString(), source).toBe(source);
				expect(rs.render((root as unknown as Snapshotted).$snapshot() as never).toString(), source).toBe(source);
			}
		});

		it(`${nodeStorage}: takes comments beside it by $update, and prints them around its text`, async () => {
			using rs = await createEngine(rust, { nodeStorage });
			const source = 'impl Foo {\n  const default fn bar() -> i32 {\n    x';
			const root = rs.parse(source) as any;
			root.$update((draft: any) => void Object.assign(draft.$trivia, { leading: ['// a'], trailing: ['/* b */'] }));
			expect(isErrorNode(root)).toBe(true);
			expect(root.$text()).toBe(source);
			expect(String(rs.render(root))).toBe(`// a\n${source} /* b */`);
			root.$update((draft: any) => void (draft.$trivia.trailing = [...draft.$trivia.trailing, '/* c */']));
			expect(String(rs.render(root))).toBe(`// a\n${source} /* b */ /* c */`);
			root.$update((draft: any) => void Object.assign(draft.$trivia, { leading: [], trailing: [] }));
			expect(String(rs.render(root))).toBe(source);
		});

		it(`${nodeStorage}: has no snapshot once an edit changed it, as any other changed root, and a query that finds nothing`, async () => {
			using rs = await createEngine(rust, { nodeStorage });
			const root = rs.parse('impl Foo {\n  const default fn bar() -> i32 {\n    x') as any;
			root.$update((draft: any) => void (draft.$trivia.leading = ['// a']));
			expect([...root.$query().$children, ...root.$query().$descendants]).toEqual([]);
			expect(() => root.$snapshot()).toThrow('holds no parsed tree');
			root.$update((draft: any) => void (draft.$trivia.leading = []));
			expect(() => root.$snapshot()).toThrow('holds no parsed tree');
		});

		it(`${nodeStorage}: renders through the templates as its text`, async () => {
			using rs = await createEngine(rust, { nodeStorage });
			const source = 'impl Foo {\n  const default fn bar() -> i32 {\n    x';
			expect(rs.diagnostics.renderTemplates(rs.parse(source))).toBe(source);
		});
	}
});
