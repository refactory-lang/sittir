/**
 * A fold retains the input for placement checks. Its live reads follow
 * the kind even after an edit through another handle.
 *
 * Compile-time only: `pnpm --filter @sittir/rust type-check`.
 */

import rust from '../src/index.ts';
import { createEngine } from '@sittir/common';
import type * as T from '../src/types.ts';
import type { NarrowingMember } from '@sittir/types';

const rs = await createEngine(rust);
const rsStrict = await createEngine(rust, { api: 'strict' });

export function aSuperPathIsAnExpressionNotAType(): void {
	const path = rs.build.qualifiedIdentifier({ qualifier: 'x', name: 'super' });
	rs.build.callExpression({ function: path, arguments: rs.build.arguments() });
	// @ts-expect-error a path ending in super names no type
	rs.build.fieldDeclaration({ name: 'a', type: path });
	rs.build.fieldDeclaration({ name: 'a', type: rs.build.qualifiedIdentifier({ qualifier: 'x', name: 'Y' }) });
}

export function aSuperPathFillsNoTypePosition(): void {
	const path = rs.build.qualifiedIdentifier({ qualifier: 'x', name: 'super' });
	const typePath = rs.build.qualifiedIdentifier({ qualifier: 'x', name: 'Y' });
	const strictPath = rsStrict.build.qualifiedIdentifier({ qualifier: rsStrict.build.identifier('x'), name: rsStrict.kinds.Super });
	const strictTypePath = rsStrict.build.qualifiedIdentifier({ qualifier: rsStrict.build.identifier('x'), name: rsStrict.build.identifier('Y') });
	rs.build.dynamicType(typePath);
	// @ts-expect-error a path ending in super names no trait
	rs.build.dynamicType(path);
	rsStrict.build.dynamicType(strictTypePath);
	// @ts-expect-error a path ending in super names no trait
	rsStrict.build.dynamicType(strictPath);
	rs.build.implItem.positiveClause({ trait: typePath, type: 'S', body: [] });
	// @ts-expect-error a path ending in super names no trait
	rs.build.implItem.positiveClause({ trait: path, type: 'S', body: [] });
	rs.build.implItem.negativeClause({ trait: typePath, type: 'S', body: [] });
	// @ts-expect-error a path ending in super names no trait
	rs.build.implItem.negativeClause({ trait: path, type: 'S', body: [] });
	const positiveArgs: T.ImplItemPositiveClause.BuildArgs = [strictTypePath];
	// @ts-expect-error a path ending in super names no trait
	const superPositiveArgs: T.ImplItemPositiveClause.BuildArgs = [strictPath];
	const negativeArgs: T.ImplItemNegativeClause.BuildArgs = [strictTypePath];
	// @ts-expect-error a path ending in super names no trait
	const superNegativeArgs: T.ImplItemNegativeClause.BuildArgs = [strictPath];
	void [positiveArgs, superPositiveArgs, negativeArgs, superNegativeArgs];
	const dynamic = rs.build.dynamicType(typePath);
	dynamic.$with.elements(typePath);
	// @ts-expect-error a path ending in super names no trait
	dynamic.$with.elements(path);
	const strictDynamic = rsStrict.build.dynamicType(strictTypePath);
	strictDynamic.$with.elements(strictTypePath);
	// @ts-expect-error a path ending in super names no trait
	strictDynamic.$with.elements(strictPath);
	rs.build.pointerTypeImmutable(typePath);
	// @ts-expect-error a path ending in super names no type
	rs.build.pointerTypeImmutable(path);
	rsStrict.build.pointerTypeImmutable(strictTypePath);
	// @ts-expect-error a path ending in super names no type
	rsStrict.build.pointerTypeImmutable(strictPath);
	rs.build.abstractType(typePath);
	// @ts-expect-error a path ending in super names no trait
	rs.build.abstractType(path);
	rs.build.boundedType(typePath, 'Y');
	// @ts-expect-error a path ending in super names no type
	rs.build.boundedType(path, 'Y');
	rs.build.tupleType(typePath);
	// @ts-expect-error a path ending in super names no type
	rs.build.tupleType(path);
	rs.build.referenceType({ type: typePath });
	// @ts-expect-error a path ending in super names no type
	rs.build.referenceType({ type: path });
}

