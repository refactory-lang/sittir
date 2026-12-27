import type * as V from '../../types/src/vocabulary/index.ts';
import type { PythonMap } from '../src/portable/map.ts';

type Lacks<P extends keyof V.Paths<PythonMap>> = V.Paths<PythonMap>[P] extends { readonly $missing: unknown } ? true : false;

export const barePrimitive: Lacks<'type.primitive'> = true;
export const stringType: Lacks<'type.primitive.string'> = false;
export const integerType: Lacks<'type.primitive.integral'> = false;
