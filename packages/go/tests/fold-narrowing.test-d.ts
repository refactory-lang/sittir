/**
 * Type-level pins for the embedded field's copy of `pointer_type`, a fold into
 * `pointer_type`: the field takes a pointer only to a type name, and
 * `pointerType` returns the exact type of its input.
 *
 * Compile-time only: `pnpm --filter @sittir/go type-check`.
 */

import go from '../src/index.ts';
import type { FieldDeclarationEmbedded, Identifier, PointerType, SliceType as SliceTypeNode } from '../src/types.ts';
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

export function aPointerGivenAsAConfigReadsAsTheNodeItBuilds(): void {
	const ir = engine.build;
	const { PointerType: $type, SliceType } = engine.kinds;
	const own = ir.pointerType({ $type, type: 'T' });
	expectTrue<Equals<ReturnType<typeof own.type>, Identifier.Bound>>();
	ir.fieldDeclaration.embedded({ type: own });
	const deep = ir.pointerType({ type: { $type, type: { $type, type: 'T' } } });
	expectTrue<Equals<ReturnType<ReturnType<ReturnType<typeof deep.type>['type']>['type']>, Identifier.Bound>>();
	const slice = ir.pointerType({ $type: SliceType, element: 'T' });
	expectTrue<Equals<ReturnType<typeof slice.type>, SliceTypeNode.Bound>>();
	// @ts-expect-error a pointer to a slice is no embedded field
	ir.fieldDeclaration.embedded({ type: slice });
	const wide: PointerType.Bound[] = [own, deep, slice];
	void wide;
}

export function aStrictPointerReadsTheNodeItIsGiven(): void {
	const ir = strict.build;
	const { PointerType: $type } = strict.kinds;
	const name = ir.identifier('T');
	const deep = ir.pointerType(ir.pointerType(ir.pointerType(name)));
	expectTrue<Equals<ReturnType<ReturnType<ReturnType<typeof deep.type>['type']>['type']>, Identifier.Bound>>();
	// @ts-expect-error the strict surface takes the value, not a config of its own kind
	ir.pointerType({ $type, type: name });
}

export function anyInputABuilderTakesBuildsItsKind(input: PointerType.Loose, strictArgs: PointerType.BuildArgs): void {
	const wide: PointerType.Bound[] = [engine.build.pointerType(input), strict.build.pointerType(...strictArgs)];
	void wide;
}

export function aValueTypedAnyPassesInAnyPlace(unchecked: any): void {
	engine.build.fieldDeclaration.embedded({ type: engine.build.pointerType({ type: unchecked }) });
	engine.build.fieldDeclaration.embedded({ type: engine.build.pointerType(unchecked) });
	strict.build.fieldDeclaration.embedded({ type: strict.build.pointerType(unchecked) });
}