export function aConfigForATypePathNamesAType(word: string): void {
	const { fieldDeclaration, dynamicType, identifier, qualifiedIdentifier, callExpression } = rs.build;
	const { QualifiedIdentifier: $type } = rs.kinds;
	fieldDeclaration({ name: 'a', type: { $type, qualifier: 'x', name: 'Y' } });
	fieldDeclaration({ name: 'a', type: { $type, qualifier: 'x', name: identifier('Y') } });
	fieldDeclaration({ name: 'a', type: { $type, qualifier: 'x', name: word } });
	fieldDeclaration({ name: 'a', type: { $type, name: 'Y' } });
	// @ts-expect-error a path ending in super names no type
	fieldDeclaration({ name: 'a', type: { $type, qualifier: 'x', name: 'super' } });
	// @ts-expect-error a path ending in super names no type
	fieldDeclaration({ name: 'a', type: { $type, qualifier: 'x', name: rs.kinds.Super } });
	// @ts-expect-error a path has no such key
	fieldDeclaration({ name: 'a', type: { $type, qualifier: 'x', name: 'Y', last: 'Z' } });
	// @ts-expect-error a type path has a name
	fieldDeclaration({ name: 'a', type: { $type, qualifier: 'x' } });
	dynamicType({ $type, qualifier: 'x', name: 'Y' });
	// @ts-expect-error a path ending in super names no trait
	dynamicType({ $type, qualifier: 'x', name: 'super' });
	callExpression({ function: { $type, qualifier: 'x', name: 'super' }, arguments: rs.build.arguments() });
	qualifiedIdentifier({ qualifier: 'x', name: 'super' });
}

export function aConfigForATypePathTakesTheQualifiersThePathTakes(): void {
	const { QualifiedIdentifier: $type, Crate, SelfModule, Super } = rs.kinds;
	rs.build.fieldDeclaration({ name: 'a', type: { $type, qualifier: 'super', name: 'Y' } });
	rs.build.fieldDeclaration({ name: 'a', type: { $type, qualifier: Super, name: 'Y' } });
	rs.build.fieldDeclaration({ name: 'a', type: { $type, qualifier: Crate, name: 'Y' } });
	rs.build.fieldDeclaration({ name: 'a', type: { $type, qualifier: SelfModule, name: 'Y' } });
	rs.build.fieldDeclaration({ name: 'a', type: { $type, qualifier: 'self', name: 'Y' } });
	// @ts-expect-error a path starts at the self module, which is another kind
	rs.build.fieldDeclaration({ name: 'a', type: { $type, qualifier: rs.kinds.Self, name: 'Y' } });
	const nested = { $type, qualifier: { $type, qualifier: { $type, qualifier: { $type, qualifier: 'a', name: 'b' }, name: 'c' }, name: 'd' }, name: 'e' } as const;
	rs.build.fieldDeclaration({ name: 'a', type: { $type, qualifier: nested, name: 'Y' } });
}

type HeldPath<Held> = Extract<Held, { readonly $type: T.QualifiedIdentifier['$type'] }>;

export function aSetterOnAPathHeldAsATypeKeepsWhatItIsGiven(
	built: HeldPath<ReturnType<T.FieldDeclaration.Bound['type']>>,
	parsed: HeldPath<ReturnType<T.FieldDeclaration.Parsed['type']>>
): void {
	const ir = rsStrict.build;
	const field = (type: T.FieldDeclaration.BuildArgs[0]['type']): unknown => ir.fieldDeclaration({ name: ir.identifier('a'), type });
	const name = ir.identifier('Y');
	const free = ir.qualifiedIdentifier({ qualifier: ir.identifier('x'), name: rsStrict.kinds.Super });
	field(built.$with.name(name));
	field(parsed.$with.name(name));
	field(free.$with.name(name));
	field(built.$with.name(rsStrict.kinds.Super).$with.name(name));
	field(built.$with.qualifier(ir.identifier('z')));
	field(built.$with.qualifier());
	// @ts-expect-error a built path held as a type, set to end in super
	field(built.$with.name(rsStrict.kinds.Super));
	// @ts-expect-error a parsed path held as a type, set to end in super
	field(parsed.$with.name(rsStrict.kinds.Super));
	// @ts-expect-error setting its qualifier leaves its name super
	field(free.$with.qualifier(ir.identifier('z')));
	const wide: T.QualifiedIdentifier.Bound[] = [built, free, free.$with.name(name)];
	void wide;
}

