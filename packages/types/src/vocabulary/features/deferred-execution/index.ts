export type * from './statement.ts';

/** Deferred execution: a statement run when its scope exits. */
export interface DeferredExecution {
	readonly 'deferred-execution': true;
}
