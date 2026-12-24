/**
 * Type-level pins for a kind's options: they go in its own config at every depth, each one optional, and a
 * kind's arm admits only that kind's own. The fields a default form pins may be left out at every depth too, together.
 *
 * Compile-time only: `pnpm --filter @sittir/typescript type-check`.
 */

import { buildDebuggerStatement } from '../src/factories/objects.ts';
import { coerceToClassStaticBlock, coerceToExpressionStatement, coerceToNumberHex, coerceToTryStatement } from '../src/factories/coerce.ts';
import { TSKindId } from '../src/kinds.ts';
import type * as T from '../src/types.ts';

const built = buildDebuggerStatement();

export const tagged = coerceToExpressionStatement({ $type: TSKindId.NumberHex, content: 'ff', radixPrefix: '0X' });

export const taggedWithout = coerceToExpressionStatement({ $type: TSKindId.NumberHex, content: 'ff' });

export const nested = coerceToTryStatement({
	body: { statements: [built] },
	finalizer: { body: { statements: [built], terminator: TSKindId.AutomaticSemicolon } }
});

export const nestedWithout = coerceToClassStaticBlock({ body: { statements: [built] } });

export const nestedOwn = coerceToClassStaticBlock({ body: { statements: [built], terminator: TSKindId.AutomaticSemicolon } });

export const heldWithout: T.StatementBlock.LooseConfig = {
	statements: [{ $type: TSKindId.ExpressionStatement, expression: 'x' }, { $type: TSKindId.ReturnStatement }]
};

export const heldWith: T.StatementBlock.LooseConfig = {
	statements: [{ $type: TSKindId.ExpressionStatement, expression: 'x', terminator: TSKindId.AutomaticSemicolon }]
};

export const heldTwoDeep: T.StatementBlock.LooseConfig = {
	statements: [{ $type: TSKindId.ExpressionStatement, expression: { $type: TSKindId.NumberHex, content: 'ff' } }]
};

export const heldDefaultForm: T.InterfaceDeclaration.LooseConfig = { name: 'A', body: { members: [] } };

export const heldOtherForm: T.InterfaceDeclaration.LooseConfig = { name: 'A', body: { opening: '{|', members: [], closing: '|}' } };

// @ts-expect-error a form's braces go together
export const heldHalfForm: T.InterfaceDeclaration.LooseConfig = { name: 'A', body: { opening: '{|', members: [] } };

// @ts-expect-error an expression statement needs its expression
export const heldMissing: T.StatementBlock.LooseConfig = { statements: [{ $type: TSKindId.ExpressionStatement }] };

// @ts-expect-error a hex number takes no option named terminator
export const foreign = coerceToExpressionStatement({ $type: TSKindId.NumberHex, content: 'ff', terminator: TSKindId.Semi });

const configured = coerceToNumberHex({ content: 'ff', radixPrefix: '0X' });

export const configuredSpelling: '0X' = configured._radixPrefix;

declare const optional: { readonly content: string; readonly radixPrefix?: '0X' };

const optionalConfigured = coerceToNumberHex(optional);

export const optionalSpelling: '0x' | '0X' = optionalConfigured._radixPrefix;

// @ts-expect-error an optional spelling may be given, so the node may spell it '0X'
export const notOnlyDefault: '0x' = optionalConfigured._radixPrefix;