type Equals<A, B> = (<X>() => X extends A ? 1 : 2) extends <X>() => X extends B ? 1 : 2 ? true : false;
function expectTrue<_T extends true>(): void {}
type Given<N extends { readonly [NarrowingMember]: unknown }> = N[typeof NarrowingMember];

export function settersKeepTheUntouchedParsedQualifier(parsed: HeldPath<ReturnType<T.FieldDeclaration.Parsed['type']>>, other: T.Identifier.Parsed): void {
	const set = parsed.$with.name(rsStrict.build.identifier('Y'));
	expectTrue<Equals<ReturnType<typeof set.name>, ReturnType<T.QualifiedIdentifier.Bound['name']>>>();
	expectTrue<Equals<ReturnType<typeof set.qualifier>, ReturnType<typeof parsed.qualifier>>>();
	const qualified = set.$with.qualifier(rsStrict.build.identifier('z'));
	expectTrue<Equals<ReturnType<typeof qualified.name>, ReturnType<T.QualifiedIdentifier.Bound['name']>>>();
	expectTrue<Equals<ReturnType<typeof qualified.qualifier>, ReturnType<T.QualifiedIdentifier.Bound['qualifier']>>>();
	const moved = parsed.$with.name(other);
	expectTrue<Equals<ReturnType<typeof moved.name>, ReturnType<T.QualifiedIdentifier.Bound['name']>>>();
	rsStrict.build.fieldDeclaration({ name: rsStrict.build.identifier('a'), type: moved });
}

export function aPathGivenAsAConfigFitsWhereItsNodeDoes(): void {
	const ir = rs.build;
	const { QualifiedIdentifier: $type, Super } = rs.kinds;
	const path = ir.qualifiedIdentifier({ qualifier: { $type, qualifier: 'x', name: 'y' }, name: 'Z' });
	ir.fieldDeclaration({ name: 'a', type: path });
	const steps = ir.qualifiedIdentifier({ qualifier: ir.qualifiedIdentifier({ qualifier: 'x', name: 'y' }), name: 'Z' });
	ir.fieldDeclaration({ name: 'a', type: steps });
	expectTrue<Equals<ReturnType<typeof path.qualifier>, ReturnType<T.QualifiedIdentifier.Bound['qualifier']>>>();
	type Input = ReturnType<Given<typeof path>['qualifier']>;
	expectTrue<Equals<ReturnType<Input['name']>['$type'], typeof rs.kinds.Identifier>>();
	expectTrue<Equals<ReturnType<Input['qualifier']>['$type'], typeof rs.kinds.Identifier>>();
	const deep = ir.qualifiedIdentifier({ qualifier: { $type, qualifier: { $type, qualifier: 'super', name: 'x' }, name: 'y' }, name: 'Z' });
	ir.fieldDeclaration({ name: 'a', type: deep });
	type Inner = ReturnType<ReturnType<Given<typeof deep>['qualifier']>['qualifier']>;
	expectTrue<Equals<ReturnType<Inner['qualifier']>, typeof Super>>();
	const ending = ir.qualifiedIdentifier({ qualifier: { $type, qualifier: 'x', name: 'y' }, name: 'super' });
	// @ts-expect-error a path ending in super names no type
	ir.fieldDeclaration({ name: 'a', type: ending });
	const wide: T.QualifiedIdentifier.Bound[] = [path, deep, ending];
	void wide;
}

