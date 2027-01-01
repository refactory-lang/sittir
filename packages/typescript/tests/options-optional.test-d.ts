/**
 * Type-level pins for the shapes a config takes with no options: each is admitted as before, and a kind's
 * options stay an optional trailing parameter.
 *
 * Compile-time only: `pnpm --filter @semmetree/typescript type-check`.
 */

import { buildDebuggerStatement, buildNumberHex } from '../src/factories/objects.ts';
import { coerceToFinallyClause, coerceToNumberHex, coerceToStatementBlock, coerceToTryStatement } from '../src/factories/coerce.ts';
import type { FinallyClause } from '../src/types.ts';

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
