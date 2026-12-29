import { describe, expect, it } from 'vitest';
import { snapshotOf } from '@sittir/common/utils';
import { structureOf } from '../../../examples/helpers.ts';
import { asNode, constructions } from './constructions.mts';

type Sided = { readonly $trivia: { trailing(): readonly unknown[] }; $update(callback: (draft: { readonly $trivia: { with(sides: object): unknown } }) => void): void };
type Item = { body(): { statements(): readonly Sided[] } };

describe.each(constructions)('a parsed comment put in a side (%s)', (construction, rs) => {
	const b = rs.build;
	const rendered = (node: unknown) => rs.render(node as never).toString();
	const parsedComment = () => (rs.parse('fn f() {\n    x(); /* c */\n}\n').statements()[0] as unknown as Item).body().statements()[0]!.$trivia.trailing()[0] as object;

	const onBuilt = (comment: unknown): Sided => {
		const built = b.expressionStatement(b.identifier('y')) as unknown as Sided;
		built.$update((draft) => {
			draft.$trivia.with({ trailing: [comment] });
		});
		return built;
	};
	const onAnotherRead = (comment: unknown): readonly [holder: Item, target: Sided] => {
		const root = rs.parse('fn g() {\n    z();\n}\n');
		const item = () => root.statements()[0] as unknown as Item;
		item().body().statements()[0]!.$update((draft) => {
			draft.$trivia.with({ trailing: [comment] });
		});
		return [item(), item().body().statements()[0]!];
	};

	it("renders beside a built node, and beside another tree's parsed node", () => {
		expect([rendered(onBuilt(parsedComment())), rendered(onAnotherRead(parsedComment())[0])]).toEqual(['y; /* c */', 'fn g() {\n    z(); /* c */\n}']);
	});

	it('is a node of its own at each place', () => {
		const comment = parsedComment();
		const placed = [onBuilt(comment), onAnotherRead(comment)[1]].map((holder) => asNode(holder.$trivia.trailing()[0]));
		expect(placed.map((entry) => [entry.$equals(entry), entry.$equals(comment)])).toEqual([[true, false], [true, false]]);
	});

	it("goes with a parsed unit into an edit of its block", () => {
		const parsed = (rs.parse('fn f() {\n    /* c */ ;\n    x();\n}\n').statements()[0] as unknown as Item).body();
		const result = (parsed as unknown as { readonly $with: { statements(...items: unknown[]): object } }).$with.statements(...parsed.statements());
		expect(rendered(result)).toBe('{\n    /* c */ ;\n    x();\n}');
		const commentText = (comment: object) => rendered(comment);
		expect(structureOf(snapshotOf(result), commentText)).toEqual(structureOf(snapshotOf(parsed), commentText));
	});
});
