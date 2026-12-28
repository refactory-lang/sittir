export type * from './clause.ts';
export type * from './type.ts';

import type { TypeAnnotations } from '../type-annotations/index.ts';
import type { StaticTypes } from '../type-annotations/static-types/index.ts';

/** C#'s types: the bounds that name no type, decimals, scoped references and arrays of a stated length. */
export interface CsharpTypes extends TypeAnnotations, StaticTypes {
	readonly 'csharp-types': true;
}
