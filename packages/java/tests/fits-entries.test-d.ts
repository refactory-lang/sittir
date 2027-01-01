/**
 * Type-level pins: the map entries these reads fixed fit the vocabulary's contract.
 *
 * Compile-time only: `pnpm --filter @semmetree/java type-check`.
 */

import type * as V from '@semmetree/types/vocabulary';
import type { JavaMap } from '../src/portable/map.ts';

type MisfitAt<K extends string> = Extract<V.Fits<JavaMap>, { readonly fitsNoDefault: K }>;

export const aClassHoldsItsInterfaces: [MisfitAt<'declaration.type.class.implements'>] extends [never] ? true : false = true;

export const aQualifiedSuperSpellsItsProperty: [MisfitAt<'expression.member.property'>] extends [never] ? true : false = true;
