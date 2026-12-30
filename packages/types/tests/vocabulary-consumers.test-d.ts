/**
 * Compile-time checks on the base vocabulary from a consumer's seat: an
 * ordinary structure satisfies its base interface with only the slots every
 * claiming grammar carries, and a refinement pins what it says it pins. A
 * slot only a refinement carries must never be required on the ancestor.
 * Agnostic checks are written against a contract, the vocabulary over a
 * feature set with no overrides, where each slot takes its default. A
 * grammar's map narrows slots by overriding them. A slot a feature owns
 * is gated on the map's features: a structure that sets one is built over a
 * contract composing the feature, and a contract without it lacks the slot.
 */

import type {
	Accessors,
	AsyncAwait,
	BoundedQuantification,
	Clause,
	Declaration,
	Elisions,
	Expression,
	FieldsAndModifiers,
	ForEachTargets,
	File,
	Assert,
	Contract,
	Fits,
	GrammarMap,
	Identifier,
	Literal,
	Missing,
	MultiwayBranch,
	OptionalMembers,
	Pattern,
	ScopedVisibility,
	Statement,
	Type,
	Text,
	Unmapped,
	WhereClauses
} from '../src/vocabulary/index.ts';
import type { Modifier } from '../src/vocabulary/utils.ts';
import type { Paths } from '../src/vocabulary/map.ts';

// The core contract: no features and no overrides, so each slot takes its default.
type Core = Contract<{}>;

// An ordinary function needs a name and parameters, nothing accessor-shaped.
export function fn(name: Declaration.Function<Core>['name']): Declaration.Function<Core> {
	return { $path: 'declaration.function', name, parameters: [] };
}

// A level union is everything the vocabulary has at a level, so it holds kinds a contract lacks, and a slot refuses it: what
// a place holds is named by indexing the place.
export function anyName(name: Identifier.Any<Core>): Declaration.Function<Core> {
	// @ts-expect-error `Identifier.Any<Core>` holds a qualified alias, which `Core` lacks
	return { $path: 'declaration.function', name, parameters: [] };
}

// A method without an accessor is a plain method, and every method has a name and parameters.
export function method(name: Declaration.Member.Method<Core>['name']): Declaration.Member.Method<Core> {
	return { $path: 'declaration.member.method', name, parameters: [] };
}
export function nameless(): Declaration.Member.Method<Core> {
	// @ts-expect-error a method supplies its name
	return { $path: 'declaration.member.method', parameters: [] };
}
export function parameterless(name: Declaration.Member.Method<Core>['name']): Declaration.Member.Method<Core> {
	// @ts-expect-error a method supplies its parameters
	return { $path: 'declaration.member.method', name };
}

// A contract composing the features whose slots the checks below set, and one composing none.
type Composed = Contract<Accessors & BoundedQuantification & ScopedVisibility & WhereClauses>;
type Bare = Contract<{}>;
type Targets = Contract<ForEachTargets>;

// A getter is an accessor kind, which `accessors` owns: no slot holds `get`.
export function getter(name: Declaration.Member.Accessor.Getter<Composed>['name']): Declaration.Member.Accessor.Getter<Composed> {
	return { $path: 'declaration.member.accessor.getter', name, statements: [] };
}
export function getterWithAccessor(name: Declaration.Member.Accessor.Getter<Composed>['name']): Declaration.Member.Accessor.Getter<Composed> {
	return {
		...getter(name),
		// @ts-expect-error no slot holds the accessor kind
		accessor: 'get'
	};
}

// A field's `?` is its path, which `optional-members` owns beneath the field of `fields-and-modifiers`: a contract has it only with both features.
type Optional = Contract<FieldsAndModifiers & OptionalMembers>;
export function optionalField(name: Declaration.Member.Field<Optional>['name']): Paths<Optional>['declaration.member.field.optional'] {
	return { $path: 'declaration.member.field.optional', name };
}
export const optionalWithoutField: Paths<Contract<OptionalMembers>>['declaration.member.field.optional'] = {
	// @ts-expect-error a contract without fields has no optional field
	$path: 'declaration.member.field.optional',
	name: { $path: 'identifier.simple', $value: 'x' }
};
export const bareOptional: Paths<Bare>['declaration.member.field.optional'] = {
	// @ts-expect-error a context without optional members has no optional field
	$path: 'declaration.member.field.optional',
	name: { $path: 'identifier.simple', $value: 'x' }
};

