/**
 * Type-level pins: a member whose body is a choice of arms, one of them only `;`, builds with or without its body, and
 * a yield statement with or without its expression.
 *
 * Compile-time only: `pnpm --filter @semmetree/csharp type-check`.
 */

import csharp from '../src/index.ts';
import type * as T from '../src/types.ts';

declare const returnType: NonNullable<T.MethodDeclaration.LooseConfig['returnType']>;
declare const name: NonNullable<T.MethodDeclaration.LooseConfig['name']>;
declare const parameters: NonNullable<T.MethodDeclaration.LooseConfig['parameters']>;
declare const body: NonNullable<T.MethodDeclaration.LooseConfig['body']>;

export function aMethodBuildsWithOrWithoutABody(): void {
	const bodiless: T.MethodDeclaration.LooseArgs = [{ returnType, name, parameters }];
	const withBody: T.MethodDeclaration.LooseArgs = [{ returnType, name, parameters, body }];
	void bodiless;
	void withBody;
}

declare const expression: NonNullable<T.YieldStatementReturn.LooseConfig['expression']>;

export function aYieldBuildsWithOrWithoutAnExpression(): void {
	const yieldBreak: T.YieldStatement = csharp.kinds.YieldStatementBreak;
	const yieldReturn: T.YieldStatementReturn.LooseArgs = [expression];
	void yieldBreak;
	void yieldReturn;
}
