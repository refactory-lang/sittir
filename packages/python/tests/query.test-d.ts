/**
 * Type-level pins for the query facet: the recorder of a narrowed view has
 * exactly the kind's slots, a union's recorder only the slots every member
 * has, a condition is neither callable nor a predicate, `where` keeps the
 * narrowed type, slot views carry the accessor's item type, a built node and a
 * copy from `$with` are searched like a parsed one, and a draft has no `$query`.
 *
 * Compile-time only: `pnpm --filter @semmetree/python type-check`.
 */

import type * as T from '../src/types.ts';
import python from '../src/index.ts';
import { createEngine } from '@semmetree/common';
import type { View } from '@semmetree/types';

type Equals<A, B> = (<X>() => X extends A ? 1 : 2) extends <X>() => X extends B ? 1 : 2 ? true : false;
function expectTrue<_T extends true>(): void {}
type ItemOf<I> = I extends Iterable<infer E> ? E : never;

const engine = await createEngine(python);
const root = engine.parse('def f():\n    pass\n');
const descendants = root.$query().$descendants;
const defs = descendants.ofType(engine.kinds.FunctionDefinition);
declare const either: View<T.FunctionDefinition.Parsed | T.ClassDefinition.Parsed>;

export function recorder(): unknown[] {
	return [
		[...defs.where((c) => c.name.eq('main'))],
		[...defs.where((c) => c.returnType.match(/^int$/).and(c.name.eq('f').not()).or(c.parameters.match(/self/)))],
		[...defs.where((c) => c.async.eq(true).and(c.name.eq('f')))],
		[...defs.where((c) => c.async.eq(false))],
		[...defs.where((c) => c.parameters.at(0).eq('self').and(c.parameters.at(-1).match(/=/)))],
		[...defs.where((c) => c.parameters.count().gt(3).or(c.parameters.count().eq(0)))],
		[...defs.where((c) => c.async.count().lte(0))],
		[...defs.where((c) => c.parameters.some())],
		[...defs.where((c) => c.parameters.some((p) => p.name.eq('x').and(p.type.match(/int/)).or(p.pattern.eq('x'))))],
		// @ts-expect-error a slot no kind of parameter has
		defs.where((c) => c.parameters.some((p) => p.callee.eq('x'))),
		// @ts-expect-error a condition on an item is recorded, not a plain value
		defs.where((c) => c.parameters.some(() => true)),
		// @ts-expect-error a keyword has no items to test
		defs.where((c) => c.async.some()),
		// @ts-expect-error a count compares numbers
		defs.where((c) => c.parameters.count().eq('2')),
		// @ts-expect-error a count is compared, not returned
		defs.where((c) => c.parameters.count()),
		// @ts-expect-error a place is a number
		defs.where((c) => c.parameters.at('0').eq('self')),
		// @ts-expect-error the item at a place compares its text alone
		defs.where((c) => c.parameters.at(0).count().eq(1)),
		// @ts-expect-error a keyword has no places
		defs.where((c) => c.async.at(0)),
		// @ts-expect-error a boolean slot compares its value, not its text
		defs.where((c) => c.async.eq('async')),
		// @ts-expect-error a boolean slot has no match
		defs.where((c) => c.async.match(/async/)),
		// @ts-expect-error a slot the kind does not have
		defs.where((c) => c.callee.eq('print')),
		// @ts-expect-error over every kind, `name` is not a slot they all share
		descendants.where((c) => c.name.eq('main')),
		[...either.where((c) => c.name.eq('main').and(c.body.some()))],
		// @ts-expect-error `where` over two kinds takes only the slots they share, where `some` takes any
		either.where((c) => c.parameters.eq('x')),
		// @ts-expect-error a slot is not callable on the recorder
		defs.where((c) => c.name() === 'main'),
		// @ts-expect-error a plain predicate returns a boolean, not a recorded condition
		defs.where((node) => node !== undefined),
		// @ts-expect-error `eq` exists only on the recorder: filter is handed real nodes
		defs.filter((node) => node.name.eq('main')),
		defs.filter((node) => node.name() !== undefined)
	];
}

