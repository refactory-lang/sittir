/**
 * Type-level pins for the shapes a config takes with no `$options`: each is admitted as before, and a kind's
 * options stay an optional trailing parameter.
 *
 * Compile-time only: `pnpm --filter @sittir/rust type-check`.
 */

import { coerceToLastMatchArm } from '../src/factories/coerce.ts';
import type { LastMatchArm } from '../src/types.ts';

declare const config: LastMatchArm.LooseConfig;

export const plainConfig = coerceToLastMatchArm(config);

export const withOptions = coerceToLastMatchArm(config, {});
