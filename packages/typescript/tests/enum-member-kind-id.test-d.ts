/**
 * Type-level pins: an enum member is given by its kind id, so its spelling is no type.
 *
 * Compile-time only: `pnpm --filter @semmetree/typescript type-check`.
 */

import typescript from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const e = await createEngine(typescript);
const base = { name: { $type: typescript.kinds.LhsExpression, content: typescript.kinds.Undefined as never } as never };

e.build.requiredParameter({ ...base, accessibilityModifier: typescript.kinds.PublicKeyword });

// @ts-expect-error a member is given by its kind id, not its spelling
e.build.requiredParameter({ ...base, accessibilityModifier: 'public' });
