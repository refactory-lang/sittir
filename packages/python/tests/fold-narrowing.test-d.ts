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

export function aConfigForARestParameterNamesOne(): void {
	const { typedParameter } = py.build;
	const { RestPattern, MapRestPattern, Underscore } = py.kinds;
	typedParameter({ name: { $type: RestPattern, pattern: 'args' }, type: 'int' });
	typedParameter({ name: { $type: MapRestPattern, pattern: 'kwargs' }, type: 'int' });
	typedParameter({ name: py.build.restPattern(py.build.identifier('_')), type: 'int' });
	typedParameter({ name: py.build.mapRestPattern(py.build.identifier('_')), type: 'int' });
	// @ts-expect-error a rest of _ names no parameter
	typedParameter({ name: { $type: RestPattern, pattern: '_' }, type: 'int' });
	// @ts-expect-error a rest of _ names no parameter
	typedParameter({ name: { $type: RestPattern, pattern: Underscore }, type: 'int' });
	// @ts-expect-error a mapping rest of _ names no parameter
	typedParameter({ name: { $type: MapRestPattern, pattern: '_' }, type: 'int' });
}

export function aConfigForATargetTupleHoldsTargets(): void {
	type Target = T.ForStatement.LooseConfig['target'];
	const { BareTuplePattern: $type, UnionPattern, RestPattern, Underscore } = py.kinds;
	const names: Target = { $type, elements: ['a', 'b'] };
	const rest: Target = { $type, elements: ['a', { $type: RestPattern, pattern: 'b' }] };
	// @ts-expect-error a union pattern is no target
	const union: Target = { $type, elements: ['a', { $type: UnionPattern, left: '1', right: '2' }] };
	// @ts-expect-error a rest of _ is a case pattern
	const wildcard: Target = { $type, elements: ['a', { $type: RestPattern, pattern: Underscore }] };
	void [names, rest, union, wildcard];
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

type HeldAs<Held, Kind extends { readonly $type: unknown }> = Extract<Held, { readonly $type: Kind['$type'] }>;

export function aSetterOnARestHeldAsAParameterKeepsWhatItIsGiven(
	built: HeldAs<ReturnType<T.TypedParameter.Bound['name']>, T.RestPattern>,
	parsed: HeldAs<ReturnType<T.TypedParameter.Parsed['name']>, T.RestPattern>,
	builtMap: HeldAs<ReturnType<T.TypedParameter.Bound['name']>, T.MapRestPattern>,
	parsedMap: HeldAs<ReturnType<T.TypedParameter.Parsed['name']>, T.MapRestPattern>
): void {
	const ir = py.build;
	const [name, type, wildcard] = [ir.identifier('b'), ir.identifier('int'), py.kinds.Underscore] as const;
	ir.typedParameter({ name: built.$with.pattern(name), type });
	ir.typedParameter({ name: parsed.$with.pattern(name), type });
	ir.typedParameter({ name: ir.restPattern('_').$with.pattern(name), type });
	ir.typedParameter({ name: built.$with.pattern(wildcard).$with.pattern(name), type });
	ir.typedParameter({ name: builtMap.$with.pattern(name), type });
	ir.typedParameter({ name: parsedMap.$with.pattern(name), type });
	ir.typedParameter({ name: ir.mapRestPattern('_').$with.pattern(name), type });
	// @ts-expect-error a built rest, set to _, names no parameter
	ir.typedParameter({ name: built.$with.pattern(wildcard), type });
	// @ts-expect-error a parsed rest, set to _, names no parameter
	ir.typedParameter({ name: parsed.$with.pattern(wildcard), type });
	// @ts-expect-error a rest of its own, set to _, names no parameter
	ir.typedParameter({ name: ir.restPattern('args').$with.pattern(wildcard), type });
	// @ts-expect-error a built mapping rest, set to _, names no parameter
	ir.typedParameter({ name: builtMap.$with.pattern(wildcard), type });
	// @ts-expect-error a parsed mapping rest, set to _, names no parameter
	ir.typedParameter({ name: parsedMap.$with.pattern(wildcard), type });
	const wide: T.RestPattern.Bound[] = [built, ir.restPattern('args').$with.pattern(name)];
	const wideMap: T.MapRestPattern.Bound = builtMap;
	void [wide, wideMap];
}

export function aSetterOnATupleKeepsTheItemsItIsGiven(
	built: HeldAs<ReturnType<T.CaseClause.Bound['pattern']>, T.BareTuplePattern>,
	parsed: HeldAs<ReturnType<T.CaseClause.Parsed['pattern']>, T.BareTuplePattern>,
	body: ReturnType<T.CaseClause.Bound['body']>
): void {
	const ir = py.build;
	const item = built.elements()[0]!;
	ir.caseClause({ pattern: built.$with.elements(item), body });
	ir.caseClause({ pattern: built.$with.elements(item, item), body });
	ir.caseClause({ pattern: built.$with.elements([item]), body });
	ir.caseClause({ pattern: parsed.$with.elements(item), body });
	ir.caseClause({ pattern: ir.bareTuplePattern(ir.listPattern()).$with.elements(item), body });
	// @ts-expect-error a built case tuple, set to plain patterns
	ir.caseClause({ pattern: built.$with.elements(ir.listPattern()), body });
	// @ts-expect-error a parsed case tuple, set to plain patterns
	ir.caseClause({ pattern: parsed.$with.elements([ir.listPattern()]), body });
	// @ts-expect-error a tuple holds an item
	built.$with.elements();
	const wide: T.BareTuplePattern.Bound[] = [built, built.$with.elements(item)];
	void wide;
}

export function aSetterOnALambdaKeepsItsOtherReads(): void {
	const ir = py.build;
	const [a, b] = [ir.identifier('a'), ir.identifier('b')] as const;
	const lambda = ir.lambdaExpression({ body: b });
	const set = lambda.$with.body(a);
	expectTrue<Equals<ReturnType<typeof set.body>, T.Identifier.Bound>>();
	const again = set.$with.body(b);
	expectTrue<Equals<ReturnType<typeof again.body>, T.Identifier.Bound>>();
	const [cleared, one, two, array] = [lambda.$with.parameters(), lambda.$with.parameters(a), lambda.$with.parameters(a, b), lambda.$with.parameters([a, b])];
	expectTrue<Equals<ReturnType<typeof cleared.body>, T.Identifier.Bound>>();
	expectTrue<Equals<ReturnType<typeof one.body>, T.Identifier.Bound>>();
	expectTrue<Equals<ReturnType<typeof two.body>, T.Identifier.Bound>>();
	expectTrue<Equals<ReturnType<typeof array.body>, T.Identifier.Bound>>();
	expectTrue<Equals<ReturnType<typeof array.parameters>, readonly [T.Identifier.Bound, T.Identifier.Bound]>>();
	const [optioned, optionedArray] = [lambda.$with.parameters({ delimiter: undefined }, a, b), lambda.$with.parameters({ delimiter: undefined }, [a, b])];
	expectTrue<Equals<ReturnType<typeof optioned.parameters>, readonly [T.Identifier.Bound, T.Identifier.Bound]>>();
	expectTrue<Equals<ReturnType<typeof optionedArray.parameters>, readonly [T.Identifier.Bound, T.Identifier.Bound]>>();
	expectTrue<Equals<ReturnType<typeof optioned.body>, T.Identifier.Bound>>();
	const positional = lambda.$with.parameters(a, py.kinds.PositionalSeparator);
	expectTrue<Equals<ReturnType<typeof positional.parameters>, readonly [T.Identifier.Bound, typeof py.kinds.PositionalSeparator]>>();
	const wide: T.LambdaExpression.Bound[] = [lambda, set, again, cleared, one, two, array];
	void wide;
}

export function aSetterGivenAWrapperReadsWhatItHolds(): void {
	const ir = py.build;
	const set = ir.lambdaExpression({ body: ir.identifier('b') }).$with.parameters(ir.lambdaParameters(ir.identifier('a')));
	const wide: T.LambdaExpression.Bound = set;
	expectTrue<Equals<ReturnType<typeof set.parameters>, ReturnType<T.LambdaExpression.Bound['parameters']>>>();
	expectTrue<Equals<ReturnType<typeof set.body>, T.Identifier.Bound>>();
	// @ts-expect-error a list of parameters is read, not the wrapper it was given
	set.parameters()?.$render();
	const listed = ir.lambdaExpression({ body: ir.identifier('b') }).$with.parameters(ir.parametersElements(ir.identifier('a'), ir.identifier('b')));
	expectTrue<Equals<ReturnType<typeof listed.body>, T.Identifier.Bound>>();
	expectTrue<Equals<ReturnType<typeof listed.parameters>, ReturnType<T.LambdaExpression.Bound['parameters']>>>();
	void wide;
}

export function theItemsATupleIsSetToAreNotWrittenTo(item: T.CasePattern.Bound): void {
	const ir = py.build;
	const tuple = ir.bareTuplePattern(ir.listPattern());
	// @ts-expect-error the list is the node's own
	tuple.$with.elements(item).elements().push(item);
	// @ts-expect-error the list is the node's own
	tuple.$with.elements([item]).elements().push(item);
}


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
