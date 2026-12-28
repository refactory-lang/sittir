// A built node read through its holder equals the built node its builder was
// given, a leaf is a view of the given kind and text, a parsed node's
// coordinate is a copy of that node, and a built node a side holds equals its
// builder's node.
import { describe, expect, it } from 'vitest';
import { asNode, constructions, expectGiven, heldCoordinate } from './constructions.mts';

const SOURCE = 'fn a() {}\nfn b(x: u8) { let x = 1; }\n';

describe.each(constructions)('a built node read through its holder (%s)', (_, rs) => {
	const b = rs.build;

	it('is the child its builder was given, slot by slot and item by item', () => {
		const name = b.identifier('f');
		const statement = b.expressionStatement(b.callExpression({ function: b.identifier('g'), arguments: [] }));
		const body = b.block({ statements: [statement] });
		const fn = b.functionItem({ name, parameters: b.parameters(), body });
		expectGiven(fn.name(), name);
		expectGiven(fn.body(), body);
		expectGiven(fn.body().statements()[0], statement);
		expect(fn.body()).toBe(fn.body());
		expect(fn.body().statements()).toBe(fn.body().statements());
	});

	it('is a copy of the parsed node for a coordinate its builder was given, in a slot and in a list', () => {
		const parsed = rs.parse(SOURCE, { depth: 1 });
		const fn = parsed.statements()[1];
		if (fn === undefined || !rs.is.functionItem(fn)) throw new Error('expected a function');
		const held = fn.parameters();
		if (held === undefined || !('$type' in held)) throw new Error('expected a parameter list');
		const built = b.functionItem({
			name: b.identifier('c'),
			parameters: heldCoordinate(held) as never,
			body: heldCoordinate(fn.body()) as never
		});
		expect(asNode(built.parameters()).$equals(fn.parameters())).toBe(false);
		expect(built.parameters()).toHaveLength(1);
		expect(built.body().$equals(fn.body())).toBe(false);
		expect(rs.render(built).toString()).toBe('fn c(x: u8) { let x = 1; }');
		const file = b.sourceFile({ statements: parsed.statements().map((statement) => heldCoordinate(statement as object)) as never });
		expect(asNode(file.statements()[1]).$equals(fn)).toBe(false);
		expect(file.statements()).toBe(file.statements());
		expect(rs.render(file).toString()).toBe('fn a() {}\n\nfn b(x: u8) { let x = 1; }\n');
	});

	it('keeps a node a side holds, and reads it back as that node', () => {
		const comment = b.blockComment(b.blockCommentRegular(' c '));
		const statement = b.expressionStatement(b.identifier('x')).$trivia.with({ leading: [comment] });
		expectGiven(statement.$trivia.leading()[0], comment);
		expect(rs.render(statement).toString()).toBe('/* c */ x;');
	});
});
