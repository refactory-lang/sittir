import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import typescript from '../src/index.ts';
import { TSKindId } from '../src/types.ts';

const ts = await createEngine(typescript);

type Node = { readonly $_layout: { readonly at: { readonly $span: { readonly start: number; readonly end: number } } } };

describe('c.<slot>.is(modifier) on a slot whose kinds carry the modifier always or by their own slots', () => {
	const SOURCE = 'a?.b;\na.b;\na?.[0];\na[0];\nf?.();\nf();\n';
	const textOf = (node: unknown): string => {
		const { start, end } = (node as Node).$_layout.at.$span;
		return SOURCE.slice(start, end);
	};
	const statements = () => ts.parse(SOURCE).$query().$descendants.ofType(ts.kinds.ExpressionStatement);

	it('selects the statements whose expression chains optionally', () => {
		expect([...statements().where((c) => c.expression.is('optionalChain'))].map(textOf)).toEqual(['a?.b;', 'a?.[0];', 'f?.();']);
		expect([...statements().where((c) => c.expression.is('optionalChain').not())].map(textOf)).toEqual(['a.b;', 'a[0];', 'f();']);
	});

	it('selects natively what the read holds', () => {
		type Expression = { readonly $type: number; operator?(): number; optionalChain?(): boolean };
		const chains = (expression: Expression): boolean =>
			expression.$type === TSKindId.CallExpressionMember ||
			(expression.$type === TSKindId.MemberExpression && expression.operator?.() === TSKindId.OptionalChain) ||
			(expression.$type === TSKindId.SubscriptExpression && expression.optionalChain?.() === true);
		const reference = [...statements()].filter((statement) => chains((statement as { expression(): Expression }).expression())).map(textOf);
		expect([...statements().where((c) => c.expression.is('optionalChain'))].map(textOf)).toEqual(reference);
	});
});

describe('c.<slot>.is(modifier) on a slot whose kind spells the modifier by its form', () => {
	const SOURCE = 'x++;\n++x;\nx--;\n--x;\n';
	const textOf = (node: unknown): string => {
		const { start, end } = (node as Node).$_layout.at.$span;
		return SOURCE.slice(start, end);
	};
	const statements = () => ts.parse(SOURCE).$query().$descendants.ofType(ts.kinds.ExpressionStatement);

	it('selects the statements whose update comes before its argument', () => {
		expect([...statements().where((c) => c.expression.is('prefix'))].map(textOf)).toEqual(['++x;', '--x;']);
		expect([...statements().where((c) => c.expression.is('prefix').not())].map(textOf)).toEqual(['x++;', 'x--;']);
	});

	it('selects natively what the read holds', () => {
		const reference = [...statements()]
			.filter(
				(statement) =>
					(statement as { expression(): { readonly $type: number } }).expression().$type ===
					TSKindId.UpdateExpressionPrefix
			)
			.map(textOf);
		expect([...statements().where((c) => c.expression.is('prefix'))].map(textOf)).toEqual(reference);
	});
});
