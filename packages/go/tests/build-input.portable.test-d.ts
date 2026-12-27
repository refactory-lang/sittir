import type * as V from '../../types/src/vocabulary/index.ts';
import type { GoMap } from '../src/portable/map.ts';

// @ts-expect-error a docstring is Python's: no other method holds its documentation
export const methodDoc: V.BuildInput<GoMap, 'declaration.member.method'>['doc'] = 'x';
