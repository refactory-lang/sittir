import type * as V from '../../types/src/vocabulary/index.ts';
import type { PythonMap } from '../src/portable/map.ts';

type PathIn<T> = T extends { readonly $path: infer P } ? P : never;
type Read = V.Read<PythonMap, 'pattern.expression.call.construct'>;
type InArguments = PathIn<NonNullable<Read['arguments']>[number]>;
type InFields = PathIn<NonNullable<Read['fields']>[number]>;

export const argumentsHoldNoKeywordPattern: [Extract<InArguments, 'pattern.element.struct.field'>] extends [never] ? true : false = true;
export const argumentsHoldValues: [Extract<InArguments, 'literal.string'>] extends [never] ? true : false = false;
export const fieldsHoldKeywordPatterns: [Extract<InFields, 'pattern.element.struct.field'>] extends [never] ? true : false = false;
export const fieldsHoldNoValue: [Extract<InFields, 'literal.string'>] extends [never] ? true : false = true;
