import { expectTypeOf } from 'vitest';
import type { PortableSurface } from '@semmetree/types';
import type { JavaAPI } from '../src/index.ts';

// A value that no form has on its own is a step to the narrower one beneath it, and no build function.
declare const jv: PortableSurface<JavaAPI>;
const { field } = jv.build.declaration.member;
const given = { attributes: [], type: 'int', declarators: [{ $path: 'declaration.variable', name: 'x', dimensions: [] }] } as const;

expectTypeOf(field.static.protected.internal(given)).toEqualTypeOf(field.protected.internal(given));
field.protected.transient.internal(given);
// @ts-expect-error java has no word for a level open to subclasses alone
field.protected(given);
// @ts-expect-error java has no word for it with a modifier either
field.static.protected(given);