export function narrowing(): void {
	const found = defs.where((c) => c.name.eq('main')).find();
	expectTrue<Equals<typeof found, T.FunctionDefinition.Parsed | undefined>>();
	// @ts-expect-error `where` keeps the narrowed kind
	const wrong: T.Call.Parsed | undefined = defs.where((c) => c.name.eq('main')).find();
	void wrong;
	const fn = found!;
	expectTrue<Equals<ItemOf<ReturnType<typeof fn.$query>['parameters']>, T.Parameter.Parsed>>();
	expectTrue<
		Equals<ItemOf<ReturnType<typeof engine.query<typeof fn>>['name']>, ItemOf<ReturnType<typeof fn.$query>['name']>>
	>();
	const guarded = descendants.filter((node): node is T.Call.Parsed => typeof node !== 'number' && node.$type === engine.kinds.Call).find();
	expectTrue<Equals<typeof guarded, T.Call.Parsed | undefined>>();
	const leaf = descendants.ofType(engine.kinds.Identifier).find()!;
	// @ts-expect-error a parsed leaf has no $query member
	leaf.$query();
	expectTrue<Equals<ItemOf<ReturnType<typeof engine.query<typeof leaf>>['$descendants']>, never>>();
}

export function builtNodesQuery(bound: T.FunctionDefinition.Bound): void {
	const built = engine.build.parameters();
	const held: T.Parameters.Bound = built;
	void held;
	expectTrue<Equals<ItemOf<ReturnType<typeof built.$query>['elements']>, ItemOf<ReturnType<T.Parameters.Bound['$query']>['elements']>>>();
	const parsed = defs.find()!;
	const copy = parsed.$with.name(engine.build.identifier('z'));
	expectTrue<Equals<ReturnType<typeof copy.$query>, ReturnType<T.FunctionDefinition.Bound['$query']>>>();
	const again = copy.$with.name(engine.build.identifier('y'));
	expectTrue<Equals<ReturnType<typeof again.$query>, ReturnType<T.FunctionDefinition.Bound['$query']>>>();
	const [parameter] = bound.$query().parameters;
	expectTrue<Equals<ItemOf<ReturnType<typeof bound.$query>['parameters']>, T.Parameter.Bound>>();
	void parameter;
	const call = bound
		.$query()
		.$descendants.ofType(engine.kinds.Call)
		.where((c) => c.callee.eq('print'))
		.find();
	expectTrue<Equals<typeof call, T.Call.Bound | undefined>>();
	expectTrue<Equals<ReturnType<typeof engine.query<typeof bound>>, ReturnType<typeof bound.$query>>>();
	// @ts-expect-error a built node has no tree to take a snapshot of
	bound.$snapshot();
	const leaf = engine.build.identifier('z');
	// @ts-expect-error a built leaf has no $query member
	leaf.$query();
	parsed.$withEdits((draft) => {
		// @ts-expect-error a draft has no query facet: the node it was opened on is searched
		draft.$query();
	});
}

export function repeatedKeyword(): void {
	const prefixes = descendants.ofType(engine.kinds.ImportPrefix);
	const prefix = prefixes.find()!;
	expectTrue<Equals<ReturnType<typeof prefix.dots>, number>>();
	const { dots } = prefix.$query();
	expectTrue<Equals<ItemOf<typeof dots>, typeof engine.kinds.Dot>>();
	expectTrue<Equals<ItemOf<ReturnType<typeof narrowed>>, typeof engine.kinds.Dot>>();
	// @ts-expect-error the slot holds dots alone
	dots.ofType(engine.kinds.FunctionDefinition);
	function narrowed() {
		return dots.ofType(engine.kinds.Dot);
	}
	void [...prefixes.where((c) => c.dots.eq(true))];
	// @ts-expect-error a slot that repeats a keyword compares its presence, not its text
	prefixes.where((c) => c.dots.eq('.'));
}
