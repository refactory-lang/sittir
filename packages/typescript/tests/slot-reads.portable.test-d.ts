import type * as V from '../../types/src/vocabulary/index.ts';
import type { TypeScriptMap } from '../src/portable/map.ts';

type PathIn<T> = T extends { readonly $path: infer P } ? P : never;
type Read = V.Read<TypeScriptMap, 'declaration.function'>;
type InParameters = Extract<PathIn<Read['parameters'][number]>, 'declaration.parameter.receiver'>;
type InReceiver = Extract<PathIn<NonNullable<Read['receiver']>>, 'declaration.parameter.receiver'>;

export const parametersHoldNoReceiver: [InParameters] extends [never] ? true : false = true;
export const receiverHoldsIt: [InReceiver] extends [never] ? true : false = false;
