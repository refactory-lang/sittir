/**
 * Type-level pins for the shapes a config takes with no `$options`: each is admitted as before, and a kind's
 * options stay an optional trailing parameter.
 *
 * Compile-time only: `pnpm --filter @sittir/python type-check`.
 */

import { coerceToIntegerHexLong } from '../src/factories/coerce.ts';

export const bareText = coerceToIntegerHexLong('0xffL');

export const plainConfig = coerceToIntegerHexLong({ content: 'ff' });

export const withOptions = coerceToIntegerHexLong({ content: 'ff' }, {});
