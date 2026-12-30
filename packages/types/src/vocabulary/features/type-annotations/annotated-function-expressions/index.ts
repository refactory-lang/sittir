export type * from './expression.ts';

import type { TypeAnnotations } from '../index.ts';
import type { FunctionExpressions } from '../../function-expressions/index.ts';

/** Annotated function expressions: the type a function expression returns. */
export interface AnnotatedFunctionExpressions extends TypeAnnotations, FunctionExpressions {
	readonly 'annotated-function-expressions': true;
}
