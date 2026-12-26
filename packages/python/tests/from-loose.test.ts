/**
 * Loose-input from() tests — exercise the C6-prereq resolver scaffolding.
 *
 * These are the T052d-i / T052d-ii / T052d-iii cases that corpus-validation
 * doesn't cover (it feeds materialized UntypedNode both ways). Here we feed
 * developer-shaped loose input — strings, kind-tagged objects, primitive
 * coercion — and check the resolvers produce the right UntypedNode.
 */

import { describe, it, expect } from 'vitest';
import python from '../src/index.ts';
import { createEngine } from '@sittir/common';

const py = await createEngine(python);

describe('loose from() — string input for leaf-typed fields (T052d-i)', () => {
	it('identifier field accepts a bare string', () => {
		// dotted_name's leading and repeated `.`-separated occurrences are
		// both fielded as `names`, so dotted_name is a genuine tree-sitter
		// field-backed container: its `from()` takes the standard
		// `{names: [...]}` object shape, not a rest-args spread of
		// elements. The `names` field itself accepts bare strings via
		// leaf-shorthand resolution.
		const result = py.build.dottedName({ names: ['foo'] } as any) as any;
		expect(result.$type).toBe(py.kinds.DottedName);
	});

	it('aliased_import accepts string for both export and name', () => {
		// aliased_import: { export: dotted_name, name: identifier }
		// Loose: `export` needs at least one identifier for its dotted_name
		// field; `name` is a bare-string leaf field.
		const result = py.build.aliasedImport({
			export: { names: ['os'] } as any,
			name: 'system' as any
		}) as any;
		expect(result.$type).toBe(py.kinds.AliasedImport);
	});
});

describe('loose from() — kind-tagged object dispatch (T052d-ii)', () => {
	it('object with `$type` field routes through _resolveByKind', () => {
		// The value expression resolves a kind-tagged input through the common resolver.
		const result = py.build.assignment.untyped({
			name: 'x',
			// @ts-expect-error tagged text exercises the runtime loose-input boundary
			value: { $type: py.kinds.IntegerDecimalPlain, text: '42' }
		});
		expect(result.$type).toBe(py.kinds.AssignmentUntyped);
		expect(result.value()).toMatchObject({ $type: py.kinds.IntegerDecimalPlain });
		expect(String(py.render(result.value()))).toBe('42');
	});

	it('a leaf tag builds that leaf from its text', () => {
		// @ts-expect-error tagged text exercises the runtime loose-input boundary
		const result = py.build.assignment.untyped({ name: 'x', value: { $type: py.kinds.Identifier, text: 'y' } });
		expect(result.value()).toMatchObject({ $type: py.kinds.Identifier });
		expect(String(py.render(result.value()))).toBe('y');
	});

	it('a leaf tag without its text throws naming the shape', () => {
		// @ts-expect-error an identifier tag needs text, not a value field
		expect(() => py.build.assignment.untyped({ name: 'x', value: { $type: py.kinds.Identifier, value: 'y' } })).toThrow(
			/^AssignmentUntyped\.value: identifier takes its text: \{ \$type: <kind id>, text: "\.\.\." \}$/
		);
	});
});

describe('loose from() — a supertype kind tag', () => {
	it('is refused, naming what the slot takes', () => {
		expect(() => py.build.expressionStatement({ $type: py.kinds.PrimaryExpression, text: '1' } as any)).toThrow(
			/^ExpressionStatement\.content: takes expression, .*\byield, not primary_expression$/
		);
	});

	it('is refused when it is a name string', () => {
		expect(() => py.build.expressionStatement({ $type: 'integer_decimal', text: '1' } as any)).toThrow(
			/^ExpressionStatement\.content: takes expression, .*\byield, not \{"\$type":"integer_decimal","text":"1"\}$/
		);
	});
});

describe('loose from() — supertype subtype (T052d-iii)', () => {
	it('expression field accepts any concrete expression subtype as kind-tagged input', () => {
		// expression_statement has children of type expression. Loose:
		// pass a kind-tagged object — the resolver should route via
		// _resolveByKind to the integer factory.
		const result = py.build.expressionStatement({
			$type: py.kinds.IntegerDecimalPlain,
			text: '1'
		} as any) as any;
		expect(result.$type).toBe(py.kinds.ExpressionStatement);
		expect(result.content().$type).toBe(py.kinds.IntegerDecimalPlain);
	});
});

describe('loose from() — UntypedNode passthrough still works', () => {
	it('pre-built UntypedNode is placed as given: its kind and its text', () => {
		const untypedNode = py.build.integer('42');
		const result = py.build.assignment.untyped({
			name: 'x',
			value: untypedNode
		});
		expect(result.$type).toBe(py.kinds.AssignmentUntyped);
		const value = result.value() as unknown as { readonly $type: number; $text(): string };
		expect([value.$type, value.$text()]).toEqual([untypedNode.$type, untypedNode.$text()]);
	});
});
