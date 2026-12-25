import type * as V from '../../types/src/vocabulary/index.ts';
import type { RustMap } from '../src/portable/map.ts';

type PathIn<T> = T extends { readonly $path: infer P } ? P : never;
type Read = V.Read<RustMap, 'declaration.member.method'>;
type InParameters = Extract<PathIn<Read['parameters'][number]>, 'declaration.parameter.receiver'>;
type InReceiver = Extract<PathIn<NonNullable<Read['receiver']>>, 'declaration.parameter.receiver'>;

export const parametersHoldNoReceiver: [InParameters] extends [never] ? true : false = true;
export const receiverHoldsIt: [InReceiver] extends [never] ? true : false = false;
