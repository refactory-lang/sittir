import { describe, expect, it } from 'vitest';
import { snapshotOf } from '@sittir/common/utils';
import { structureOf } from '../../../examples/helpers.ts';
import { asNode, constructions } from './constructions.mts';

type Sided = { readonly $trivia: { trailing(...items: unknown[]): readonly unknown[] } };
type Item = { body(): { statements(): readonly Sided[] } };

describe.each(constructions)('a parsed comment in a side is read by reference (%s)', (_, rs) => {
	const b = rs.build;
	const rendered = (node: unknown) => rs.render(node as never).toString();
	const parsedComment = () => (rs.parse('fn f() {\n    x(); /* c */\n}\n').statements()[0] as unknown as Item).body().statements()[0]!.$trivia.trailing()[0] as object;

	it("renders in a built node's side and reads back $equals itself", () => {
		const comment = parsedComment();
		const built = b.expressionStatement(b.identifier('y')) as unknown as Sided;
		built.$trivia.trailing(comment);
		expect(rendered(built)).toBe('y; /* c */');
		expect(asNode(built.$trivia.trailing()[0]).$equals(comment)).toBe(true);
	});

	it("renders in a side of another tree's parsed node and reads back $equals itself", () => {
		const comment = parsedComment();
		const holder = rs.parse('fn g() {\n    z();\n}\n').statements()[0] as unknown as Item;
		const target = holder.body().statements()[0]!;
		target.$trivia.trailing(comment);
		expect(rendered(holder)).toBe('fn g() {\n    z(); /* c */\n}');
		expect(asNode(target.$trivia.trailing()[0]).$equals(comment)).toBe(true);
	});

	it("carries a parsed unit's comment into an edit of its block, by reference", () => {
		const parsed = (rs.parse('fn f() {\n    /* c */ ;\n    x();\n}\n').statements()[0] as unknown as Item).body();
		const result = (parsed as unknown as { readonly $with: { statements(...items: unknown[]): object } }).$with.statements(...parsed.statements());
		expect(rendered(result)).toBe('{\n    /* c */ ;\n    x();\n}');
		const commentText = (comment: object) => rendered(comment);
		expect(structureOf(snapshotOf(result), commentText)).toEqual(structureOf(snapshotOf(parsed), commentText));
	});
});