// An owner's access level is its refinement kind, and no slot holds the level. A deeper level refines it further.
export function crateFn(name: Declaration.Function.Public.Internal<Composed>['name']): Declaration.Function.Public.Internal<Composed> {
	return { $path: 'declaration.function.public.internal', name, parameters: [] };
}
export const anyPublic: Declaration.Function.Public.Any<Composed> = crateFn({ $path: 'identifier.simple', $value: 'f' });
export function privateFn(name: Declaration.Function.Private<Composed>['name']): Declaration.Function.Private<Composed> {
	return {
		$path: 'declaration.function.private',
		name,
		parameters: [],
		// @ts-expect-error no slot holds the level
		visibility: 'private'
	};
}
// The restricted level adds the path it names, and every owner's restricted refinement has it.
export function superFn(name: Declaration.Function.Public.Restricted<Composed>['name'], path: Declaration.Function.Public.Restricted<Composed>['path']): Declaration.Function.Public.Restricted<Composed> {
	return { $path: 'declaration.function.public.restricted', name, parameters: [], path };
}
// @ts-expect-error a restricted level names where it reaches
export const pathless: Declaration.Function.Public.Restricted<Composed> = { $path: 'declaration.function.public.restricted', name: { $path: 'identifier.simple', $value: 'f' }, parameters: [] };
export const bareRestricted: Paths<Bare>['declaration.function.public.restricted'] = {
	// @ts-expect-error a context without scoped visibility has no restricted level
	$path: 'declaration.function.public.restricted',
	name: { $path: 'identifier.simple', $value: 'f' },
	parameters: [],
	path: { $path: 'identifier.simple', $value: 'crate' }
};

// A slot the contract's features lack holds no value: code over the core reads it as the feature it needs or
// undefined, and a contract without the feature refuses a value for it.
export function asyncOf(f: Declaration.Function<Core>): Missing<AsyncAwait> | undefined {
	return f.async;
}
declare const asyncFlag: Modifier;
export const bareAsync: Declaration.Function<Bare> = {
	$path: 'declaration.function',
	name: { $path: 'identifier.simple', $value: 'f' },
	parameters: [],
	// @ts-expect-error a contract without async-await has no async
	async: asyncFlag
};

// A call carries no operator; a binary expression carries no arguments.
export function call(callee: Expression.Call<Core>['callee']): Expression.Call<Core> {
	return { $path: 'expression.call', callee, arguments: [] };
}
export function binary(left: Expression.Binary<Core>['left'], right: Expression.Binary<Core>['right']): Expression.Binary<Core> {
	return { $path: 'expression.binary', left, right };
}

// A refinement fixes its operator by its path, and no slot restates it.
export function add(): Expression.Binary.Arithmetic.Add<Core> {
	return { $path: 'expression.binary.arithmetic.add' };
}
export function restatedAdd(): Expression.Binary.Arithmetic.Add<Core> {
	return {
		...add(),
		// @ts-expect-error the addition refinement has no operator slot
		operator: '+'
	};
}
// The unrefined binary expression keeps the operator it reads.
export function unrefined(left: Expression.Binary<Core>['left'], right: Expression.Binary<Core>['right']): Expression.Binary<Core> {
	return { $path: 'expression.binary', left, operator: '+', right };
}

export function equal(left: Expression.Binary.Comparison.Equal<Core>['left'], right: Expression.Binary.Comparison.Equal<Core>['right']): Expression.Binary.Comparison.Equal<Core> {
	return { $path: 'expression.binary.comparison.equal', left, right };
}
export function restatedEqual(left: Expression.Binary.Comparison.Equal<Core>['left'], right: Expression.Binary.Comparison.Equal<Core>['right']): Expression.Binary.Comparison.Equal<Core> {
	return {
		...equal(left, right),
		// @ts-expect-error the equality refinement has no operator slot
		operator: '=='
	};
}

