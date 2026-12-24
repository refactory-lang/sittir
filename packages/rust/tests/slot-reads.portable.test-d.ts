import type * as V from '../../types/src/vocabulary/index.ts';
import type { RustMap } from '../src/portable/map.ts';

type PathIn<T> = T extends { readonly $path: infer P } ? P : never;
type Read = V.Read<RustMap, 'declaration.member.method'>;
type InParameters = Extract<PathIn<Read['parameters'][number]>, 'declaration.parameter.receiver'>;
type InReceiver = Extract<PathIn<NonNullable<Read['receiver']>>, 'declaration.parameter.receiver'>;

export const parametersHoldNoReceiver: [InParameters] extends [never] ? true : false = true;
export const receiverHoldsIt: [InReceiver] extends [never] ? true : false = false;

type ReadAt<T, P> = Extract<T, { readonly $path: P }>;
type Holds<T, P> = [ReadAt<T, P>] extends [never] ? false : true;
type InType = ReadAt<V.Read<RustMap, 'declaration.constant'>['type'], 'identifier.qualified'>;
type InCall = ReadAt<V.Read<RustMap, 'expression.call'>['callee'], 'identifier.qualified'>;

export const typeQualifiedByGeneric: Holds<NonNullable<InType['qualifier']>, 'type.expression.instantiation'> = true;
export const callQualifiedByNoGeneric: Holds<NonNullable<InCall['qualifier']>, 'type.expression.instantiation'> = false;
