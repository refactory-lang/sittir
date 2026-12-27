export type * from './expression.ts';

/** Sequence expressions: several expressions evaluated in turn, the last one giving the value. */
export interface SequenceExpressions {
	readonly 'sequence-expressions': true;
}
