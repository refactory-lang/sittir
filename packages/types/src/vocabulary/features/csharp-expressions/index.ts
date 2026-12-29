export type * from './argument.ts';
export type * from './expression.ts';
export type * from './identifier.ts';
export type * from './literal.ts';

import type { StringInterpolation } from '../string-interpolation/index.ts';
import type { Attributes } from '../attributes/index.ts';
import type { NamedArguments } from '../named-arguments/index.ts';

/** C#'s expressions: declarations and typed references as operands, copies with changed members, bare, inferred and stack-allocated lists, positions from the end, default values, and the alignment of an interpolation. */
export interface CsharpExpressions extends StringInterpolation, Attributes, NamedArguments {
	readonly 'csharp-expressions': true;
}
