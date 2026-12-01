/**
 * Type-level pins for the options of a loose config at the top level: they go in its `$options` block, typed by
 * the kind, and never beside its slots.
 *
 * Compile-time only: `pnpm --filter @sittir/typescript type-check`.
 */

import { coerceToNumberHex } from '../src/factories/coerce.ts';
import { buildDebuggerStatement, buildNumberHex } from '../src/factories/objects.ts';
import { coerceToFinallyClause, coerceToStatementBlock, coerceToTryStatement } from '../src/factories/coerce.ts';
import type { FinallyClause, StatementBlock } from '../src/types.ts';

declare const statements: StatementBlock.LooseConfig['statements'];

export const admitted: StatementBlock.LooseConfig = { statements, $options: { terminator: 0 as never } };

export const withoutOptions: StatementBlock.LooseConfig = { statements };

// @ts-expect-error a statement block takes no option named bogus
export const undeclared: StatementBlock.LooseConfig = { statements, $options: { bogus: 1 } };

// @ts-expect-error an option key beside the slots of a config is not admitted
export const beside: StatementBlock.LooseConfig = { statements, terminator: 0 as never };

const hex = coerceToNumberHex({ content: 'ff', $options: { radixPrefix: '0X' } });

export const spelledByBlock: '0X' = hex._radixPrefix;

const undefinedBlock = coerceToNumberHex({ content: 'ff', $options: { radixPrefix: undefined } }, { radixPrefix: '0X' });

export const keepsExplicit: '0X' | '0x' = undefinedBlock._radixPrefix;

const built = buildDebuggerStatement();

export const listArray = coerceToStatementBlock([built]);

export const listSpread = coerceToStatementBlock(built, built);

export const listConfig = coerceToStatementBlock({ statements: [built] });

export const wrapperArray = coerceToFinallyClause([built]);

export const wrapperConfig = coerceToFinallyClause({ statements: [built] });

export const wrapperBody: FinallyClause.LooseConfig = { body: [built] };

export const shorthandChild = coerceToTryStatement({ body: [built] });

export const hexText = coerceToNumberHex('0xff');

export const hexConfig = coerceToNumberHex({ content: 'ff' });

export const strictWithoutOptions = buildNumberHex('ff');
