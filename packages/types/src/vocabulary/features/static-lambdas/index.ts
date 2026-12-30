export type * from './expression.ts';

/** Static lambdas: a lambda that takes nothing from the code around it, or outlives it. */
export interface StaticLambdas {
	readonly 'static-lambdas': true;
}
