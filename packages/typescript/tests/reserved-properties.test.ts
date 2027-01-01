import { describe, expect, it } from 'vitest';
import typescript from '../src/index.ts';
import { createEngine } from '@semmetree/common';
import grammar from '../.smtree/src/grammar.json' with { type: 'json' };

const { reserved } = grammar;

const ts = await createEngine(typescript);

describe('the reserved set in effect at a position', () => {
	it('admits a keyword where a rule-level reserved set is empty', () => {
		const member = ts.build.memberExpression({ object: 'Symbol', operator: '.', property: 'for' } as never);
		expect(member.$render!()).toBe('Symbol.for');
		expect(ts.parse('Symbol.for;').$render!().toString()).toBe('Symbol.for;');
	});

	it.each(reserved.global.map((word) => word.value))('refuses %s as text in each shorthand slot', (value) => {
		const refusal = `'${value}' is a reserved word`;
		expect(() => ts.build.object([value] as never)).toThrow(`ObjectProperties.items: ${refusal}`);
		expect(() => ts.build.objectPattern([value] as never)).toThrow(`ObjectPatternProperties.items: ${refusal}`);
		expect(() => ts.build.objectAssignmentPattern({ name: value, default: 'a' } as never)).toThrow(`ObjectAssignmentPattern.name: ${refusal}`);
	});

	it.each(['x = { export, a };', '({ new } = o);', 'const { export } = o;', 'function f({ new = 1 }) {}'])('parses %s with an error', (src) => {
		expect(ts.parse(src).$errors).not.toEqual([]);
	});

	it.each(['f({ break });', 'const { for: x, typeof } = o;', '({ class = 1 } = o);'])('parses %s, which the parser cannot refuse', (src) => {
		expect(ts.parse(src).$errors).toEqual([]);
	});

	it.each(['f({ export: 1, new: 2 });', 'const { new: x } = o;'])('keeps export and new as keys: %s', (src) => {
		const tree = ts.parse(src);
		expect(tree.$errors).toEqual([]);
		expect(tree.$render!().toString()).toBe(src);
	});

	it('still refuses the keyword as text in a slot under the global set', () => {
		expect(() => ts.build.throwStatement('for' as never)).toThrow("ThrowStatement.expression: 'for' is a reserved word");
	});

	it.each(['a?.for;', 'a?.class();', 'a?.await;', 'a?.static;'])('parses %s after an optional chain', (src) => {
		const tree = ts.parse(src);
		expect(tree.$render!().toString()).toBe(src);
		expect(tree.$errors).toEqual([]);
	});

	it('builds an optional-chain member over a keyword property', () => {
		const member = ts.build.memberExpression({ object: 'a', operator: '?.', property: 'for' } as never);
		expect(member.$render!()).toBe('a?.for');
	});

	it.each([true, false])('renders the boolean %s as a literal value', (value) => {
		expect(ts.build.pair({ key: 'enabled', value } as never).$render!().toString()).toBe(`enabled: ${value}`);
	});

	it.each([
		['a?.for;', 'for'],
		['a?.class();', 'class'],
		['a?.await;', 'await'],
		['a.for;', 'for'],
		['a.b;', 'b'],
		['x = { type: 1 };', 'type']
	])('reads the name in %s as an identifier, never as a keyword kind', (src, word) => {
		const nodes = Array.from(ts.parse(src).$query().$descendants);
		const names = nodes.flatMap((node) => (typeof node !== 'number' && node.$type === ts.kinds.Identifier ? [(node as unknown as { $text(): string }).$text()] : []));
		expect(names).toContain(word);
		const kinds: readonly number[] = nodes.map((node) => (typeof node === 'number' ? node : node.$type));
		for (const keyword of [ts.kinds.ForKeyword, ts.kinds.ClassKeyword, ts.kinds.AwaitKeyword, ts.kinds.TypeKeyword]) expect(kinds).not.toContain(keyword);
	});
});
