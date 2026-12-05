export type * from './expression.ts';

/** Go's expressions: elided composite literals, assignment of several values, bit clear, full slice expressions and channel receives. */
export interface GoExpressions {
	readonly 'go-expressions': true;
}
