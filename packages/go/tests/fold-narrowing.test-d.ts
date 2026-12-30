/**
 * A fold retains the input for placement checks. Its live reads follow
 * the kind even after an edit through another handle.
 *
 * Compile-time only: `pnpm --filter @sittir/go type-check`.
 */

import go from '../src/index.ts';
import type { FieldDeclarationEmbedded, Identifier, ParameterDeclaration, PointerType, SliceType as SliceTypeNode } from '../src/types.ts';
import type { FoldFacts } from '../src/types-internal.ts';
import type { TSKindId } from '../src/kinds.ts';
import type { FoldBuilt, NarrowingMember } from '@sittir/types';
import { createEngine } from '@sittir/common';

const engine = await createEngine(go);
const strict = await createEngine(go, { api: 'strict' });

export function anEmbeddedFieldTakesAPointerToATypeName(): void {
	const ir = engine.build;
	ir.fieldDeclaration.embedded({ type: ir.pointerType(ir.identifier('T')) });
	ir.fieldDeclaration.embedded({ type: ir.pointerType(ir.qualifiedType({ qualifier: 'p', name: 'T' })) });
	// @ts-expect-error a pointer to a slice is no embedded field
	ir.fieldDeclaration.embedded({ type: ir.pointerType(ir.sliceType(ir.identifier('int'))) });
	ir.pointerType(ir.sliceType(ir.identifier('int')));
}

export function aConfigForAnEmbeddedPointerPointsAtATypeName(): void {
	const { fieldDeclaration, identifier, sliceType, parameterDeclaration } = engine.build;
	const { PointerType: $type, SliceType, QualifiedType } = engine.kinds;
	fieldDeclaration.embedded({ type: { $type, type: 'T' } });
	fieldDeclaration.embedded({ type: { $type, type: identifier('T') } });
	fieldDeclaration.embedded({ type: { $type, type: { $type: QualifiedType, qualifier: 'p', name: 'T' } } });
	// @ts-expect-error a pointer to a slice is no embedded field
	fieldDeclaration.embedded({ type: { $type, type: { $type: SliceType, element: 'T' } } });
	// @ts-expect-error a pointer to a slice is no embedded field
	fieldDeclaration.embedded({ type: { $type, type: sliceType(identifier('T')) } });
	fieldDeclaration.embedded({ type: { $type, type: 'T' } });
	// @ts-expect-error a pointer to a slice is no embedded field
	fieldDeclaration.embedded({ type: { $type, type: { $type: SliceType, element: 'T' } } });
	parameterDeclaration({ names: ['a'], type: { $type, type: { $type: SliceType, element: 'T' } } });
}

export function aReadEmbeddedFieldBuildsBackInPlace(): void {
	const [arm] = [...engine.parse('package p\n\ntype S struct {\n\t*T\n}\n').$query().$descendants.ofType(engine.kinds.FieldDeclarationEmbedded)];
	engine.build.fieldDeclaration.embedded({ type: arm!.type() });
}

type HeldPointer<T> = Extract<T, { readonly $type: PointerType['$type'] }>;

export function aSetterOnAnEmbeddedPointerKeepsWhatItIsGiven(
	built: HeldPointer<ReturnType<FieldDeclarationEmbedded.Bound['type']>>,
	parsed: HeldPointer<ReturnType<FieldDeclarationEmbedded.Parsed['type']>>
): void {
	const ir = engine.build;
	const name = ir.identifier('U');
	const slice = ir.sliceType(ir.identifier('int'));
	const free = ir.pointerType(slice);
	ir.fieldDeclaration.embedded({ type: built.$with.type(name) });
	ir.fieldDeclaration.embedded({ type: parsed.$with.type(name) });
	ir.fieldDeclaration.embedded({ type: free.$with.type(name) });
	ir.fieldDeclaration.embedded({ type: built.$with.type(slice).$with.type(name) });
	ir.fieldDeclaration.embedded({ type: parsed.$with.type(slice).$with.type(name) });
	ir.sliceType(built.$with.type(slice));
	// @ts-expect-error a built embedded pointer, set to a slice
	ir.fieldDeclaration.embedded({ type: built.$with.type(slice) });
	// @ts-expect-error a parsed embedded pointer, set to a slice
	ir.fieldDeclaration.embedded({ type: parsed.$with.type(slice) });
	// @ts-expect-error a pointer of its own, set to a slice
	ir.fieldDeclaration.embedded({ type: free.$with.type(slice) });
	// @ts-expect-error the last set counts
	ir.fieldDeclaration.embedded({ type: built.$with.type(name).$with.type(slice) });
	// @ts-expect-error a string is no type
	built.$with.type('x');
	const wide: PointerType.Bound[] = [built, free, free.$with.type(name)];
	void wide;
}

type Equals<A, B> = (<X>() => X extends A ? 1 : 2) extends <X>() => X extends B ? 1 : 2 ? true : false;
function expectTrue<_T extends true>(): void {}
type Given<N extends { readonly [NarrowingMember]: unknown }> = N[typeof NarrowingMember];

