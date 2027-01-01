/**
 * Type-level pins: a modifier is given by its kind id or its word, and a word that is no modifier is refused.
 *
 * Compile-time only: `pnpm --filter @semmetree/csharp type-check`.
 */

import csharp from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const e = await createEngine(csharp);
const base = { name: { $type: csharp.kinds.Identifier, text: 'test' } as never, members: csharp.kinds.DeclarationListBodyWithoutBody as never };

e.build.classDeclaration({ ...base, modifiers: [csharp.kinds.StaticKeyword] });

e.build.classDeclaration({ ...base, modifiers: ['static'] });

// @ts-expect-error `class` is no modifier
e.build.classDeclaration({ ...base, modifiers: ['class'] });
