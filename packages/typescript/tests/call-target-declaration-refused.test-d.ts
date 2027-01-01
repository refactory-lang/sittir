/**
 * Type-level pins: a declaration is refused where a call or `new` target is expected, whether it is
 * a query result, a statement narrowed by its kind, or a built node.
 *
 * Compile-time only: `pnpm --filter @semmetree/typescript type-check`.
 */

import typescript from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const ts = await createEngine(typescript);
const tsStrict = await createEngine(typescript, { api: 'strict' });

const tree = ts.parse('function bar(x: string) {}\n');
const queried = [...tree.$query().$descendants.ofType(ts.kinds.FunctionDeclaration)][0]!;
const built = ts.build.functionDeclaration({ name: 'bar', parameters: ts.build.formalParameters(), body: ts.build.statementBlock() });

export function identifierAccepted(): void {
	const callee = ts.build.identifier('Foo');
	const strictCallee = tsStrict.build.identifier('Foo');
	ts.build.callExpressionCall({ callee: callee, arguments: ts.build.arguments() });
	ts.build.newExpression({ callee: callee, arguments: ts.build.arguments() });
	tsStrict.build.callExpressionCall({ callee: strictCallee, arguments: tsStrict.build.arguments() });
	tsStrict.build.newExpression({ callee: strictCallee, arguments: tsStrict.build.arguments() });
}

export function queryResultRefused(): void {
	// @ts-expect-error a function declaration is not a call target
	ts.build.callExpressionCall({ callee: queried, arguments: ts.build.arguments() });
	// @ts-expect-error a function declaration is not a call target
	ts.build.newExpression({ callee: queried, arguments: ts.build.arguments() });
	// @ts-expect-error a function declaration is not a call target
	tsStrict.build.callExpressionCall({ callee: queried, arguments: tsStrict.build.arguments() });
	// @ts-expect-error a function declaration is not a call target
	tsStrict.build.newExpression({ callee: queried, arguments: tsStrict.build.arguments() });
}

export function builtDeclarationRefused(): void {
	// @ts-expect-error a function declaration is not a call target
	ts.build.callExpressionCall({ callee: built, arguments: ts.build.arguments() });
	// @ts-expect-error a function declaration is not a call target
	ts.build.newExpression({ callee: built, arguments: ts.build.arguments() });
	// @ts-expect-error a function declaration is not a call target
	tsStrict.build.callExpressionCall({ callee: built, arguments: tsStrict.build.arguments() });
	// @ts-expect-error a function declaration is not a call target
	tsStrict.build.newExpression({ callee: built, arguments: tsStrict.build.arguments() });
}

export function narrowedStatementRefused(): void {
	const statement = tree.statements()[0]!;
	if (!tsStrict.is.functionDeclaration(statement)) return;
	// @ts-expect-error a function declaration is not a call target
	tsStrict.build.callExpressionCall({ callee: statement, arguments: tsStrict.build.arguments() });
	// @ts-expect-error a function declaration is not a call target
	tsStrict.build.newExpression({ callee: statement, arguments: tsStrict.build.arguments() });
}
