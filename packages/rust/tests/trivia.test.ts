/**
 * $trivia integration tests.
 */

import { describe, it, expect } from 'vitest';
import type { LineComment } from '../src/types.js';
import rust from '../src/index.ts';
import { createEngine } from '@sittir/common';
import { isCoordinate, sideOf } from '@sittir/common/utils';

const rs = await createEngine(rust, { nodeStorage: 'object' });
const rsNative = (await rust.load()).createNative({ nodeStorage: 'object' });

function makeFn(name: string) {
	return rs.build.functionItem({
		name: rs.build.identifier(name),
		parameters: rs.build.parameters(),
		body: rs.build.block()
	});
}

/** Build a `LineComment` trivia node from raw text. */
function makeComment(text: string): LineComment {
	return rs.build.lineComment(rs.build.lineCommentRegular(text));
}

describe('$trivia integration', () => {
	it('attaches leading trivia via rest args', () => {
		const comment = makeComment('// hello');
		const fn = makeFn('main');
		const result = fn.$trivia.with({ leading: [comment] });
		expect([result.$trivia.leading().length, fn.$trivia.leading().length]).toEqual([1, 0]);
	});

	it('attaches trailing trivia through its position', () => {
		const comment = makeComment('// end');
		const fn = makeFn('main');
		fn.$update((draft) => {
			draft.$trivia.with({ trailing: [comment] });
		});
		expect(fn.$trivia.trailing()).toHaveLength(1);
	});

	it('a position set twice keeps the last call (overwrite)', () => {
		const c1 = makeComment('// first');
		const c2 = makeComment('// second');
		const fn = makeFn('main');
		fn.$update((draft) => {
			draft.$trivia.with({ leading: [c1] });
		});
		fn.$update((draft) => {
			draft.$trivia.with({ leading: [c2] });
		});
		expect(fn.$trivia.leading()).toHaveLength(1);
	});

	it('$with rebuild carries trivia to the rebuilt node', () => {
		const comment = makeComment('// hello');
		const fn = makeFn('main');
		fn.$update((draft) => {
			draft.$trivia.with({ leading: [comment] });
		});
		const rebuilt = fn.$with.name(rs.build.identifier('other'));
		expect(rebuilt).not.toBe(fn);
		const [own, carried] = [fn, rebuilt].map((node) => node.$trivia.leading().map((entry) => String(entry)));
		expect(own).toHaveLength(1);
		expect(carried).toEqual(own);
	});

	it('builds loose text into line comments', () => {
		const fn = makeFn('main');
		fn.$update((draft) => {
			draft.$trivia.with({ leading: ['// hello', '// a'] });
		});
		expect(fn.$trivia.leading().map((entry) => (entry as { readonly $type: unknown }).$type)).toEqual([
			rs.kinds.LineComment,
			rs.kinds.LineComment
		]);
		expect(fn.$render()).toBe('// hello\n// a\nfn main() {}');
	});

	// `line_comment.jinja` renders `//{{ content }}` — content is the text
	// AFTER the `//` marker, unlike `makeComment`'s raw-`//`-prefixed text
	// above (whose callers never render, only assert `$_trivia` shape).
	function buildLineComment(afterSlashes: string): LineComment {
		return rs.build.lineComment(rs.build.lineCommentRegular(afterSlashes));
	}

	// a trivia position mutates and returns the SAME node (asserted above), but its
	// declared return type is the type-erased AnyUntypedNode — so these render
	// cases keep the typed reference and call the position as the mutation it is.
	it('leading trivia renders before the node', () => {
		const fn = makeFn('main');
		fn.$update((draft) => {
			draft.$trivia.with({ leading: [buildLineComment(' hello')] });
		});
		expect(fn.$render()).toBe('// hello\nfn main() {}');
	});

	it('trailing trivia renders after the node', () => {
		const fn = makeFn('main');
		fn.$update((draft) => {
			draft.$trivia.with({ trailing: [buildLineComment(' bye')] });
		});
		// Written with no whitespace, it renders on its owner's line, and a
		// line comment ends with the break it holds.
		expect(fn.$render()).toBe('fn main() {} // bye\n');
	});

	it('loose text renders as the comment it spells, before and after the node', () => {
		const fn = makeFn('main');
		fn.$update((draft) => {
			draft.$trivia.with({ leading: ['// top'], trailing: ['// bottom'] });
		});
		const out = fn.$render();
		expect(out.startsWith('// top\n')).toBe(true);
		expect(out.endsWith('// bottom\n')).toBe(true);
	});

	it('a rebuilt node renders the trivia it inherited', () => {
		const fn = makeFn('main');
		fn.$update((draft) => {
			draft.$trivia.with({ leading: ['// kept'] });
		});
		const rebuilt = fn.$with.name(rs.build.identifier('other'));
		expect(rebuilt.$render().startsWith('// kept\n')).toBe(true);
		expect(rebuilt.$render()).toContain('fn other');
	});

	it('multiple leading and trailing entries render in order', () => {
		const fn = makeFn('main');
		fn.$update((draft) => {
			draft.$trivia.with({ leading: [buildLineComment(' top1'), buildLineComment(' top2')], trailing: [buildLineComment(' bottom')] });
		});
		expect(fn.$render()).toBe('// top1\n// top2\nfn main() {} // bottom\n');
	});

	type WrappedEntry = { content(): unknown; $render(): string };

	it('wraps read trivia entries like slot children', () => {
		const letDecl = rs.parse('//!\n/*!*/\n//\n///\nlet x;\n').statements()[0];
		if (!rs.isNode(letDecl)) throw new Error('expected a statement node');
		const lead = (letDecl.$trivia.leading() as readonly unknown[]).filter((entry): entry is WrappedEntry => typeof entry === 'object');
		expect(lead.every((entry) => typeof entry.content === 'function')).toBe(true);
		expect(lead.map((entry) => entry.$render())).toEqual(['//!\n', '/*!*/', '//\n', '///\n']);
	});

	it('reads each entry with the span the parser gave it, whatever its render adds', () => {
		const source = '//!\n/*!*/\n//\n///\nlet x;\n';
		const { root } = rsNative.parseAndRead(source, { depth: Infinity });
		const [statement] = (root as unknown as { _statements: object[] })._statements;
		if (statement === undefined) throw new Error('expected a statement');
		const spans = sideOf(statement, 'leading').filter(isCoordinate).map(({ $span }) => source.slice($span.start, $span.end));
		expect(spans).toEqual(['//!\n', '/*!*/', '//', '///\n']);
	});

	it('wraps the entries of an inner gap', () => {
		const fn = rs.parse('fn f() {\n    // only\n}\n').statements()[0] as unknown as {
			body(): { $trivia: { inner(): readonly WrappedEntry[] } };
		};
		const entries = fn.body().$trivia.inner().filter((entry): entry is WrappedEntry => typeof entry === 'object');
		expect(entries.map((entry) => entry.$render())).toEqual(['// only\n']);
	});
});