// Equality is strict in every language; typescript's coercing `==` is a comparison of its own, never an equality.
export function looseEqual(left: Expression.Binary.Comparison.LooseEqual<Core>['left'], right: Expression.Binary.Comparison.LooseEqual<Core>['right']): Expression.Binary.Comparison.LooseEqual<Core> {
	return { $path: 'expression.binary.comparison.loose_equal', left, right };
}
export function looseAsEqual(left: Expression.Binary.Comparison.LooseEqual<Core>['left'], right: Expression.Binary.Comparison.LooseEqual<Core>['right']): Expression.Binary.Comparison.Equal<Core> {
	// @ts-expect-error a coercing comparison is not an equality
	return { $path: 'expression.binary.comparison.loose_equal', left, right };
}

// A negative number holds the number it negates as its value, and has no $value of its own.
export function negative(): Literal.Number.Negative<Core> {
	return { $path: 'literal.number.negative', value: { $path: 'literal.number.integer', $value: 1 } };
}
export function restatedNegative(): Literal.Number.Negative<Core> {
	return {
		...negative(),
		// @ts-expect-error a negative number has no $value
		$value: -1
	};
}

// A trait is an interface with more: a refinement carries its own kind and the slots its parent lacks.
export function trait(name: Declaration.Type.Interface.Trait<Composed>['name'], bounds: Declaration.Type.Interface.Trait<Composed>['bounds']): Declaration.Type.Interface.Trait<Composed> {
	return { $path: 'declaration.type.interface.trait', name, members: [], bounds };
}
// A flag is no slot: a structure states its flags in `$modifiers`.
export function unsafeTrait(name: Declaration.Type.Interface.Trait<Composed>['name'], bounds: Declaration.Type.Interface.Trait<Composed>['bounds']): Declaration.Type.Interface.Trait<Composed> {
	return {
		...trait(name, bounds),
		// @ts-expect-error a flag is no slot
		unsafe: true
	};
}

// The kind-set is the type for "any declaration": shared slots read directly, the rest after narrowing on `$path`.
export function nameOf(d: Declaration.Any<Core>): unknown {
	if (d.$path === 'declaration.function') return d.parameters;
	return d.$path;
}

// The root of a file is `file`, and `module` names only a module declared in a file.
export function file(statements: File<Core>['statements']): File<Core> {
	return { $path: 'file', statements };
}
export function declaredModuleAsFile(m: Declaration.Module<Core>): File<Core> {
	// @ts-expect-error a module declared in a file is no file
	return m;
}

// A loop family: the shared for-each is a refinement of loop, needs its subject, and holds its statements.
export function forEach(iterable: Statement.Loop.ForEach<Targets>['iterable'], statements: Statement.Loop.ForEach<Targets>['statements']): Statement.Loop.ForEach<Targets> {
	return { $path: 'statement.loop.for_each', iterable, statements };
}
export function forEachBody(iterable: Statement.Loop.ForEach<Targets>['iterable'], body: Statement.Block<Targets>): Statement.Loop.ForEach<Targets> {
	// @ts-expect-error a loop holds its statements, not a block
	return { $path: 'statement.loop.for_each', iterable, body };
}

type Switching = Contract<MultiwayBranch>;

// A switch holds its cases, each naming its labels, and its default is a case labelled by the default label; a match case is no clause of a switch.
export function switchCases(labels: Clause.Case.Switch<Switching>['labels']): Statement.Switch<Switching>['cases'] {
	return [
		{ $path: 'clause.case.switch', labels },
		{ $path: 'clause.case.switch', labels: [{ $path: 'clause.case.label.default' }] }
	];
}
export function matchInSwitch(c: Clause.Case.Match<Switching>): Statement.Switch<Switching>['cases'] {
	// @ts-expect-error a match case is no clause of a switch
	return [c];
}

