/**
 * Type-level pins: the map entries these reads fixed fit the vocabulary's contract.
 *
 * Compile-time only: `pnpm --filter @semmetree/go type-check`.
 */

import type * as V from '@semmetree/types/vocabulary';
import type { GoMap } from '../src/portable/map.ts';

type MisfitAt<K extends string> = Extract<V.Fits<GoMap>, { readonly fitsNoDefault: K }>;

export const aRawStringPathFitsAWildcardImport: [MisfitAt<'declaration.import.wildcard.module'>] extends [never] ? true : false = true;
export const aGenericTypeInstantiatesATypeName: [MisfitAt<'type.expression.instantiation.type'>] extends [never] ? true : false = true;
