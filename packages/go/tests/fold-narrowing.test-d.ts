/**
 * Type-level pins for the embedded field's copy of `pointer_type`, a fold into
 * `pointer_type`: the field takes a pointer only to a type name, and
 * `pointerType` returns the exact type of its input.
 *
 * Compile-time only: `pnpm --filter @sittir/go type-check`.
 */

import go from '../src/index.ts';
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

export function aReadEmbeddedFieldBuildsBackInPlace(): void {
	const [arm] = [...engine.parse('package p\n\ntype S struct {\n\t*T\n}\n').$query().$descendants.ofType(engine.kinds.FieldDeclarationArm)];
	engine.build.fieldDeclarationArm(arm!.type());
}
