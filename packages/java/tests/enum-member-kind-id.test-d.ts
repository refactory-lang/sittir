/**
 * Type-level pins: an enum member is given by its kind id, so its spelling is no type.
 *
 * Compile-time only: `pnpm --filter @semmetree/java type-check`.
 */

import java from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const e = await createEngine(java);
const base = { module: { $type: java.kinds.Identifier, text: 'test' } as never };

e.build.requiresModuleDirective({ ...base, modifiers: [java.kinds.StaticKeyword] });

// @ts-expect-error a member is given by its kind id, not its spelling
e.build.requiresModuleDirective({ ...base, modifiers: ['static'] });
