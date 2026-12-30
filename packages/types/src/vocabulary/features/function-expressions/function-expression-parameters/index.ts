export type * from './expression.ts';

import type { FunctionExpressions } from '../index.ts';

/** Function expression parameters: a function expression always writes its parameter list, empty or not. */
export interface FunctionExpressionParameters extends FunctionExpressions {
	readonly 'function-expression-parameters': true;
}