export function aPointerGivenAsAConfigKeepsItsPlacement(): void {
	const ir = engine.build;
	const { PointerType: $type, SliceType } = engine.kinds;
	const own = ir.pointerType({ $type, type: 'T' });
	expectTrue<Equals<ReturnType<typeof own.type>, ReturnType<PointerType.Bound['type']>>>();
	ir.fieldDeclaration.embedded({ type: own });
	const deep = ir.pointerType({ type: { $type, type: { $type, type: 'T' } } });
	expectTrue<Equals<ReturnType<typeof deep.type>, ReturnType<PointerType.Bound['type']>>>();
	type Inner = ReturnType<ReturnType<Given<typeof deep>['type']>['type']>;
	expectTrue<Equals<ReturnType<Inner['type']>['$type'], TSKindId.Identifier>>();
	const slice = ir.pointerType({ $type: SliceType, element: 'T' });
	expectTrue<Equals<ReturnType<typeof slice.type>, ReturnType<PointerType.Bound['type']>>>();
	expectTrue<Equals<ReturnType<Given<typeof slice>['type']>['$type'], SliceTypeNode.Bound['$type']>>();
	// @ts-expect-error a pointer to a slice is no embedded field
	ir.fieldDeclaration.embedded({ type: slice });
	const wide: PointerType.Bound[] = [own, deep, slice];
	void wide;
}

export function aStrictPointerKeepsItsInput(): void {
	const ir = strict.build;
	const { PointerType: $type } = strict.kinds;
	const name = ir.identifier('T');
	const deep = ir.pointerType(ir.pointerType(ir.pointerType(name)));
	expectTrue<Equals<ReturnType<typeof deep.type>, ReturnType<PointerType.Bound['type']>>>();
	type Inner = ReturnType<ReturnType<Given<typeof deep>['type']>['type']>;
	expectTrue<Equals<ReturnType<Inner['type']>['$type'], TSKindId.Identifier>>();
	// @ts-expect-error the strict surface takes the value, not a config of its own kind
	ir.pointerType({ $type, type: name });
}

export function anyInputABuilderTakesBuildsItsKind(input: PointerType.Loose, strictArgs: PointerType.BuildArgs): void {
	const wide: PointerType.Bound[] = [engine.build.pointerType(input), strict.build.pointerType(...strictArgs)];
	void wide;
}

export function aValueTypedAnyIsRefusedInsideAConfig(unchecked: any): void {
	// @ts-expect-error a value typed any is refused inside a config
	engine.build.pointerType({ type: unchecked });
	// @ts-expect-error a value typed any is refused inside a config
	engine.build.fieldDeclaration.embedded({ type: unchecked });
	engine.build.pointerType(unchecked);
	// @ts-expect-error a builder whose whole argument is typed any returns any, which is refused inside a config
	engine.build.fieldDeclaration.embedded({ type: engine.build.pointerType(unchecked) });
	strict.build.fieldDeclaration.embedded({ type: strict.build.pointerType(unchecked) });
}

export function aSetterOnAParameterKeepsTheOtherInput(): void {
	const ir = strict.build;
	const [a, b] = [ir.identifier('a'), ir.identifier('b')] as const;
	const parameter = ir.parameterDeclaration({ type: b });
	const set = parameter.$with.type(a);
	expectTrue<Equals<ReturnType<typeof set.type>, ReturnType<ParameterDeclaration.Bound['type']>>>();
	const again = set.$with.type(ir.pointerType(b));
	expectTrue<Equals<ReturnType<typeof again.type>, ReturnType<ParameterDeclaration.Bound['type']>>>();
	expectTrue<Equals<ReturnType<ReturnType<Given<typeof again>['type']>['type']>['$type'], TSKindId.Identifier>>();
	const [cleared, one, two, array] = [parameter.$with.names(), parameter.$with.names(a), parameter.$with.names(a, b), parameter.$with.names([a, b])];
	expectTrue<Equals<ReturnType<typeof cleared.type>, ReturnType<ParameterDeclaration.Bound['type']>>>();
	expectTrue<Equals<ReturnType<typeof one.type>, ReturnType<ParameterDeclaration.Bound['type']>>>();
	expectTrue<Equals<ReturnType<typeof two.type>, ReturnType<ParameterDeclaration.Bound['type']>>>();
	expectTrue<Equals<ReturnType<typeof array.type>, ReturnType<ParameterDeclaration.Bound['type']>>>();
	expectTrue<Equals<ReturnType<Given<typeof array>['type']>['$type'], TSKindId.Identifier>>();
	expectTrue<Equals<ReturnType<typeof two.names>, ReturnType<ParameterDeclaration.Bound['names']>>>();
	expectTrue<Equals<ReturnType<Given<typeof two>['names']>['length'], 2>>();
	expectTrue<Equals<ReturnType<typeof array.names>, readonly Identifier.Bound[]>>();
	const wide: ParameterDeclaration.Bound[] = [parameter, set, again, cleared, one, two, array];
	void wide;
}

