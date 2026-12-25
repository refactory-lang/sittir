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

type ReadAt<T, P> = Extract<T, { readonly $path: P }>;
type Holds<T, P> = [ReadAt<T, P>] extends [never] ? false : true;
type Bare = 'expression.collection.tuple.bare';
type InSubscript = ReadAt<NonNullable<V.Read<PythonMap, 'expression.subscript'>['index']>, Bare>;
type InReturn = ReadAt<NonNullable<V.Read<PythonMap, 'statement.return'>['expression']>, Bare>;

export const subscriptHoldsSlices: Holds<NonNullable<InSubscript['elements']>[number], 'expression.slice'> = true;
export const returnHoldsNoSlice: Holds<NonNullable<InReturn['elements']>[number], 'expression.slice'> = false;

type Listed = 'pattern.expression.collection.list';
type InCase = ReadAt<NonNullable<V.Read<PythonMap, 'clause.case.match'>['pattern']>, Listed>;
type InTarget = ReadAt<NonNullable<V.Read<PythonMap, 'clause.comprehension.for'>['target']>, Listed>;

export const caseHoldsNumbers: Holds<NonNullable<InCase['elements']>[number], 'literal.number.integer'> = true;
export const targetHoldsNoNumber: Holds<NonNullable<InTarget['elements']>[number], 'literal.number.integer'> = false;
