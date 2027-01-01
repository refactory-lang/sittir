/**
 * Type-level pins: a qualified object creation takes a class body with or without type arguments, as both of its arms
 * do.
 *
 * Compile-time only: `pnpm --filter @semmetree/java type-check`.
 */

import type * as T from '../src/types.ts';

declare const object: NonNullable<T.ObjectCreationExpressionQualified.LooseConfig['object']>;
declare const typeArguments: NonNullable<T.ObjectCreationExpressionQualified.LooseConfig['typeArguments']>;
declare const callee: NonNullable<T.ObjectCreationExpressionQualified.LooseConfig['callee']>;
declare const args: NonNullable<T.ObjectCreationExpressionQualified.LooseConfig['arguments']>;
declare const body: NonNullable<T.ObjectCreationExpressionQualified.LooseConfig['body']>;

export function eachArmTakesAClassBody(): void {
	const withTypeArguments: T.ObjectCreationExpressionQualified.LooseArgs = [
		{ object, typeArguments, callee, arguments: args, body }
	];
	const withoutTypeArguments: T.ObjectCreationExpressionQualified.LooseArgs = [
		{ object, callee, arguments: args, body }
	];
	void withTypeArguments;
	void withoutTypeArguments;
}