export function namesGivenAsTextKeepTheirCount(ids: readonly Identifier.Bound[], given: ParameterDeclaration.LooseConfig): void {
	const ir = engine.build;
	const [two, one, none, empty] = [
		ir.parameterDeclaration({ names: ['a', 'b'], type: 'T' }),
		ir.parameterDeclaration({ names: 'a', type: 'T' }),
		ir.parameterDeclaration({ type: 'T' }),
		ir.parameterDeclaration({ names: [], type: 'T' })
	];
	expectTrue<Equals<ReturnType<typeof two.names>, ReturnType<ParameterDeclaration.Bound['names']>>>();
	expectTrue<Equals<ReturnType<Given<typeof two>['names']>['length'], 2>>();
	expectTrue<Equals<ReturnType<typeof one.names>, ReturnType<ParameterDeclaration.Bound['names']>>>();
	expectTrue<Equals<ReturnType<Given<typeof one>['names']>['length'], 1>>();
	expectTrue<Equals<ReturnType<typeof none.names>, ReturnType<ParameterDeclaration.Bound['names']>>>();
	expectTrue<Equals<ReturnType<Given<typeof none>['names']>['length'], 0>>();
	expectTrue<Equals<ReturnType<typeof empty.names>, ReturnType<ParameterDeclaration.Bound['names']>>>();
	expectTrue<Equals<ReturnType<Given<typeof empty>['names']>['length'], 0>>();
	const any = ir.parameterDeclaration({ names: ids, type: 'T' });
	expectTrue<Equals<ReturnType<typeof any.names>, readonly Identifier.Bound[]>>();
	const wide: ParameterDeclaration.Bound[] = [two, one, none, empty, any, ir.parameterDeclaration(given)];
	void wide;
}

export function aListSlotGivenWhatIsNoItemIsNotSaidToBuildItsKind(maybe: 'a' | undefined, noNames: readonly undefined[] & { readonly length: 0 }): void {
	const ir = engine.build;
	// @ts-expect-error an item that may be undefined may leave a gap
	const gap: ParameterDeclaration.Bound = ir.parameterDeclaration({ names: ['b', maybe], type: 'T' });
	// @ts-expect-error an array of undefined holds no names, however long it is
	const without: ParameterDeclaration.Bound = ir.parameterDeclaration({ names: noNames, type: 'T' });
	const noneGiven: ParameterDeclaration.Bound = ir.parameterDeclaration({ names: [], type: 'T' });
	void [gap, without, noneGiven];
}

export function aStrictParameterKeepsTheInputForPlacement(given: ParameterDeclaration.Config): void {
	const { build: ir, kinds } = strict;
	const [a, b] = [ir.identifier('a'), ir.identifier('b')];
	const parameter = ir.parameterDeclaration({ names: [a, b] as const, type: kinds.StringKeyword });
	expectTrue<Equals<ReturnType<typeof parameter.names>, ReturnType<ParameterDeclaration.Bound['names']>>>();
	expectTrue<Equals<ReturnType<Given<typeof parameter>['names']>['length'], 2>>();
	expectTrue<Equals<ReturnType<typeof parameter.type>, ReturnType<ParameterDeclaration.Bound['type']>>>();
	expectTrue<Equals<ReturnType<Given<typeof parameter>['type']>, typeof kinds.StringKeyword>>();
	// @ts-expect-error the strict surface takes nodes, not text
	ir.parameterDeclaration({ names: ['a', 'b'], type: a });
	// @ts-expect-error the strict surface takes a node, not a config
	ir.parameterDeclaration({ type: { $type: kinds.PointerType, type: a } });
	const wide: ParameterDeclaration.Bound[] = [parameter, ir.parameterDeclaration(given)];
	void wide;
}

type OpenParameter = FoldBuilt<{ readonly names: {} | undefined; readonly type: Identifier.Bound }, TSKindId.ParameterDeclaration, FoldFacts>;

type Read = ReturnType<ParameterDeclaration.Bound['names']>;

export function aSlotStatedAsOpenReadsAsTheKindReadsIt(): void {
	type Fits<A, B> = [A] extends [B] ? true : false;
	const names: [Fits<ReturnType<OpenParameter['names']>, Read>, Fits<Read, ReturnType<OpenParameter['names']>>] = [true, true];
	const type: Equals<ReturnType<OpenParameter['type']>, ReturnType<ParameterDeclaration.Bound['type']>> = true;
	void [names, type];
}

export function nonVariadicResults(first: ParameterDeclaration.Bound, ...rest: ParameterDeclaration.Bound[]): void {
	const b = strict.build;
	const results = b.parameterList(b.parameterListElements(first, ...rest));
	b.functionDeclaration({ name: b.identifier('f'), parameters: b.parameterList(), results });
}
