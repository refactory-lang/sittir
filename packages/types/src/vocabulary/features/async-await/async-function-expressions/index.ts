export type * from './expression.ts';

import type { AsyncAwait } from '../index.ts';
import type { FunctionExpressions } from '../../function-expressions/index.ts';

/** Asynchronous function expressions: an anonymous function that suspends at `await`. */
export interface AsyncFunctionExpressions extends AsyncAwait, FunctionExpressions {
	readonly 'async-function-expressions': true;
}
