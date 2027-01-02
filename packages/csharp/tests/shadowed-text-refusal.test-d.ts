/**
 * Type-level pins: a slot that hands a bare text to a kind built from text refuses the texts that kind's own slot refuses, as the kind's own slot does, so a text no build accepts is no type either.
 *
 * Compile-time only: `pnpm --filter @semmetree/csharp type-check`.
 */

import type * as T from '../src/types.ts';

// The slot's shadowed-text table names each text:
export const attributeAttributeArgumentListTrue: NonNullable<T.Attribute['__shadowedTexts__']>["attributeArgumentList"] = "true";
export const attributeAttributeArgumentListFalse: NonNullable<T.Attribute['__shadowedTexts__']>["attributeArgumentList"] = "false";
export const primaryConstructorBaseTypeArgumentListTrue: NonNullable<T.PrimaryConstructorBaseType['__shadowedTexts__']>["argumentList"] = "true";
export const primaryConstructorBaseTypeArgumentListFalse: NonNullable<T.PrimaryConstructorBaseType['__shadowedTexts__']>["argumentList"] = "false";
export const objectCreationExpressionArgumentsTrue: NonNullable<T.ObjectCreationExpression['__shadowedTexts__']>["arguments"] = "true";
export const objectCreationExpressionArgumentsFalse: NonNullable<T.ObjectCreationExpression['__shadowedTexts__']>["arguments"] = "false";
