import { expectTypeOf } from 'vitest';
import type { PortableSurface } from '@semmetree/types';
import type { ClassDeclaration, MethodDefinitionPlain, ReturnStatement, TSKindId, TypescriptAPI } from '../src/index.ts';

// What is left after a guard fails: everything the guard could not rule out by the kind alone.
declare const portable: PortableSurface<TypescriptAPI>['is'];
declare const direct: TypescriptAPI['is']['portable'];
type Node = MethodDefinitionPlain.Parsed | ClassDeclaration.Parsed;

export function aNodeMayStillBeOfTheKind(node: Node, same: Node) {
	if (!portable.declaration.member.method.private(node)) {
		expectTypeOf(node).toEqualTypeOf<Node>();
		// @ts-expect-error a method that isn't private is still possible
		const other: ClassDeclaration.Parsed = node;
		return other;
	}
	expectTypeOf(node).toExtend<MethodDefinitionPlain.Parsed>();
	expectTypeOf(node.$type).toExtend<TSKindId.MethodDefinitionPlain>();
	if (!direct.declaration.member.method.private(same)) expectTypeOf(same).toEqualTypeOf<Node>();
	return undefined;
}

export function aKindIdMayStillBeTheKinds(kind: TSKindId.MethodDefinitionPlain | TSKindId.ClassDeclaration) {
	if (!direct.declaration.member.method.private(kind)) expectTypeOf(kind).toEqualTypeOf<TSKindId.MethodDefinitionPlain | TSKindId.ClassDeclaration>();
}

export function theSameGuardAgainRulesItOut(node: Node) {
	if (!direct.declaration.member.method.private(node)) return;
	if (!direct.declaration.member.method.private(node)) expectTypeOf(node).toBeNever();
	if (!direct.declaration.member.method.static(node)) expectTypeOf(node).toExtend<MethodDefinitionPlain.Parsed>();
	else if (direct.declaration.member.method.private(node)) expectTypeOf(node).toExtend<MethodDefinitionPlain.Parsed>();
}

export function aGuardTheKindAloneDecidesRulesItOut(node: ReturnStatement.Parsed | ClassDeclaration.Parsed) {
	if (!direct.statement.return(node)) expectTypeOf(node).toEqualTypeOf<ClassDeclaration.Parsed>();
	if (!portable.statement.return(node)) expectTypeOf(node).toEqualTypeOf<ClassDeclaration.Parsed>();
}
