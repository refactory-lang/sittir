/**
 * Type-level pins: an enum member is given by its kind id, so its spelling is no type.
 *
 * Compile-time only: `pnpm --filter @semmetree/scm type-check`.
 */

import scm from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const e = await createEngine(scm);
const base = {};

e.build.listElementQuantifier({ ...base, quantifier: scm.kinds.Star });

// @ts-expect-error a member is given by its kind id, not its spelling
e.build.listElementQuantifier({ ...base, quantifier: '*' });
