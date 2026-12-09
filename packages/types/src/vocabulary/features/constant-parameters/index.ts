export type * from './declaration.ts';

/** Constant parameters: a parameter the function's body cannot assign. */
export interface ConstantParameters {
	readonly 'constant-parameters': true;
}
