/**
 * Type-level pins for the embedded field's copy of `pointer_type`, a fold into
 * `pointer_type`: the field takes a pointer only to a type name, and
 * `pointerType` returns the exact type of its input.
 *
 * Compile-time only: `pnpm --filter @sittir/go type-check`.
 */

import go from '../src/index.ts';
import type { FieldDeclarationArm, PointerType } from '../src/types.ts';
import { createEngine } from '@sittir/common';

const engine = await createEngine(go);

export function anEmbeddedFieldTakesAPointerToATypeName(): void {
	const ir = engine.build;
	ir.fieldDeclarationArm(ir.pointerType(ir.identifier('T')));
	ir.fieldDeclarationArm(ir.pointerType(ir.qualifiedType({ package: 'p', name: 'T' })));
	// @ts-expect-error a pointer to a slice is no embedded field
	ir.fieldDeclarationArm(ir.pointerType(ir.sliceType(ir.identifier('int'))));
	ir.pointerType(ir.sliceType(ir.identifier('int')));
}

export function aConfigForAnEmbeddedPointerPointsAtATypeName(): void {
	const { fieldDeclaration, fieldDeclarationArm, identifier, sliceType, parameterDeclaration } = engine.build;
	const { PointerType: $type, SliceType, QualifiedType } = engine.kinds;
	fieldDeclaration({ fieldDeclarationArm: { $type, type: 'T' } });
	fieldDeclaration({ fieldDeclarationArm: { $type, type: identifier('T') } });
	fieldDeclaration({ fieldDeclarationArm: { $type, type: { $type: QualifiedType, package: 'p', name: 'T' } } });
	// @ts-expect-error a pointer to a slice is no embedded field
	fieldDeclaration({ fieldDeclarationArm: { $type, type: { $type: SliceType, element: 'T' } } });
	// @ts-expect-error a pointer to a slice is no embedded field
	fieldDeclaration({ fieldDeclarationArm: { $type, type: sliceType(identifier('T')) } });
	fieldDeclarationArm({ $type, type: 'T' });
	// @ts-expect-error a pointer to a slice is no embedded field
	fieldDeclarationArm({ $type, type: { $type: SliceType, element: 'T' } });
	parameterDeclaration({ names: ['a'], type: { $type, type: { $type: SliceType, element: 'T' } } });
}

export function aReadEmbeddedFieldBuildsBackInPlace(): void {
	const [arm] = [...engine.parse('package p\n\ntype S struct {\n\t*T\n}\n').$query().$descendants.ofType(engine.kinds.FieldDeclarationArm)];
	engine.build.fieldDeclarationArm(arm!.type());
}

type HeldPointer<T> = Extract<T, { readonly $type: PointerType['$type'] }>;

export function aSetterOnAnEmbeddedPointerKeepsWhatItIsGiven(
	built: HeldPointer<ReturnType<FieldDeclarationArm.Bound['type']>>,
	parsed: HeldPointer<ReturnType<FieldDeclarationArm.Parsed['type']>>
): void {
	const ir = engine.build;
	const name = ir.identifier('U');
	const slice = ir.sliceType(ir.identifier('int'));
	const free = ir.pointerType(slice);
	ir.fieldDeclarationArm(built.$with.type(name));
	ir.fieldDeclarationArm(parsed.$with.type(name));
	ir.fieldDeclarationArm(free.$with.type(name));
	ir.fieldDeclarationArm(built.$with.type(slice).$with.type(name));
	ir.fieldDeclarationArm(parsed.$with.type(slice).$with.type(name));
	ir.sliceType(built.$with.type(slice));
	// @ts-expect-error a built embedded pointer, set to a slice
	ir.fieldDeclarationArm(built.$with.type(slice));
	// @ts-expect-error a parsed embedded pointer, set to a slice
	ir.fieldDeclarationArm(parsed.$with.type(slice));
	// @ts-expect-error a pointer of its own, set to a slice
	ir.fieldDeclarationArm(free.$with.type(slice));
	// @ts-expect-error the last set counts
	ir.fieldDeclarationArm(built.$with.type(name).$with.type(slice));
	// @ts-expect-error a string is no type
	built.$with.type('x');
	const wide: PointerType.Bound[] = [built, free, free.$with.type(name)];
	void wide;
}
