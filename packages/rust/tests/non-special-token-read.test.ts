import { describe, expect, it } from 'vitest';
import rust from '../src/index.ts';
import { createEngine } from '@sittir/common';

const rs = await createEngine(rust);

type Token = { $type: number; content(): unknown; $render(): string };
type MacroCall = { arguments(): { delimTokens(): readonly Token[] } };

function readTokens(source: string): readonly Token[] {
	const root = rs.parse(source) as unknown as {
		statements(): readonly { content(): { expression(): MacroCall } }[];
	};
	return root.statements()[0]!.content().expression().arguments().delimTokens();
}

describe('a non_special_token whose only child is an anonymous token', () => {
	it("reads `'` and `as` as its content and renders them", () => {
		const tokens = readTokens("m!(x ' y as);");
		expect(tokens.map((token) => token.$type)).toEqual(Array(4).fill(rs.kinds.NonSpecialToken));
		expect(tokens.map((token) => token.$render().toString())).toEqual(['x', "'", 'y', 'as']);
		expect(tokens[1]!.content()).toBe(rs.kinds.Squote);
		expect(tokens[3]!.content()).toBe(rs.kinds.AsKeyword);
	});

	it("reads a primitive type's name as an identifier, as rustc reads any word in a token tree", () => {
		const tokens = readTokens('m!(i32 x);');
		expect(tokens.map((token) => (token.content() as { readonly $type: number }).$type)).toEqual([rs.kinds.Identifier, rs.kinds.Identifier]);
		expect(tokens.map((token) => token.$render().toString())).toEqual(['i32', 'x']);
		expect(tokens.map((token) => rust.is.portable.identifier(token.content() as never))).toEqual([true, true]);
	});

	it.each([
		'm!(i32);',
		'm!(i32::MAX);',
		'm!(Vec<i32>);'
	])('parses %s with `i32` an identifier, and renders it back', (source) => {
		const root = rs.parse(source, { errors: 'throw' });
		const tokens = readTokens(source).filter((token) => token.$render().toString() === 'i32');
		expect(tokens.map((token) => (token.content() as { readonly $type: number }).$type)).toEqual([rs.kinds.Identifier]);
		expect((root as unknown as { $render(): string }).$render().toString()).toBe(source);
	});

	it("keeps a primitive type's name a type in a `let`", () => {
		const root = rs.parse('fn f() { let x: i32 = 0; }', { errors: 'throw' }).$query() as unknown as { $descendants: { ofType(kind: number): Iterable<{ type(): unknown }> } };
		expect([...root.$descendants.ofType(rs.kinds.LetDeclaration)].map((declaration) => declaration.type())).toEqual([rs.kinds.I32Keyword]);
	});

	it("keeps a primitive type's name a type in a type position", () => {
		const parameter = (rs.parse('fn f(a: i32) {}').$query() as unknown as { $descendants: { ofType(kind: number): Iterable<{ type(): unknown }> } }).$descendants.ofType(rs.kinds.Parameter);
		expect([...parameter].map((p) => p.type())).toEqual([rs.kinds.I32Keyword]);
	});

	it('round-trips the macro source', () => {
		const source = "m!(x ' y as);";
		expect((rs.parse(source) as unknown as { $render(): string }).$render().toString()).toBe(source);
	});
});