// A handler is one kind in every language: it names what it binds and the type it catches, and holds its statements.
export function handler(name: Clause.Catch<Core>['name'], type: Clause.Catch<Core>['type'], statements: NonNullable<Clause.Catch<Core>['statements']>): Clause.Catch<Core> {
	return { $path: 'clause.catch', name, type, statements };
}
export function handlerException(c: Clause.Catch<Core>): unknown {
	// @ts-expect-error what a handler catches is its `type`, in every language
	return c.exception;
}

// A slot reads as its default under a contract: a kind of its namespace, the text of a token it admits, or an unclaimed
// kind's low-level node, told apart by `typeof` and `$path`.
export function nameKind(f: Declaration.Function<Core>): string {
	const name: Declaration.Function<Core>['name'] = f.name;
	return typeof name === 'string' ? name : '$path' in name ? name.$path : 'unmapped';
}

// A level is whole: it holds the kinds a feature adds, for every context.
export function yields(y: Expression.Yield<Core>): Expression.Any<Core> {
	return y;
}

// A grammar's map narrows a slot by overriding it: here a function's name and parameters to the plain identifier. The
// override fits its default, and the slot refuses what the override leaves out.
interface Narrowed extends GrammarMap {
	readonly features: {};
	readonly overrides: {
		readonly 'declaration.function': { readonly name: Identifier.Simple<Narrowed>; readonly parameters: Identifier.Simple<Narrowed> };
	};
	readonly inputs: {};
}
export type NarrowedFits = Assert<Fits<Narrowed>>;
const self: Identifier.Simple<Narrowed> = { $path: 'identifier.simple', $value: 'self' };
export const narrowed: Declaration.Function<Narrowed> = { $path: 'declaration.function', name: self, parameters: [self] };
// @ts-expect-error the narrowed name refuses an arm the grammar leaves out
export const textName: Declaration.Function<Narrowed> = { ...narrowed, name: 'self' };
// @ts-expect-error the narrowed parameters refuse an arm the grammar leaves out
export const textParameter: Declaration.Function<Narrowed> = { ...narrowed, parameters: ['self'] };

// Typescript's `any` is the unchecked primitive, a token typed as the text the grammar's text table gives it; `Any` names each
// namespace's union of its kinds, and the union holds it.
export function unchecked(any: Text<Core, 'type.primitive.unchecked'>): Type.Primitive.Any<Core> {
	return any;
}

// A hole in a list literal or list pattern is null, and only a context composing elisions admits one.
type Elided = Contract<Elisions>;
export function elided(x: NonNullable<Expression.Collection.List<Elided>['elements']>[number], p: NonNullable<Pattern.Expression.Collection.List<Elided>['elements']>[number]): readonly [Expression.Collection.List<Elided>, Pattern.Expression.Collection.List<Elided>] {
	return [
		{ $path: 'expression.collection.list', elements: [x, null, x] },
		{ $path: 'pattern.expression.collection.list', elements: [p, null, p] }
	];
}
export function unelided(x: NonNullable<Expression.Collection.List<Bare>['elements']>[number]): Expression.Collection.List<Bare> {
	// @ts-expect-error a context without elisions has no holes
	return { $path: 'expression.collection.list', elements: [x, null, x] };
}

// Every default admits an unclaimed kind, typed as its low-level node, and a grammar registers each of its unclaimed kinds
// under its name; an override that leaves the kind out refuses it.
declare module '../src/vocabulary/index.ts' {
	interface UnmappedKinds {
		readonly 'g:doc_text': { readonly $type: 7; readonly text: string };
	}
}
declare const docText: Unmapped<'g:doc_text'>;
export const docTextRead: string = docText.text;
export const unclaimedName: Declaration.Function<Core>['name'] = docText;
export const unclaimedExpression: Statement.Return<Core>['expression'] = docText;
export const unclaimedValue: Declaration.Variable<Core>['value'] = docText;
// @ts-expect-error the narrowed name admits no unclaimed kind
export const narrowedUnclaimed: Declaration.Function<Narrowed>['name'] = docText;
