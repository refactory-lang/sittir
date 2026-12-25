export type * from './declaration.ts';
export type * from './expression.ts';
export type * from './type.ts';

/** Array dimensions: brackets that stand apart from the element type, one item for each pair, as in `int a[][]`, `int f()[]` and `new int[3][]`, and the attributes of a pair, as in `int @A []`. */
export interface ArrayDimensions {
	readonly 'array-dimensions': true;
}
