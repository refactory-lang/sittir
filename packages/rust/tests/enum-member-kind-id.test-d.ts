/**
 * Type-level pins: an enum member is given by its kind id, so its spelling is no type.
 *
 * Compile-time only: `pnpm --filter @semmetree/rust type-check`.
 */

import rust from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const e = await createEngine(rust);
const base = { name: { $type: rust.kinds.Metavariable, name: 'test' } as never };

e.build.tokenBindingPattern({ ...base, fragment: rust.kinds.ExprKeyword });

// @ts-expect-error a member is given by its kind id, not its spelling
e.build.tokenBindingPattern({ ...base, fragment: 'expr' });
