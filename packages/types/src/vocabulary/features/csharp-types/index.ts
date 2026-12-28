export type * from './clause.ts';
export type * from './type.ts';

import type { ArrayCreationExpressions } from '../array-creation-expressions/index.ts';
import type { TypeAnnotations } from '../type-annotations/index.ts';
import type { StaticTypes } from '../type-annotations/static-types/index.ts';

/** C#'s types: the bounds that name no type, decimals, scoped references and arrays with a list of lengths for each pair of brackets. */
export interface CsharpTypes extends ArrayCreationExpressions, TypeAnnotations, StaticTypes {
	readonly 'csharp-types': true;
}
