/**
 * Type-level pins: a slot that hands a bare text to a kind built from text refuses the texts that kind's own slot refuses, as the kind's own slot does, so a text no build accepts is no type either.
 *
 * Compile-time only: `pnpm --filter @semmetree/java type-check`.
 */

import type * as T from '../src/types.ts';
import java from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const e = await createEngine(java);
declare const config: never;

// The slot's shadowed-text table names each text:
export const unqualifiedObjectCreationExpressionTypeArgumentsByte: NonNullable<T.UnqualifiedObjectCreationExpression['__shadowedTexts__']>["typeArguments"] = "byte";
export const unqualifiedObjectCreationExpressionTypeArgumentsShort: NonNullable<T.UnqualifiedObjectCreationExpression['__shadowedTexts__']>["typeArguments"] = "short";
export const unqualifiedObjectCreationExpressionTypeArgumentsInt: NonNullable<T.UnqualifiedObjectCreationExpression['__shadowedTexts__']>["typeArguments"] = "int";
export const unqualifiedObjectCreationExpressionTypeArgumentsLong: NonNullable<T.UnqualifiedObjectCreationExpression['__shadowedTexts__']>["typeArguments"] = "long";
export const unqualifiedObjectCreationExpressionTypeArgumentsChar: NonNullable<T.UnqualifiedObjectCreationExpression['__shadowedTexts__']>["typeArguments"] = "char";
export const unqualifiedObjectCreationExpressionTypeArgumentsFloat: NonNullable<T.UnqualifiedObjectCreationExpression['__shadowedTexts__']>["typeArguments"] = "float";
export const unqualifiedObjectCreationExpressionTypeArgumentsDouble: NonNullable<T.UnqualifiedObjectCreationExpression['__shadowedTexts__']>["typeArguments"] = "double";
export const methodReferenceTypeArgumentsByte: NonNullable<T.MethodReference['__shadowedTexts__']>["typeArguments"] = "byte";
export const methodReferenceTypeArgumentsShort: NonNullable<T.MethodReference['__shadowedTexts__']>["typeArguments"] = "short";
export const methodReferenceTypeArgumentsInt: NonNullable<T.MethodReference['__shadowedTexts__']>["typeArguments"] = "int";
export const methodReferenceTypeArgumentsLong: NonNullable<T.MethodReference['__shadowedTexts__']>["typeArguments"] = "long";
export const methodReferenceTypeArgumentsChar: NonNullable<T.MethodReference['__shadowedTexts__']>["typeArguments"] = "char";
export const methodReferenceTypeArgumentsFloat: NonNullable<T.MethodReference['__shadowedTexts__']>["typeArguments"] = "float";
export const methodReferenceTypeArgumentsDouble: NonNullable<T.MethodReference['__shadowedTexts__']>["typeArguments"] = "double";
export const explicitConstructorInvocationUnqualifiedTypeArgumentsByte: NonNullable<T.ExplicitConstructorInvocationUnqualified['__shadowedTexts__']>["typeArguments"] = "byte";
export const explicitConstructorInvocationUnqualifiedTypeArgumentsShort: NonNullable<T.ExplicitConstructorInvocationUnqualified['__shadowedTexts__']>["typeArguments"] = "short";
export const explicitConstructorInvocationUnqualifiedTypeArgumentsInt: NonNullable<T.ExplicitConstructorInvocationUnqualified['__shadowedTexts__']>["typeArguments"] = "int";
export const explicitConstructorInvocationUnqualifiedTypeArgumentsLong: NonNullable<T.ExplicitConstructorInvocationUnqualified['__shadowedTexts__']>["typeArguments"] = "long";
export const explicitConstructorInvocationUnqualifiedTypeArgumentsChar: NonNullable<T.ExplicitConstructorInvocationUnqualified['__shadowedTexts__']>["typeArguments"] = "char";
export const explicitConstructorInvocationUnqualifiedTypeArgumentsFloat: NonNullable<T.ExplicitConstructorInvocationUnqualified['__shadowedTexts__']>["typeArguments"] = "float";
export const explicitConstructorInvocationUnqualifiedTypeArgumentsDouble: NonNullable<T.ExplicitConstructorInvocationUnqualified['__shadowedTexts__']>["typeArguments"] = "double";
export const qualifiedSuperConstructorTypeArgumentsByte: NonNullable<T.QualifiedSuperConstructor['__shadowedTexts__']>["typeArguments"] = "byte";
export const qualifiedSuperConstructorTypeArgumentsShort: NonNullable<T.QualifiedSuperConstructor['__shadowedTexts__']>["typeArguments"] = "short";
export const qualifiedSuperConstructorTypeArgumentsInt: NonNullable<T.QualifiedSuperConstructor['__shadowedTexts__']>["typeArguments"] = "int";
export const qualifiedSuperConstructorTypeArgumentsLong: NonNullable<T.QualifiedSuperConstructor['__shadowedTexts__']>["typeArguments"] = "long";
export const qualifiedSuperConstructorTypeArgumentsChar: NonNullable<T.QualifiedSuperConstructor['__shadowedTexts__']>["typeArguments"] = "char";
export const qualifiedSuperConstructorTypeArgumentsFloat: NonNullable<T.QualifiedSuperConstructor['__shadowedTexts__']>["typeArguments"] = "float";
export const qualifiedSuperConstructorTypeArgumentsDouble: NonNullable<T.QualifiedSuperConstructor['__shadowedTexts__']>["typeArguments"] = "double";
export const objectCreationExpressionQualifiedTypeArgumentsByte: NonNullable<T.ObjectCreationExpressionQualified['__shadowedTexts__']>["typeArguments"] = "byte";
export const objectCreationExpressionQualifiedTypeArgumentsShort: NonNullable<T.ObjectCreationExpressionQualified['__shadowedTexts__']>["typeArguments"] = "short";
export const objectCreationExpressionQualifiedTypeArgumentsInt: NonNullable<T.ObjectCreationExpressionQualified['__shadowedTexts__']>["typeArguments"] = "int";
export const objectCreationExpressionQualifiedTypeArgumentsLong: NonNullable<T.ObjectCreationExpressionQualified['__shadowedTexts__']>["typeArguments"] = "long";
export const objectCreationExpressionQualifiedTypeArgumentsChar: NonNullable<T.ObjectCreationExpressionQualified['__shadowedTexts__']>["typeArguments"] = "char";
export const objectCreationExpressionQualifiedTypeArgumentsFloat: NonNullable<T.ObjectCreationExpressionQualified['__shadowedTexts__']>["typeArguments"] = "float";
export const objectCreationExpressionQualifiedTypeArgumentsDouble: NonNullable<T.ObjectCreationExpressionQualified['__shadowedTexts__']>["typeArguments"] = "double";
export const methodInvocationMemberTypeArgumentsByte: NonNullable<T.MethodInvocationMember['__shadowedTexts__']>["typeArguments"] = "byte";
export const methodInvocationMemberTypeArgumentsShort: NonNullable<T.MethodInvocationMember['__shadowedTexts__']>["typeArguments"] = "short";
export const methodInvocationMemberTypeArgumentsInt: NonNullable<T.MethodInvocationMember['__shadowedTexts__']>["typeArguments"] = "int";
export const methodInvocationMemberTypeArgumentsLong: NonNullable<T.MethodInvocationMember['__shadowedTexts__']>["typeArguments"] = "long";
export const methodInvocationMemberTypeArgumentsChar: NonNullable<T.MethodInvocationMember['__shadowedTexts__']>["typeArguments"] = "char";
export const methodInvocationMemberTypeArgumentsFloat: NonNullable<T.MethodInvocationMember['__shadowedTexts__']>["typeArguments"] = "float";
export const methodInvocationMemberTypeArgumentsDouble: NonNullable<T.MethodInvocationMember['__shadowedTexts__']>["typeArguments"] = "double";

