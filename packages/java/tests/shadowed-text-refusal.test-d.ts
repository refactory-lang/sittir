/**
 * Type-level pins: a slot that hands a bare text to a kind built from text refuses the texts that kind's own slot refuses, as the kind's own slot does, so a text no build accepts is no type either.
 *
 * Compile-time only: `pnpm --filter @sittir/java type-check`.
 */

import type * as T from '../src/types.ts';
import java from '../src/index.ts';
import { createEngine } from '@sittir/common';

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
export const explicitConstructorInvocationArm1TypeArgumentsByte: NonNullable<T.ExplicitConstructorInvocationArm1['__shadowedTexts__']>["typeArguments"] = "byte";
export const explicitConstructorInvocationArm1TypeArgumentsShort: NonNullable<T.ExplicitConstructorInvocationArm1['__shadowedTexts__']>["typeArguments"] = "short";
export const explicitConstructorInvocationArm1TypeArgumentsInt: NonNullable<T.ExplicitConstructorInvocationArm1['__shadowedTexts__']>["typeArguments"] = "int";
export const explicitConstructorInvocationArm1TypeArgumentsLong: NonNullable<T.ExplicitConstructorInvocationArm1['__shadowedTexts__']>["typeArguments"] = "long";
export const explicitConstructorInvocationArm1TypeArgumentsChar: NonNullable<T.ExplicitConstructorInvocationArm1['__shadowedTexts__']>["typeArguments"] = "char";
export const explicitConstructorInvocationArm1TypeArgumentsFloat: NonNullable<T.ExplicitConstructorInvocationArm1['__shadowedTexts__']>["typeArguments"] = "float";
export const explicitConstructorInvocationArm1TypeArgumentsDouble: NonNullable<T.ExplicitConstructorInvocationArm1['__shadowedTexts__']>["typeArguments"] = "double";
export const explicitConstructorInvocationArm2TypeArgumentsByte: NonNullable<T.ExplicitConstructorInvocationArm2['__shadowedTexts__']>["typeArguments"] = "byte";
export const explicitConstructorInvocationArm2TypeArgumentsShort: NonNullable<T.ExplicitConstructorInvocationArm2['__shadowedTexts__']>["typeArguments"] = "short";
export const explicitConstructorInvocationArm2TypeArgumentsInt: NonNullable<T.ExplicitConstructorInvocationArm2['__shadowedTexts__']>["typeArguments"] = "int";
export const explicitConstructorInvocationArm2TypeArgumentsLong: NonNullable<T.ExplicitConstructorInvocationArm2['__shadowedTexts__']>["typeArguments"] = "long";
export const explicitConstructorInvocationArm2TypeArgumentsChar: NonNullable<T.ExplicitConstructorInvocationArm2['__shadowedTexts__']>["typeArguments"] = "char";
export const explicitConstructorInvocationArm2TypeArgumentsFloat: NonNullable<T.ExplicitConstructorInvocationArm2['__shadowedTexts__']>["typeArguments"] = "float";
export const explicitConstructorInvocationArm2TypeArgumentsDouble: NonNullable<T.ExplicitConstructorInvocationArm2['__shadowedTexts__']>["typeArguments"] = "double";
export const objectCreationExpressionArmTypeArgumentsByte: NonNullable<T.ObjectCreationExpressionArm['__shadowedTexts__']>["typeArguments"] = "byte";
export const objectCreationExpressionArmTypeArgumentsShort: NonNullable<T.ObjectCreationExpressionArm['__shadowedTexts__']>["typeArguments"] = "short";
export const objectCreationExpressionArmTypeArgumentsInt: NonNullable<T.ObjectCreationExpressionArm['__shadowedTexts__']>["typeArguments"] = "int";
export const objectCreationExpressionArmTypeArgumentsLong: NonNullable<T.ObjectCreationExpressionArm['__shadowedTexts__']>["typeArguments"] = "long";
export const objectCreationExpressionArmTypeArgumentsChar: NonNullable<T.ObjectCreationExpressionArm['__shadowedTexts__']>["typeArguments"] = "char";
export const objectCreationExpressionArmTypeArgumentsFloat: NonNullable<T.ObjectCreationExpressionArm['__shadowedTexts__']>["typeArguments"] = "float";
export const objectCreationExpressionArmTypeArgumentsDouble: NonNullable<T.ObjectCreationExpressionArm['__shadowedTexts__']>["typeArguments"] = "double";
export const methodInvocationArmTypeArgumentsByte: NonNullable<T.MethodInvocationArm['__shadowedTexts__']>["typeArguments"] = "byte";
export const methodInvocationArmTypeArgumentsShort: NonNullable<T.MethodInvocationArm['__shadowedTexts__']>["typeArguments"] = "short";
export const methodInvocationArmTypeArgumentsInt: NonNullable<T.MethodInvocationArm['__shadowedTexts__']>["typeArguments"] = "int";
export const methodInvocationArmTypeArgumentsLong: NonNullable<T.MethodInvocationArm['__shadowedTexts__']>["typeArguments"] = "long";
export const methodInvocationArmTypeArgumentsChar: NonNullable<T.MethodInvocationArm['__shadowedTexts__']>["typeArguments"] = "char";
export const methodInvocationArmTypeArgumentsFloat: NonNullable<T.MethodInvocationArm['__shadowedTexts__']>["typeArguments"] = "float";
export const methodInvocationArmTypeArgumentsDouble: NonNullable<T.MethodInvocationArm['__shadowedTexts__']>["typeArguments"] = "double";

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
