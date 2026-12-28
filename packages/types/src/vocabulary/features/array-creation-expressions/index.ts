export type * from './expression.ts';
export type * from './type.ts';

/** Array creation expressions: a new array, created with the length of each of its dimensions, and with one item for each pair of brackets behind those of the lengths, as in `new int[3][]`. */
export interface ArrayCreationExpressions {
	readonly 'array-creation-expressions': true;
}
