import type * as V from '../../types/src/vocabulary/index.ts';
import type { TypeScriptMap } from '../src/portable/map.ts';

type PathIn<T> = T extends { readonly $path: infer P } ? P : never;
type Read = V.Read<TypeScriptMap, 'declaration.function'>;
type InParameters = Extract<PathIn<Read['parameters'][number]>, 'declaration.parameter.receiver'>;
type InReceiver = Extract<PathIn<NonNullable<Read['receiver']>>, 'declaration.parameter.receiver'>;

export const parametersHoldNoReceiver: [InParameters] extends [never] ? true : false = true;
export const receiverHoldsIt: [InReceiver] extends [never] ? true : false = false;

type ReadAt<T, P> = Extract<T, { readonly $path: P }>;
type Holds<T, P> = [ReadAt<T, P>] extends [never] ? false : true;
type Item<T> = NonNullable<T> extends readonly (infer I)[] ? I : NonNullable<T>;
type InImport = ReadAt<Item<V.Read<TypeScriptMap, 'clause.import.attributes'>['elements']>, 'element.pair'>;
type InObject = ReadAt<Item<V.Read<TypeScriptMap, 'expression.collection.object'>['properties']>, 'element.pair'>;

export const importKeyIsNeverComputed: Holds<InImport['key'], 'identifier.computed'> = false;
export const objectKeyMayBeComputed: Holds<InObject['key'], 'identifier.computed'> = true;

type InTypeQuery = ReadAt<V.Read<TypeScriptMap, 'type.expression.unary.typeof'>['expression'], 'expression.instantiation'>;
type InExpression = ReadAt<Item<V.Read<TypeScriptMap, 'statement.return'>['expression']>, 'expression.instantiation'>;

export const typeQueryInstantiatesNoCall: Holds<InTypeQuery['function'], 'expression.call'> = false;
export const expressionInstantiatesCalls: Holds<InExpression['function'], 'expression.call'> = true;
