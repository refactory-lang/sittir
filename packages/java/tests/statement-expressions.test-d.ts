/**
 * Type-level pins: a call, an object creation, an assignment and a `++` or `--` stand as a statement of their own.
 * Any other expression does not, neither in an expression statement nor where a statement is taken, such as in a block,
 * in the arm of a switch that runs statements, or in the first and last part of a `for`. The arm of a switch that gives
 * a value takes every expression.
 *
 * Compile-time only: `pnpm --filter @semmetree/java type-check`.
 */

import { createEngine } from '@semmetree/common';
import java from '../src/index.ts';

const { build } = await createEngine(java);
const strict = (await createEngine(java, { api: 'strict' })).build;

const call = build.methodInvocation({ callee: 'f', arguments: [] });
const creation = build.unqualifiedObjectCreationExpression({ callee: 'T', arguments: [] });
const assignment = build.assignmentExpression({ left: 'x', operator: '=', right: 1 });
const update = build.updateExpression.postfix({ argument: 'x', operator: '++' });
const name = build.identifier('x');
const sum = build.binaryExpression({ left: 'x', operator: '+', right: 1 });
const switchLabel = build.caseLabel({ labels: 1 });

export const statements = [
	build.expressionStatement(call),
	build.expressionStatement(creation),
	build.expressionStatement(assignment),
	build.expressionStatement(update),
	build.block(call, creation, assignment, update),
	build.switchStatementRule({ switchLabel, body: call }),
	build.switchExpressionRule({ switchLabel, body: 'x' }),
	build.switchExpressionRule({ switchLabel, body: sum })
];

export function otherExpressionsRefused(): void {
	// @ts-expect-error a name is no statement
	build.expressionStatement('x');
	// @ts-expect-error a number is no statement
	build.expressionStatement(5);
	// @ts-expect-error a sum is no statement
	build.expressionStatement(sum);
	// @ts-expect-error a name is no statement in the strict API either
	strict.expressionStatement(name);
	// @ts-expect-error a block takes no sum
	build.block(sum);
	// @ts-expect-error a block takes no name
	build.block(name);
	// @ts-expect-error the arm of a switch that runs statements takes no sum, and makes no throw of it
	build.switchStatementRule({ switchLabel, body: sum });
	// @ts-expect-error the arm of a switch that runs statements takes no name
	build.switchStatementRule({ switchLabel, body: name });
	// @ts-expect-error the first part of a for takes no name
	build.forStatement.expressions({ initializers: [name], increments: [], body: build.block() });
	// @ts-expect-error the last part of a for takes no name
	build.forStatement.expressions({ initializers: [call], increments: [name], body: build.block() });
}
