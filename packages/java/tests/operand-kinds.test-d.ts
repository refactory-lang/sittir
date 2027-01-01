/**
 * Type-level pins: a cast's value is a unary expression, a switch expression or a
 * lambda, and the operand of a postfix `++` or `--` a primary or another postfix expression. A looser
 * expression stands there only in parentheses.
 *
 * Compile-time only: `pnpm --filter @semmetree/java type-check`.
 */

import type * as T from '../src/types.ts';

type CastValue = T.CastExpression.Config['expression'];
type PostfixOperand = T.UpdateExpressionPostfix.Config['argument'];

declare const sum: T.BinaryExpression.Parsed;
declare const choice: T.TernaryExpression.Parsed;
declare const assignment: T.AssignmentExpression.Parsed;
declare const test: T.InstanceofExpression.Parsed;
declare const negation: T.UnaryExpression.Parsed;
declare const cast: T.CastExpression.Parsed;
declare const lambda: T.LambdaExpression.Parsed;
declare const parenthesized: T.ParenthesizedExpression.Parsed;
declare const postfix: T.UpdateExpressionPostfix.Parsed;
declare const prefix: T.UpdateExpressionPrefix.Parsed;

export const castValues: CastValue[] = [negation, cast, lambda, parenthesized];
export const postfixOperands: PostfixOperand[] = [parenthesized, postfix];

// @ts-expect-error a cast takes a sum only in parentheses
export const castOfSum: CastValue = sum;
// @ts-expect-error a cast takes a conditional only in parentheses
export const castOfChoice: CastValue = choice;
// @ts-expect-error a cast takes an assignment only in parentheses
export const castOfAssignment: CastValue = assignment;
// @ts-expect-error a cast takes an instanceof test only in parentheses
export const castOfTest: CastValue = test;
// @ts-expect-error a postfix operator takes a sum only in parentheses
export const postfixOfSum: PostfixOperand = sum;
// @ts-expect-error a postfix operator takes a negation only in parentheses
export const postfixOfNegation: PostfixOperand = negation;
// @ts-expect-error a postfix operator takes a prefix one only in parentheses
export const postfixOfPrefix: PostfixOperand = prefix;
// @ts-expect-error a postfix operator takes a cast only in parentheses
export const postfixOfCast: PostfixOperand = cast;
