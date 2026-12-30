/**
 * A fold retains the input for placement checks. Its live reads follow
 * the kind even after an edit through another handle.
 *
 * Compile-time only: `pnpm --filter @sittir/python type-check`.
 */

import python from '../src/index.ts';
import { buildBareTuplePattern } from '../src/factories/raw.ts';
import type { TSKindId } from '../src/kinds.ts';
import type * as T from '../src/types.ts';
import { createEngine } from '@sittir/common';
import { Delimiter } from '@sittir/common/utils';
import type { NarrowingMember } from '@sittir/types';

type Given<N extends { readonly [NarrowingMember]: unknown }> = N[typeof NarrowingMember];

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

export function aConfigOfTheBuildersOwnKindKeepsItsInput(): void {
	const { build: ir, kinds } = py;
	const rest = ir.spreadPattern({ $type: kinds.SpreadPattern, pattern: 'a' });
	expectTrue<Equals<ReturnType<typeof rest.pattern>, ReturnType<T.SpreadPattern.Bound['pattern']>>>();
	expectTrue<Equals<ReturnType<Given<typeof rest>['pattern']>['$type'], typeof kinds.Identifier>>();
	const wide: T.SpreadPattern.Bound = rest;
	void wide;
}

export function aConfigOfAnotherKindKeepsItsInput(): void {
	const { build: ir, kinds } = py;
	const rest = ir.spreadPattern({ $type: kinds.Attribute, object: 'x', property: 'y' });
	expectTrue<Equals<ReturnType<typeof rest.pattern>, ReturnType<T.SpreadPattern.Bound['pattern']>>>();
	expectTrue<Equals<ReturnType<Given<typeof rest>['pattern']>['$type'], typeof kinds.Attribute>>();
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

export function aStrictBuilderKeepsItsInput(): void {
	const { build: ir, kinds } = pyStrict;
	const a = ir.identifier('a');
	const rest = ir.spreadPattern(a);
	expectTrue<Equals<ReturnType<typeof rest.pattern>, ReturnType<T.SpreadPattern.Bound['pattern']>>>();
	expectTrue<Equals<ReturnType<Given<typeof rest>['pattern']>['$type'], typeof kinds.Identifier>>();
	// @ts-expect-error the strict surface takes the value, not a config of its own kind
	ir.spreadPattern({ $type: kinds.SpreadPattern, pattern: a });
}

export function anInputWhoseNodesFitBuildsItsKind(
	rest: T.SpreadPattern.Loose,
	mapRest: T.MapSpreadPattern.Loose,
	items: readonly [string | T.Identifier.Bound, ...(T.ListPattern.Bound | T.CasePattern.Bound)[]]
): void {
	const built: [T.SpreadPattern.Bound, T.MapSpreadPattern.Bound, T.BareTuplePattern.Bound] = [
		py.build.spreadPattern(rest),
		py.build.mapSpreadPattern(mapRest),
		py.build.bareTuplePattern(...items)
	];
	void built;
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
	maybe: 'a' | undefined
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
	// @ts-expect-error an unchecked argument doesn't hide the tuple beside it
	const hidden: T.BareTuplePattern.Bound = ir.bareTuplePattern('a', unchecked, tuple);
	// @ts-expect-error a value typed any is refused in an argument list
	const alone: T.BareTuplePattern.Bound = ir.bareTuplePattern(unchecked);
	// @ts-expect-error a value typed any is refused in an argument list
	const beside: T.BareTuplePattern.Bound = ir.bareTuplePattern('a', unchecked);
	// @ts-expect-error a value typed any is refused in an argument list
	const listed: T.BareTuplePattern.Bound = ir.bareTuplePattern([unchecked]);
	void [first, last, config, absent, listedAbsent, gap, gapFirst, hidden, alone, beside, listed];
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

export function aValueTypedAnyIsRefusedInsideAConfigAndInAList(unchecked: any, more: any[]): void {
	const ir = py.build;
	const strict = pyStrict.build;
	const targets: T.ForInClause.LooseConfig['target'][] = [
		// @ts-expect-error a value typed any is refused in an argument list
		ir.bareTuplePattern('a', unchecked),
		// @ts-expect-error a value typed any is refused in an argument list
		ir.bareTuplePattern(unchecked, 'a'),
		// @ts-expect-error a value typed any is refused in an argument list
		ir.bareTuplePattern('a', ...more),
		// @ts-expect-error a value typed any is refused in an argument list
		ir.bareTuplePattern(['a', unchecked]),
		strict.bareTuplePattern(unchecked)
	];
	// @ts-expect-error a value typed any is refused inside a config
	ir.spreadPattern({ pattern: unchecked });
	ir.spreadPattern(unchecked);
	// @ts-expect-error a builder whose whole argument is typed any returns any, which is refused inside a config
	ir.typedParameter({ name: ir.spreadPattern(unchecked), type: 'int' });
	strict.typedParameter({ name: strict.spreadPattern(unchecked), type: strict.identifier('int') });
	strict.caseListPattern(strict.spreadPattern(unchecked));
	void targets;
}
