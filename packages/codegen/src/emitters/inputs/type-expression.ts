export type PredefinedTypeName = 'string' | 'number' | 'bigint' | 'boolean' | 'never' | 'undefined' | 'unknown';

export type TypeExpression =
	| { readonly kind: 'predefinedType'; readonly name: PredefinedTypeName }
	| { readonly kind: 'typeIdentifier'; readonly name: string }
	| { readonly kind: 'qualifiedIdentifier'; readonly qualifier: string; readonly name: string }
	| { readonly kind: 'genericType'; readonly name: string; readonly typeArguments: readonly [TypeExpression, ...TypeExpression[]] }
	| { readonly kind: 'literalType'; readonly value: string | number | boolean }
	| { readonly kind: 'unionType'; readonly members: readonly [TypeExpression, TypeExpression, ...TypeExpression[]] }
	| { readonly kind: 'intersectionType'; readonly members: readonly [TypeExpression, TypeExpression, ...TypeExpression[]] }
	| { readonly kind: 'objectType'; readonly members: readonly PropertySignature[] }
	| { readonly kind: 'verbatimType'; readonly text: string };

export type ComputedKey = Extract<TypeExpression, { readonly kind: 'qualifiedIdentifier' | 'literalType' }>;

export type PropertyName = string | { readonly kind: 'stringPropertyName'; readonly value: string } | { readonly kind: 'computedPropertyName'; readonly key: ComputedKey };

export interface PropertySignature {
	readonly name: PropertyName;
	readonly type: TypeExpression;
	readonly readonly?: boolean;
	readonly optional?: boolean;
}
