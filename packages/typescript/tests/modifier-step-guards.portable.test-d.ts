import { expectTypeOf } from 'vitest';
import type { PortableSurface } from '@semmetree/types';
import type { ClassDeclaration, MethodDefinitionPlain, TypescriptAPI } from '../src/index.ts';
import type { TypeScriptMap } from '../src/portable/map.ts';
import type * as V from '@semmetree/types/vocabulary';

// A kind's guard has the kind's modifiers as steps, in any order, and one that fails doesn't rule out the kind.
declare const portable: PortableSurface<TypescriptAPI>['is'];
declare const direct: TypescriptAPI['is']['portable'];
const { method } = portable.declaration.member;
type Plain = V.Read<TypeScriptMap, 'declaration.member.method'>;
type StaticPrivate = V.Read<TypeScriptMap, 'declaration.member.method.static.private'>;
type Method = Plain | StaticPrivate;
type Node = MethodDefinitionPlain.Parsed | ClassDeclaration.Parsed;

export function aFailedStepKeepsTheKind(structure: Method, node: Node, same: Node) {
	if (!method.async(structure)) expectTypeOf(structure).toEqualTypeOf<Method>();
	if (!method.async.private(structure)) expectTypeOf(structure).toEqualTypeOf<Method>();
	if (!method.async(node)) expectTypeOf(node).toEqualTypeOf<Node>();
	else expectTypeOf(node).toExtend<MethodDefinitionPlain.Parsed>();
	if (!direct.declaration.member.method.private.async(same)) expectTypeOf(same).toEqualTypeOf<Node>();
	else expectTypeOf(same).toExtend<MethodDefinitionPlain.Parsed>();
}

export function oneModifierSaysNothingOfAnother(structure: Method, node: Node) {
	if (method.async(structure)) {
		expectTypeOf(structure.$modifiers.includes('override')).toEqualTypeOf<boolean>();
		if (!method.override(structure)) expectTypeOf(structure).toExtend<Method>();
		if (!method.async(structure)) expectTypeOf(structure).toBeNever();
	} else if (method.override(structure)) expectTypeOf(structure).toExtend<Method>();
	else expectTypeOf(structure).toEqualTypeOf<Method>();
	if (method.async(node)) {
		if (!method.override(node)) expectTypeOf(node).toExtend<MethodDefinitionPlain.Parsed>();
		if (!method.async(node)) expectTypeOf(node).toBeNever();
	} else if (method.override(node)) expectTypeOf(node).toExtend<MethodDefinitionPlain.Parsed>();
}

export function aStepForAValueNamesItsPath(one: Method, other: Method) {
	if (method.private.static.async(one)) expectTypeOf(one.$path).toEqualTypeOf<'declaration.member.method.static.private'>();
	if (method.async.static.private(other)) expectTypeOf(other.$path).toEqualTypeOf<'declaration.member.method.static.private'>();
	else expectTypeOf(other).toEqualTypeOf<Method>();
}

// @ts-expect-error async is asked for
void method.async.override.async;
// @ts-expect-error one access level, also with steps between
void method.private.static.async.public;
// @ts-expect-error a kind keeps its place in the path
void method.async.signature;
// @ts-expect-error a kind beneath has modifiers of its own
void portable.declaration.member.method.signature.abstract.static;
// @ts-expect-error a definite accessor is no static one, in either order
void portable.declaration.member.property.static.definite;
// @ts-expect-error
void portable.declaration.member.property.definite.static;
void portable.declaration.member.property.override.definite.private;
// @ts-expect-error a private name is never abstract
void portable.declaration.member.field.abstract.private_name;
