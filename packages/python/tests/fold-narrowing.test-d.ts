/**
 * Type-level pins for a fold's builders in each input shape: each returns the
 * exact type of its input, and a position takes it only when the input fits
 * the grammar kind that position holds.
 *
 * Compile-time only: `pnpm --filter @sittir/python type-check`.
 */

import python from '../src/index.ts';
import { createEngine } from '@sittir/common';

const py = await createEngine(python);

export function aWildcardRestIsACasePatternNotAParameter(): void {
	// @ts-expect-error a rest of _ names no parameter
	py.build.typedParameter({ name: py.build.restPattern('_'), type: py.build.identifier('int') });
	py.build.typedParameter({ name: py.build.restPattern('args'), type: py.build.identifier('int') });
	py.build.typedParameter({ name: py.build.restPattern({ pattern: 'args' }), type: py.build.identifier('int') });
}

export function aCaseTupleTakesTheCasePatternsItIsGiven(): void {
	const clause = py.parse('match x:\n    case a, b:\n        pass\n').statements()[0]!;
	if (!py.is.matchStatement(clause)) return;
	const pattern = clause.body()[0]!.pattern();
	if (!py.is.bareTuplePattern(pattern)) return;
	py.build.caseClause({ pattern: py.build.bareTuplePattern(pattern.elements()[0]!), body: clause.body()[0]!.body() });
	py.build.caseClause({ pattern: py.build.bareTuplePattern({ delimiter: undefined }, pattern.elements()[0]!), body: clause.body()[0]!.body() });
	// @ts-expect-error a tuple of plain patterns is no case pattern
	py.build.caseClause({ pattern: py.build.bareTuplePattern(py.build.listPattern()), body: clause.body()[0]!.body() });
}
