export type * from './expression.ts';
export type * from './type.ts';

/** Array creation expressions: a new array, created with the length of each of its dimensions; a length with attributes of its own is a dimension that holds it, as in `new int @A [3]`. */
export interface ArrayCreationExpressions {
	readonly 'array-creation-expressions': true;
}
