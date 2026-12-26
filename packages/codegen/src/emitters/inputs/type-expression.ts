export type PredefinedTypeName = 'string' | 'number' | 'bigint' | 'boolean' | 'never' | 'undefined' | 'unknown' | 'object';

export type TypeExpression =
	| { readonly kind: 'predefinedType'; readonly name: PredefinedTypeName }
	| { readonly kind: 'typeIdentifier'; readonly name: string }
	| { readonly kind: 'qualifiedIdentifier'; readonly qualifier: string; readonly name: string }
	| { readonly kind: 'genericType'; readonly name: string; readonly typeArguments: readonly [TypeExpression, ...TypeExpression[]] }
	| { readonly kind: 'literalType'; readonly value: string | number | boolean | null }
	| { readonly kind: 'unionType'; readonly members: readonly [TypeExpression, TypeExpression, ...TypeExpression[]] }
	| { readonly kind: 'intersectionType'; readonly members: readonly [TypeExpression, TypeExpression, ...TypeExpression[]] }
	| { readonly kind: 'objectType'; readonly members: readonly PropertySignature[]; readonly index?: IndexSignature }
	| { readonly kind: 'parenthesizedType'; readonly type: TypeExpression }
	| { readonly kind: 'lookupType'; readonly type: TypeExpression; readonly indexType: TypeExpression }
	| { readonly kind: 'functionType'; readonly parameters?: readonly FunctionParameter[]; readonly returnType: TypeExpression }
	| { readonly kind: 'arrayType'; readonly element: TypeExpression }
	| { readonly kind: 'tupleType'; readonly elements: readonly TypeExpression[] }
	| { readonly kind: 'restType'; readonly type: TypeExpression }
	| { readonly kind: 'tupleParameter'; readonly name: string; readonly type: TypeExpression; readonly optional?: boolean; readonly rest?: boolean }
	| { readonly kind: 'readonlyType'; readonly type: TypeExpression }
	| { readonly kind: 'keyofType'; readonly type: TypeExpression }
	| { readonly kind: 'typeofType'; readonly name: string }
	| { readonly kind: 'verbatimType'; readonly text: string };

export type ComputedKey = Extract<TypeExpression, { readonly kind: 'qualifiedIdentifier' | 'literalType' }>;

export type PropertyName = string | { readonly kind: 'stringPropertyName'; readonly value: string } | { readonly kind: 'computedPropertyName'; readonly key: ComputedKey };

export interface FunctionParameter {
	readonly name: string;
	readonly type: TypeExpression;
}

export interface IndexSignature {
	readonly name: string;
	readonly indexType: TypeExpression;
	readonly type: TypeExpression;
	readonly readonly?: boolean;
}

export interface PropertySignature {
	readonly name: PropertyName;
	readonly type: TypeExpression;
	readonly write?: TypeExpression;
	readonly readonly?: boolean;
	readonly optional?: boolean;
}
