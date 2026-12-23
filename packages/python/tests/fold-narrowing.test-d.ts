/**
 * Type-level pins for a fold's builders in each input shape: each returns the
 * exact type of its input, and a position takes it only when the input fits
 * the grammar kind that position holds.
 *
 * Compile-time only: `pnpm --filter @sittir/python type-check`.
 */

import python from '../src/index.ts';
import { buildBareTuplePattern } from '../src/factories/raw.ts';
import type { TSKindId } from '../src/kinds.ts';
import type * as T from '../src/types.ts';
import type { FoldFacts } from '../src/types-internal.ts';
import type { FoldBuilt } from '@sittir/types';
import { createEngine } from '@sittir/common';
import { Delimiter } from '@sittir/common/utils';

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

export function aConfigForARestParameterNamesOne(): void {
	const { typedParameter } = py.build;
	const { SpreadPattern, MapSpreadPattern, Underscore } = py.kinds;
	typedParameter({ name: { $type: SpreadPattern, pattern: 'args' }, type: 'int' });
	typedParameter({ name: { $type: MapSpreadPattern, pattern: 'kwargs' }, type: 'int' });
	typedParameter({ name: py.build.spreadPattern(py.build.identifier('_')), type: 'int' });
	typedParameter({ name: py.build.mapSpreadPattern(py.build.identifier('_')), type: 'int' });
	// @ts-expect-error a rest of _ names no parameter
	typedParameter({ name: { $type: SpreadPattern, pattern: '_' }, type: 'int' });
	// @ts-expect-error a rest of _ names no parameter
	typedParameter({ name: { $type: SpreadPattern, pattern: Underscore }, type: 'int' });
	typedParameter({ name: { $type: MapSpreadPattern, pattern: '_' }, type: 'int' });
}

