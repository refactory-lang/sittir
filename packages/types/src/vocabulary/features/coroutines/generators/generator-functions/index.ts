export type * from './declaration.ts';
export type * from './expression.ts';

import type { Generators } from '../index.ts';
import type { FunctionExpressions } from '../../../function-expressions/index.ts';

/** Generator functions: a function, function expression or method that yields values. */
export interface GeneratorFunctions extends Generators, FunctionExpressions {
	readonly 'generator-functions': true;
}