export function buildersRefuseTheText(): void {
	// @ts-expect-error UnqualifiedObjectCreationExpression.typeArguments "byte"
	e.build.unqualifiedObjectCreationExpression({ ...(config as T.UnqualifiedObjectCreationExpression.LooseConfig), typeArguments: "byte" as const });
	// @ts-expect-error UnqualifiedObjectCreationExpression.typeArguments "short"
	e.build.unqualifiedObjectCreationExpression({ ...(config as T.UnqualifiedObjectCreationExpression.LooseConfig), typeArguments: "short" as const });
	// @ts-expect-error UnqualifiedObjectCreationExpression.typeArguments "int"
	e.build.unqualifiedObjectCreationExpression({ ...(config as T.UnqualifiedObjectCreationExpression.LooseConfig), typeArguments: "int" as const });
	// @ts-expect-error UnqualifiedObjectCreationExpression.typeArguments "long"
	e.build.unqualifiedObjectCreationExpression({ ...(config as T.UnqualifiedObjectCreationExpression.LooseConfig), typeArguments: "long" as const });
	// @ts-expect-error UnqualifiedObjectCreationExpression.typeArguments "char"
	e.build.unqualifiedObjectCreationExpression({ ...(config as T.UnqualifiedObjectCreationExpression.LooseConfig), typeArguments: "char" as const });
	// @ts-expect-error UnqualifiedObjectCreationExpression.typeArguments "float"
	e.build.unqualifiedObjectCreationExpression({ ...(config as T.UnqualifiedObjectCreationExpression.LooseConfig), typeArguments: "float" as const });
	// @ts-expect-error UnqualifiedObjectCreationExpression.typeArguments "double"
	e.build.unqualifiedObjectCreationExpression({ ...(config as T.UnqualifiedObjectCreationExpression.LooseConfig), typeArguments: "double" as const });
	// @ts-expect-error MethodReference.typeArguments "byte"
	e.build.methodReference({ ...(config as T.MethodReference.LooseConfig), typeArguments: "byte" as const });
	// @ts-expect-error MethodReference.typeArguments "short"
	e.build.methodReference({ ...(config as T.MethodReference.LooseConfig), typeArguments: "short" as const });
	// @ts-expect-error MethodReference.typeArguments "int"
	e.build.methodReference({ ...(config as T.MethodReference.LooseConfig), typeArguments: "int" as const });
	// @ts-expect-error MethodReference.typeArguments "long"
	e.build.methodReference({ ...(config as T.MethodReference.LooseConfig), typeArguments: "long" as const });
	// @ts-expect-error MethodReference.typeArguments "char"
	e.build.methodReference({ ...(config as T.MethodReference.LooseConfig), typeArguments: "char" as const });
	// @ts-expect-error MethodReference.typeArguments "float"
	e.build.methodReference({ ...(config as T.MethodReference.LooseConfig), typeArguments: "float" as const });
	// @ts-expect-error MethodReference.typeArguments "double"
	e.build.methodReference({ ...(config as T.MethodReference.LooseConfig), typeArguments: "double" as const });
}
