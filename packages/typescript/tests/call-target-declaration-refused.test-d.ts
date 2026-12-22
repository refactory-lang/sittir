/**
 * Type-level pins: a declaration is refused where a call or `new` target is expected, whether it is
 * a query result, a statement narrowed by its kind, or a built node.
 *
 * Compile-time only: `pnpm --filter @sittir/typescript type-check`.
 */

import typescript from '../src/index.ts';
import { createEngine } from '@sittir/common';

const ts = await createEngine(typescript);
const tsStrict = await createEngine(typescript, { api: 'strict' });

const tree = ts.parse('function bar(x: string) {}\n');
const queried = [...tree.$query().$descendants.ofType(ts.kinds.FunctionDeclaration)][0]!;
const built = ts.build.functionDeclaration({ name: 'bar', parameters: ts.build.formalParameters(), body: ts.build.statementBlock() });

export function queryResultRefused(): void {
	// @ts-expect-error a function declaration is not a call target
	ts.build.callExpressionCall({ function: queried, arguments: ts.build.arguments() });
	// @ts-expect-error a function declaration is not a call target
	ts.build.newExpression({ constructor: queried, arguments: ts.build.arguments() });
	// @ts-expect-error a function declaration is not a call target
	tsStrict.build.callExpressionCall({ function: queried, arguments: tsStrict.build.arguments() });
	// @ts-expect-error a function declaration is not a call target
	tsStrict.build.newExpression({ constructor: queried, arguments: tsStrict.build.arguments() });
}

export function builtDeclarationRefused(): void {
	// @ts-expect-error a function declaration is not a call target
	ts.build.callExpressionCall({ function: built, arguments: ts.build.arguments() });
	// @ts-expect-error a function declaration is not a call target
	ts.build.newExpression({ constructor: built, arguments: ts.build.arguments() });
	// @ts-expect-error a function declaration is not a call target
	tsStrict.build.callExpressionCall({ function: built, arguments: tsStrict.build.arguments() });
	// @ts-expect-error a function declaration is not a call target
	tsStrict.build.newExpression({ constructor: built, arguments: tsStrict.build.arguments() });
}

export function narrowedStatementRefused(): void {
	const statement = tree.statements()[0]!;
	if (!tsStrict.is.functionDeclaration(statement)) return;
	// @ts-expect-error a function declaration is not a call target
	tsStrict.build.callExpressionCall({ function: statement, arguments: tsStrict.build.arguments() });
	// @ts-expect-error a function declaration is not a call target
	tsStrict.build.newExpression({ constructor: statement, arguments: tsStrict.build.arguments() });
}
