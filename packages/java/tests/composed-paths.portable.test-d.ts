import type * as V from '../../types/src/vocabulary/index.ts';
import type { JavaMap } from '../src/portable/map.ts';

type Lacks<P extends keyof V.Paths<JavaMap>> = V.Paths<JavaMap>[P] extends { readonly $missing: unknown } ? true : false;

export const privateField: Lacks<'declaration.member.field.private'> = false;
export const privateAutoAccessor: Lacks<'declaration.member.property.private'> = true;
export const publicTupleStruct: Lacks<'declaration.type.struct.tuple.public'> = true;