export function aConfigForATargetTupleHoldsTargets(): void {
	type Target = T.ForStatement.LooseConfig['target'];
	const { BareTuplePattern: $type, UnionPattern, SpreadPattern, Underscore } = py.kinds;
	const names: Target = { $type, elements: ['a', 'b'] };
	const rest: Target = { $type, elements: ['a', { $type: SpreadPattern, pattern: 'b' }] };
	// @ts-expect-error a union pattern is no target
	const union: Target = { $type, elements: ['a', { $type: UnionPattern, patterns: ['1', '2'] }] };
	// @ts-expect-error a rest of _ is a case pattern
	const wildcard: Target = { $type, elements: ['a', { $type: SpreadPattern, pattern: Underscore }] };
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
	built: HeldAs<ReturnType<T.TypedParameter.Bound['name']>, T.SpreadPattern>,
	parsed: HeldAs<ReturnType<T.TypedParameter.Parsed['name']>, T.SpreadPattern>,
	builtMap: HeldAs<ReturnType<T.TypedParameter.Bound['name']>, T.MapSpreadPattern>,
	parsedMap: HeldAs<ReturnType<T.TypedParameter.Parsed['name']>, T.MapSpreadPattern>
): void {
	const ir = py.build;
	const [name, type, wildcard] = [ir.identifier('b'), ir.identifier('int'), py.kinds.Underscore] as const;
	ir.typedParameter({ name: built.$with.pattern(name), type });
	ir.typedParameter({ name: parsed.$with.pattern(name), type });
	ir.typedParameter({ name: ir.spreadPattern('_').$with.pattern(name), type });
	ir.typedParameter({ name: built.$with.pattern(wildcard).$with.pattern(name), type });
	ir.typedParameter({ name: builtMap.$with.pattern(name), type });
	ir.typedParameter({ name: parsedMap.$with.pattern(name), type });
	ir.typedParameter({ name: ir.mapSpreadPattern('_').$with.pattern(name), type });
	// @ts-expect-error a built rest, set to _, names no parameter
	ir.typedParameter({ name: built.$with.pattern(wildcard), type });
	// @ts-expect-error a parsed rest, set to _, names no parameter
	ir.typedParameter({ name: parsed.$with.pattern(wildcard), type });
	// @ts-expect-error a rest of its own, set to _, names no parameter
	ir.typedParameter({ name: ir.spreadPattern('args').$with.pattern(wildcard), type });
	// @ts-expect-error a built mapping rest, set to _, names no parameter
	ir.typedParameter({ name: builtMap.$with.pattern(wildcard), type });
	// @ts-expect-error a parsed mapping rest, set to _, names no parameter
	ir.typedParameter({ name: parsedMap.$with.pattern(wildcard), type });
	const wide: T.SpreadPattern.Bound[] = [built, ir.spreadPattern('args').$with.pattern(name)];
	const wideMap: T.MapSpreadPattern.Bound = builtMap;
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

const pyStrict = await createEngine(python, { api: 'strict' });

export function aConfigOfTheBuildersOwnKindReadsAsTheNodeItBuilds(): void {
	const { build: ir, kinds } = py;
	const rest = ir.spreadPattern({ $type: kinds.SpreadPattern, pattern: 'a' });
	expectTrue<Equals<ReturnType<typeof rest.pattern>, T.Identifier.Bound>>();
	const lambda = ir.lambdaExpression({ $type: kinds.LambdaExpression, parameters: ['a'], body: kinds.None });
	expectTrue<Equals<ReturnType<typeof lambda.parameters>, readonly [T.Identifier.Bound]>>();
	expectTrue<Equals<ReturnType<typeof lambda.body>, typeof kinds.None>>();
	const wide: [T.SpreadPattern.Bound, T.LambdaExpression.Bound] = [rest, lambda];
	void wide;
}

export function aConfigTwoDeepReadsAsTheNodesItBuilds(): void {
	const { build: ir, kinds } = py;
	const { LambdaExpression: $type } = kinds;
	const outer = ir.lambdaExpression({ body: { $type, body: { $type, parameters: ['a'], body: 5 } } });
	const inner = outer.body().body();
	expectTrue<Equals<ReturnType<typeof inner.parameters>, readonly [T.Identifier.Bound]>>();
	expectTrue<Equals<ReturnType<typeof inner.body>, T.IntegerDecimalPlain.Bound>>();
	const wide: T.LambdaExpression.Bound = outer;
	void wide;
}

export function aConfigOfAnotherKindReadsAsThatKind(): void {
	const { build: ir, kinds } = py;
	const rest = ir.spreadPattern({ $type: kinds.Attribute, object: 'x', property: 'y' });
	expectTrue<Equals<ReturnType<typeof rest.pattern>, T.Attribute.Bound>>();
	const lambda = ir.lambdaExpression({ body: { $type: kinds.Attribute, object: 'x', property: 'y' } });
	expectTrue<Equals<ReturnType<typeof lambda.body>, T.Attribute.Bound>>();
}

export function aScalarReadsAsTheKindItBuilds(some: number): void {
	const { build: ir, kinds } = py;
	const [five, big, yes, no] = [ir.lambdaExpression({ body: 5 }), ir.lambdaExpression({ body: 5n }), ir.lambdaExpression({ body: true }), ir.lambdaExpression({ body: false })];
	expectTrue<Equals<ReturnType<typeof five.body>, T.IntegerDecimalPlain.Bound>>();
	expectTrue<Equals<ReturnType<typeof big.body>, T.IntegerDecimalPlain.Bound>>();
	expectTrue<Equals<ReturnType<typeof yes.body>, typeof kinds.True>>();
	expectTrue<Equals<ReturnType<typeof no.body>, typeof kinds.False>>();
	const half = ir.lambdaExpression({ body: 1.5 });
	expectTrue<Equals<T.FloatPoint.Bound extends ReturnType<typeof half.body> ? true : false, true>>();
	const unknown = ir.lambdaExpression({ body: some });
	expectTrue<Equals<T.IntegerDecimalPlain.Bound | T.FloatPoint.Bound extends ReturnType<typeof unknown.body> ? true : false, true>>();
	const wide: T.LambdaExpression.Bound[] = [five, big, yes, no, half, unknown];
	void wide;
}

export function aKeywordsTextReadsAsItsKindId(): void {
	const { build: ir, kinds } = py;
	const [yes, dots] = [ir.lambdaExpression({ body: 'True' }), ir.lambdaExpression({ body: '...' })];
	expectTrue<Equals<ReturnType<typeof yes.body>, typeof kinds.True>>();
	expectTrue<Equals<ReturnType<typeof dots.body>, typeof kinds.Ellipsis>>();
	const float = ir.lambdaExpression({ body: '1.5' });
	expectTrue<Equals<T.FloatPoint.Bound extends ReturnType<typeof float.body> ? true : false, true>>();
}

export function parametersGivenAsTextReadAsWhatTheyBuild(ids: readonly T.Identifier.Bound[]): void {
	const { build: ir, kinds } = py;
	const [two, one, separated, none, empty] = [
		ir.lambdaExpression({ parameters: ['a', 'b'], body: 'x' }),
		ir.lambdaExpression({ parameters: 'a', body: 'x' }),
		ir.lambdaExpression({ parameters: ['a', '/'], body: 'x' }),
		ir.lambdaExpression({ body: 'x' }),
		ir.lambdaExpression({ parameters: [], body: 'x' })
	];
	expectTrue<Equals<ReturnType<typeof two.parameters>, readonly [T.Identifier.Bound, T.Identifier.Bound]>>();
	expectTrue<Equals<ReturnType<typeof one.parameters>, readonly [T.Identifier.Bound]>>();
	expectTrue<Equals<ReturnType<typeof separated.parameters>, readonly [T.Identifier.Bound, typeof kinds.PositionalSeparator]>>();
	expectTrue<Equals<ReturnType<typeof none.parameters>, undefined>>();
	expectTrue<Equals<ReturnType<typeof empty.parameters>, undefined>>();
	const any = ir.lambdaExpression({ parameters: ids, body: 'x' });
	expectTrue<Equals<ReturnType<typeof any.parameters>, readonly [T.Identifier.Bound, ...T.Identifier.Bound[]] | undefined>>();
	const wide: T.LambdaExpression.Bound[] = [two, one, separated, none, empty, any];
	void wide;
}

export function anItemGivenAsAConfigFitsWhereItsNodeDoes(): void {
	const { build: ir, kinds } = py;
	type Target = T.ForStatement.LooseConfig['target'];
	const names: Target = ir.bareTuplePattern('a', { $type: kinds.SpreadPattern, pattern: 'b' });
	// @ts-expect-error a rest of _ is a case pattern
	const wildcard: Target = ir.bareTuplePattern('a', { $type: kinds.SpreadPattern, pattern: '_' });
	void [names, wildcard];
}

export function aNameKnownOnlyAtRunTimeFitsWhereANameDoes(name: string): void {
	const { build: ir, kinds } = py;
	type Target = T.ForStatement.LooseConfig['target'];
	const given: Target = ir.bareTuplePattern('a', ir.spreadPattern(name));
	const nested: Target = ir.bareTuplePattern('a', { $type: kinds.SpreadPattern, pattern: name });
	void [given, nested];
}

export function aStrictBuilderReadsTheNodesItIsGiven(): void {
	const { build: ir, kinds } = pyStrict;
	const [a, b] = [ir.identifier('a'), ir.identifier('b')];
	const inner = ir.lambdaExpression({ parameters: [a, b] as const, body: kinds.True });
	const outer = ir.lambdaExpression({ body: ir.lambdaExpression({ body: inner }) });
	const read = outer.body().body();
	expectTrue<Equals<ReturnType<typeof read.parameters>, readonly [T.Identifier.Bound, T.Identifier.Bound]>>();
	expectTrue<Equals<ReturnType<typeof read.body>, typeof kinds.True>>();
	expectTrue<Equals<ReturnType<typeof outer.parameters>, undefined>>();
	const rest = ir.spreadPattern(a);
	expectTrue<Equals<ReturnType<typeof rest.pattern>, T.Identifier.Bound>>();
	// @ts-expect-error the strict surface takes a node, not a number
	ir.lambdaExpression({ body: 5 });
	// @ts-expect-error the strict surface takes a kind id, not a boolean
	ir.lambdaExpression({ body: true });
	// @ts-expect-error the strict surface takes nodes, not text
	ir.lambdaExpression({ parameters: ['a', 'b'], body: a });
	// @ts-expect-error the strict surface takes a node, not a config
	ir.lambdaExpression({ body: { $type: kinds.LambdaExpression, body: a } });
	// @ts-expect-error the strict surface takes the value, not a config of its own kind
	ir.spreadPattern({ $type: kinds.SpreadPattern, pattern: a });
}

export function anInputWhoseNodesFitBuildsItsKind(
	lambda: { readonly parameters?: readonly (string | T.Identifier.Bound | T.TypedParameter.Bound)[]; readonly body: string | number | T.List.Bound | T.LambdaExpression.Bound },
	rest: T.SpreadPattern.Loose,
	mapRest: T.MapSpreadPattern.Loose,
	items: readonly [string | T.Identifier.Bound, ...(T.ListPattern.Bound | T.CasePattern.Bound)[]],
	strictLambda: T.LambdaExpression.Config
): void {
	const built: [T.LambdaExpression.Bound, T.SpreadPattern.Bound, T.MapSpreadPattern.Bound, T.BareTuplePattern.Bound] = [
		py.build.lambdaExpression(lambda),
		py.build.spreadPattern(rest),
		py.build.mapSpreadPattern(mapRest),
		py.build.bareTuplePattern(...items)
	];
	const fromStrict: T.LambdaExpression.Bound = pyStrict.build.lambdaExpression(strictLambda);
	void [built, fromStrict];
}

export function aTupleThatMayHoldNoItemIsNotSaidToBuildItsKind(
	ids: T.Identifier.Bound[],
	words: string[],
	wide: T.BareTuplePattern.LooseArgs,
	attribute: T.Attribute.LooseConfig & { readonly $type: TSKindId.Attribute }
): void {
	const ir = py.build;
	const target = (value: T.ForInClause.LooseConfig['target']): void => void value;
	// @ts-expect-error a tuple holds an item
	target(ir.bareTuplePattern([]));
	// @ts-expect-error the array may be empty
	target(ir.bareTuplePattern(ids));
	// @ts-expect-error the array may be empty
	target(ir.bareTuplePattern(words));
	// @ts-expect-error a tuple holds an item
	const none: T.BareTuplePattern.Bound = ir.bareTuplePattern([]);
	// @ts-expect-error an array given alone is the items, and may be empty
	const unknown: T.BareTuplePattern.Bound = ir.bareTuplePattern(...wide);
	target(ir.bareTuplePattern(['a']));
	target(ir.bareTuplePattern('a', ...ids));
	target(ir.bareTuplePattern(...ids, 'a'));
	target(ir.bareTuplePattern(...ids, ir.listPattern('a')));
	target(ir.bareTuplePattern([...ids, 'a']));
	target(ir.bareTuplePattern({ delimiter: Delimiter.None }, ...ids, 'a'));
	// @ts-expect-error with no names the empty array is the only argument, and so the items
	target(ir.bareTuplePattern(...ids, []));
	// @ts-expect-error the same, given first
	target(ir.bareTuplePattern([], ...ids));
	// @ts-expect-error the same, after the options
	target(ir.bareTuplePattern({ delimiter: Delimiter.None }, ...ids, []));
	// @ts-expect-error with no names the object is the only argument, and so the options
	target(ir.bareTuplePattern(...ids, {}));
	// @ts-expect-error the tuple needs an item
	const empty = ir.bareTuplePattern([]);
	// @ts-expect-error with no names the tuple is the only argument, and comes back as it is
	target(ir.bareTuplePattern(...ids, empty));
	// @ts-expect-error the same, given first
	target(ir.bareTuplePattern(empty, ...ids));
	const surrounded: T.BareTuplePattern.Bound = ir.bareTuplePattern('a', ...ids, attribute);
	void [none, unknown, surrounded];
}

export function aListGivenWhatIsNoItemIsNotSaidToBuildItsKind(
	unchecked: any,
	maybe: 'a' | undefined,
	wideLambda: T.LambdaExpression.LooseConfig,
	noParameters: readonly undefined[] & { readonly length: 0 }
): void {
	const ir = py.build;
	const tuple = ir.bareTuplePattern('a');
	// @ts-expect-error a tuple doesn't hold a tuple
	const first: T.BareTuplePattern.Bound = ir.bareTuplePattern(tuple, 'a');
	// @ts-expect-error the same, after an item
	const last: T.BareTuplePattern.Bound = ir.bareTuplePattern('a', tuple);
	// @ts-expect-error nor a config of one
	const config: T.BareTuplePattern.Bound = ir.bareTuplePattern('a', { $type: kinds.BareTuplePattern, elements: ['b'] });
	// @ts-expect-error undefined is not an item
	const absent: T.BareTuplePattern.Bound = ir.bareTuplePattern('a', undefined);
	// @ts-expect-error nor in an array
	const listedAbsent: T.BareTuplePattern.Bound = ir.bareTuplePattern([undefined, 'a']);
	// @ts-expect-error an item that may be undefined may leave a gap
	const gap: T.BareTuplePattern.Bound = ir.bareTuplePattern(['b', maybe]);
	// @ts-expect-error the same, as an argument
	const gapFirst: T.BareTuplePattern.Bound = ir.bareTuplePattern(maybe, 'b');
	// @ts-expect-error the same, in a slot given as a list
	const lambda: T.LambdaExpression.Bound = ir.lambdaExpression({ parameters: ['b', maybe], body: 'x' });
	const wide: T.LambdaExpression.Bound = ir.lambdaExpression(wideLambda);
	// @ts-expect-error an unchecked argument doesn't hide the tuple beside it
	const hidden: T.BareTuplePattern.Bound = ir.bareTuplePattern('a', unchecked, tuple);
	// @ts-expect-error an array of undefined holds no parameters, however long it is
	const without: T.LambdaExpression.Bound = ir.lambdaExpression({ parameters: noParameters, body: 'x' });
	const noneGiven: T.LambdaExpression.Bound = ir.lambdaExpression({ parameters: [], body: 'x' });
	const alone: T.BareTuplePattern.Bound = ir.bareTuplePattern(unchecked);
	const beside: T.BareTuplePattern.Bound = ir.bareTuplePattern('a', unchecked);
	const listed: T.BareTuplePattern.Bound = ir.bareTuplePattern([unchecked]);
	void [first, last, config, absent, listedAbsent, gap, gapFirst, lambda, wide, hidden, without, noneGiven, alone, beside, listed];
}

export function anIdentifierNamedUnderscoreNamesARestParameter(param: HeldAs<ReturnType<T.TypedParameter.Bound['name']>, T.SpreadPattern>): void {
	const { build: ir, kinds } = py;
	const { SpreadPattern, MapSpreadPattern } = kinds;
	const pattern = ir.identifier('_');
	ir.spreadPattern(pattern);
	ir.spreadPattern({ pattern });
	ir.mapSpreadPattern({ $type: MapSpreadPattern, pattern });
	ir.typedParameter({ name: { $type: SpreadPattern, pattern }, type: 'int' });
	ir.typedParameter({ name: { $type: MapSpreadPattern, pattern }, type: 'int' });
	ir.typedParameter({ name: ir.spreadPattern({ pattern }), type: 'int' });
	ir.typedParameter({ name: param.$with.pattern(pattern), type: ir.identifier('int') });
	ir.typedParameter({ name: ir.spreadPattern('_').$with.pattern(pattern), type: 'int' });
	const strict = pyStrict.build;
	strict.typedParameter({ name: strict.spreadPattern(strict.identifier('_')), type: strict.identifier('int') });
	strict.typedParameter({ name: strict.mapSpreadPattern(strict.identifier('_')), type: strict.identifier('int') });
}

export function aCasePatternStillRefusesItsWildcardAsAName(
	rest: HeldAs<T.SplatPattern.Bound, T.SpreadPattern>,
	body: ReturnType<T.CaseClause.Bound['body']>
): void {
	const { build: ir, kinds } = py;
	const { SpreadPattern: $type, BareTuplePattern } = kinds;
	const pattern = ir.identifier('_');
	// @ts-expect-error a case pattern reads _ as the wildcard
	ir.caseClause({ pattern: { $type, pattern }, body });
	// @ts-expect-error a case pattern reads _ as the wildcard
	ir.caseClause({ pattern: { $type: BareTuplePattern, elements: ['a', { $type, pattern }] }, body });
	// @ts-expect-error a case pattern reads _ as the wildcard
	ir.casePattern({ $type, pattern });
	// @ts-expect-error a case pattern reads _ as the wildcard
	rest.$with.pattern(pattern);
	rest.$with.pattern(ir.identifier('a'));
}

export function aValueTypedAnyPassesInAnyPlace(unchecked: any, more: any[]): void {
	const ir = py.build;
	const strict = pyStrict.build;
	const targets: T.ForInClause.LooseConfig['target'][] = [
		ir.bareTuplePattern('a', unchecked),
		ir.bareTuplePattern(unchecked, 'a'),
		ir.bareTuplePattern('a', ...more),
		ir.bareTuplePattern(['a', unchecked]),
		strict.bareTuplePattern(unchecked)
	];
	const [parameter, caseItem] = [ir.spreadPattern({ pattern: unchecked }), ir.spreadPattern({ pattern: unchecked })];
	ir.typedParameter({ name: parameter, type: 'int' });
	ir.typedParameter({ name: ir.spreadPattern(unchecked), type: 'int' });
	ir.caseListPattern(caseItem);
	strict.typedParameter({ name: strict.spreadPattern(unchecked), type: strict.identifier('int') });
	strict.caseListPattern(strict.spreadPattern(unchecked));
	void targets;
}

type Same<A, B> = (<X>() => X extends A ? 1 : 2) extends <X>() => X extends B ? 1 : 2 ? true : false;
type OpenLambda = FoldBuilt<{ readonly parameters: {} | undefined; readonly body: T.Identifier.Bound }, TSKindId.LambdaExpression, FoldFacts>;

export function aSlotStatedAsOpenReadsAsTheKindReadsIt(): void {
	const parameters: Same<ReturnType<OpenLambda['parameters']>, ReturnType<T.LambdaExpression.Bound['parameters']>> = true;
	const body: Same<ReturnType<OpenLambda['body']>, ReturnType<T.LambdaExpression.Bound['body']>> = false;
	void [parameters, body];
}
