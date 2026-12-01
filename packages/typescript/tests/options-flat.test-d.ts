/**
 * Type-level pins for a kind's options: they go in its own config at every depth, each one optional, and a
 * kind's arm admits only that kind's own.
 *
 * Compile-time only: `pnpm --filter @sittir/typescript type-check`.
 */

import { buildDebuggerStatement } from '../src/factories/objects.ts';
import { coerceToClassStaticBlock, coerceToExpressionStatement, coerceToNumberHex, coerceToTryStatement } from '../src/factories/coerce.ts';
import { TSKindId } from '../src/kinds.ts';

const built = buildDebuggerStatement();

export const tagged = coerceToExpressionStatement({ $type: TSKindId.NumberHex, content: 'ff', radixPrefix: '0X' });

export const taggedWithout = coerceToExpressionStatement({ $type: TSKindId.NumberHex, content: 'ff' });

export const nested = coerceToTryStatement({
	body: { statements: [built] },
	finalizer: { body: { statements: [built], terminator: TSKindId.AutomaticSemicolon } }
});

export const nestedWithout = coerceToClassStaticBlock({ body: { statements: [built] } });

export const nestedOwn = coerceToClassStaticBlock({ body: { statements: [built], terminator: TSKindId.AutomaticSemicolon } });

// @ts-expect-error a hex number takes no option named terminator
export const foreign = coerceToExpressionStatement({ $type: TSKindId.NumberHex, content: 'ff', terminator: TSKindId.Semi });

const configured = coerceToNumberHex({ content: 'ff', radixPrefix: '0X' });

export const configuredSpelling: '0X' = configured._radixPrefix;

declare const optional: { readonly content: string; readonly radixPrefix?: '0X' };

const optionalConfigured = coerceToNumberHex(optional);

export const optionalSpelling: '0x' | '0X' = optionalConfigured._radixPrefix;

// @ts-expect-error an optional spelling may be given, so the node may spell it '0X'
export const notOnlyDefault: '0x' = optionalConfigured._radixPrefix;
