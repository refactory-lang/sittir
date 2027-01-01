/**
 * Type-level pin: which strict rows accept the kind's own built node. A
 * strict builder does not take its own node as a copy or a pass-through; the
 * only kinds whose `BuildArgs` admit it are the ones whose one slot can hold
 * the kind itself, where the node is that slot's value and the call wraps
 * it. A macro's token tree is one kind for a matcher and a transcriber, and
 * its own type may hold either's tokens, so no row takes it: a tree goes in
 * as the one its tokens make it.
 *
 * Compile-time only: `pnpm --filter @semmetree/rust type-check`.
 */

import type { Expect, SameKinds, TakesOwnNode } from '../../types/tests/support/row-is-the-call.ts';
import { ir } from '../src/ir-strict.ts';
import { TSKindId } from '../src/kinds.ts';
import type * as T from '../src/types.ts';

export type StrictRowsThatTakeTheirOwnNode = Expect<
	SameKinds<
		TakesOwnNode<T.TypeKeyOf, T.NamespaceMap, 'BuildArgs'>,
		  'arrayExpressionList'
		| 'awaitExpression'
		| 'delimTokenTreeBrace'
		| 'delimTokenTreeBracket'
		| 'delimTokenTreeParen'
		| 'parenthesizedExpression'
		| 'parenthesizedPattern'
		| 'parenthesizedType'
		| 'pointerTypeImmutable'
		| 'pointerTypeMutable'
		| 'rangeExpressionLowerBounded'
		| 'rangeExpressionUpperBounded'
		| 'referenceExpressionBare'
		| 'referenceExpressionMutable'
		| 'referenceExpressionRaw'
		| 'referenceExpressionRawMutable'
		| 'returnExpression'
		| 'slicePattern'
		| 'sliceType'
		| 'tryExpression'
		| 'tupleExpression'
		| 'tuplePattern'
		| 'tupleType'
		| 'useList'
		| 'yieldExpression'
	>
>;

export function tokenTrees(): void {
	const x = ir.metavariable('x');
	const tree = ir.tokenTree.paren(x);
	const pattern = ir.tokenTreePattern.paren(ir.tokenBindingPattern({ name: x, fragment: TSKindId.ExprKeyword }));

	ir.tokenTree.paren(tree);
	ir.tokenTreePattern.paren(pattern);
	ir.macroRule({ matcher: ir.tokenTreePattern.paren(pattern), transcriber: ir.tokenTree.paren(tree) });
	// @ts-expect-error a transcriber holds no fragment specifier
	ir.macroRule({ matcher: pattern, transcriber: pattern });
}
