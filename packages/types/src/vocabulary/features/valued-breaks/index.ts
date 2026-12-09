export type * from './statement.ts';

/** Valued breaks: a `break` that carries a value out of the construct it leaves. */
export interface ValuedBreaks {
	readonly 'valued-breaks': true;
}
