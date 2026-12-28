import { describe, expect, it } from 'vitest';
import typescript from '@sittir/typescript';
import { createEngine } from '@sittir/common';

const ts = await createEngine(typescript);

/** The body of the first statement of `source`, a function declaration. */
function bodyOf(source: string) {
	const root = ts.parse(source);
	const fn = root.statements()[0];
	if (fn === undefined || !ts.is.functionDeclaration(fn)) throw new Error('expected a function declaration');
	return { root, body: fn.body() };
}

describe('a node is empty when nothing it stores inside its inner gap holds sides', () => {
	it("leaves out a parsed block's automatic semicolon, stored after the gap, so the block takes inner", () => {
		const { root, body } = bodyOf('function f() {\n}\n');
		expect(ts.isEmptyNode(body)).toBe(true);
		if (!ts.isEmptyNode(body)) return;
		body.$update((draft) => {
			draft.$trivia.with({ inner: [ts.build.comment(' c')] });
		});
		expect(root.$render()).toBe('function f() {\n  // c\n}\n');
	});

	it('counts a stored `;` of a named kind, so a block holding a real `;` is not empty', () => {
		const { body } = bodyOf('function f() {\n  ;\n}\n');
		expect(ts.isEmptyNode(body)).toBe(false);
	});

	it('decides a built block by the same rule: its stored automatic semicolon holds no sides, a stored `;` does', () => {
		expect(ts.isEmptyNode(ts.build.statementBlock())).toBe(true);
		expect(ts.isEmptyNode(ts.build.statementBlock({ terminator: ts.kinds.AutomaticSemicolon } as never))).toBe(true);
		expect(ts.isEmptyNode(ts.build.statementBlock({ statements: [ts.kinds.EmptyStatement] } as never))).toBe(false);
	});
});
