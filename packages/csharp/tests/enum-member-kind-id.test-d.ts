/**
 * Type-level pins: an enum member is given by its kind id, so its spelling is no type.
 *
 * Compile-time only: `pnpm --filter @sittir/csharp type-check`.
 */

import csharp from '../src/index.ts';
import { createEngine } from '@sittir/common';

const e = await createEngine(csharp);
const base = { name: { $type: csharp.kinds.Identifier, text: 'test' } as never, declarationListBody: csharp.kinds.DeclarationListBodyWithoutBody as never };

e.build.classDeclaration({ ...base, modifiers: [csharp.kinds.StaticKeyword] });

// @ts-expect-error a member is given by its kind id, not its spelling
e.build.classDeclaration({ ...base, modifiers: ['static'] });
