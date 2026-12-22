/**
 * Type-level pins for a fold's builders in each input shape: each returns the
 * exact type of its input, and a position takes it only when the input fits
 * the grammar kind that position holds.
 *
 * Compile-time only: `pnpm --filter @sittir/python type-check`.
 */

import python from '../src/index.ts';
import { buildBareTuplePattern } from '../src/factories/raw.ts';
import type * as T from '../src/types.ts';
import { createEngine } from '@sittir/common';

const py = await createEngine(python);

export function aWildcardRestIsACasePatternNotAParameter(): void {
	// @ts-expect-error a rest of _ names no parameter
	py.build.typedParameter({ name: py.build.spreadPattern('_'), type: py.build.identifier('int') });
	py.build.typedParameter({ name: py.build.spreadPattern('args'), type: py.build.identifier('int') });
	py.build.typedParameter({ name: py.build.spreadPattern({ pattern: 'args' }), type: py.build.identifier('int') });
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

export function aTupleGivenAfterOptionsComesBackAsItIs(): void {
	const old = py.build.bareTuplePattern(py.build.identifier('a'), py.build.identifier('b'));
	const same: typeof old = py.build.bareTuplePattern({ delimiter: undefined }, old);
	void same;
	// @ts-expect-error its first element is an identifier, not the tuple it was given
	const child: typeof old = py.build.bareTuplePattern({ delimiter: undefined }, old).elements()[0]!;
	void child;
}

export function aStrictlyBuiltTuplesElementsAreNotWrittenTo(name: T.Identifier.Bound): void {
	// @ts-expect-error the list is the node's own
	buildBareTuplePattern(name).elements().push(name);
}

type Equals<A, B> = (<X>() => X extends A ? 1 : 2) extends <X>() => X extends B ? 1 : 2 ? true : false;
function expectTrue<_T extends true>(): void {}

export function aTupleBuiltFromOneArrayReadsAsItsItemsGivenApart(): void {
	const a = py.build.identifier('a');
	const b = py.build.identifier('b');
	const apart = py.build.bareTuplePattern(a, b).elements();
	expectTrue<Equals<ReturnType<ReturnType<typeof py.build.bareTuplePattern<[typeof a, typeof b]>>['elements']>, typeof apart>>();
	const array = py.build.bareTuplePattern([a, b]).elements();
	expectTrue<Equals<typeof array, typeof apart>>();
	const optioned = py.build.bareTuplePattern({ delimiter: undefined }, [a, b]).elements();
	expectTrue<Equals<typeof optioned, typeof apart>>();
}
