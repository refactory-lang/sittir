export type * from './declaration.ts';

/** Variadic parameters: a function's last parameter takes any number of arguments. */
export interface VariadicParameters {
	readonly 'variadic-parameters': true;
}