export function aConfigOfThePathsOwnKindKeepsItsPlacement(): void {
	const ir = rs.build;
	const { QualifiedIdentifier: $type } = rs.kinds;
	const own = ir.qualifiedIdentifier({ $type, qualifier: 'x', name: 'Y' });
	expectTrue<Equals<ReturnType<typeof own.name>, ReturnType<T.QualifiedIdentifier.Bound['name']>>>();
	ir.fieldDeclaration({ name: 'a', type: own });
	// @ts-expect-error a path ending in super names no type
	ir.fieldDeclaration({ name: 'a', type: ir.qualifiedIdentifier({ $type, qualifier: 'x', name: 'super' }) });
	const generic = ir.qualifiedIdentifier({ qualifier: { $type: rs.kinds.BracketedType, type: 'T' }, name: 'Y' });
	expectTrue<Equals<ReturnType<typeof generic.qualifier>, ReturnType<T.QualifiedIdentifier.Bound['qualifier']>>>();
	expectTrue<Equals<ReturnType<Given<typeof generic>['qualifier']>['$type'], typeof rs.kinds.BracketedType>>();
}

export function anInputWhoseNodesFitBuildsItsKind(
	config: { readonly qualifier?: string | T.BracketedType.Bound | T.GenericType.Bound; readonly name: string },
	strictConfig: T.QualifiedIdentifier.Config,
	wide: T.QualifiedIdentifier.LooseConfig
): void {
	const path = rs.build.qualifiedIdentifier(config);
	expectTrue<Equals<undefined extends ReturnType<typeof path.qualifier> ? true : false, true>>();
	const built: T.QualifiedIdentifier.Bound[] = [path, rsStrict.build.qualifiedIdentifier(strictConfig), rs.build.qualifiedIdentifier(wide)];
	void built;
}

export function aPathBuiltAStepAtATimeStaysAPath(): void {
	const { qualifiedIdentifier: path, useDeclaration } = rs.build;
	const name = 'y';
	const four = path({ qualifier: path({ qualifier: path({ qualifier: path({ qualifier: 'x', name }), name }), name }), name });
	const eight = path({ qualifier: path({ qualifier: path({ qualifier: path({ qualifier: four, name }), name }), name }), name });
	const twelve = path({ qualifier: path({ qualifier: path({ qualifier: path({ qualifier: eight, name }), name }), name }), name });
	const sixteen = path({ qualifier: path({ qualifier: path({ qualifier: path({ qualifier: twelve, name }), name }), name }), name });
	useDeclaration({ argument: sixteen });
	const bound: T.QualifiedIdentifier.Bound = sixteen;
	void bound;
}

export function aStrictPathKeepsTheInputForPlacement(): void {
	const ir = rsStrict.build;
	const { QualifiedIdentifier: $type } = rsStrict.kinds;
	const [x, y] = [ir.identifier('x'), ir.identifier('Y')];
	const deep = ir.qualifiedIdentifier({ qualifier: ir.qualifiedIdentifier({ qualifier: ir.qualifiedIdentifier({ name: x }), name: x }), name: y });
	ir.fieldDeclaration({ name: ir.identifier('a'), type: deep });
	type Inner = ReturnType<ReturnType<Given<typeof deep>['qualifier']>['qualifier']>;
	expectTrue<Equals<ReturnType<Inner['qualifier']>, undefined>>();
	expectTrue<Equals<ReturnType<typeof deep.name>, ReturnType<T.QualifiedIdentifier.Bound['name']>>>();
	// @ts-expect-error the strict surface takes a node, not a config
	ir.qualifiedIdentifier({ qualifier: { $type, name: x }, name: y });
	// @ts-expect-error the strict surface takes a config of slots, with no tag
	ir.qualifiedIdentifier({ $type, name: y });
}

export function aValueTypedAnyIsRefusedInsideAConfig(unchecked: any): void {
	// @ts-expect-error a value typed any is refused inside a config
	rs.build.qualifiedIdentifier({ qualifier: unchecked, name: 'Y' });
	// @ts-expect-error a value typed any is refused inside a config
	rs.build.qualifiedIdentifier({ qualifier: 'x', name: unchecked });
	// @ts-expect-error a value typed any is refused inside a config
	rsStrict.build.qualifiedIdentifier({ qualifier: unchecked, name: rsStrict.build.identifier('Y') });
	// @ts-expect-error a value typed any is refused inside a config
	rsStrict.build.qualifiedIdentifier({ qualifier: rsStrict.build.identifier('x'), name: unchecked });
	rs.build.qualifiedIdentifier(unchecked);
}
