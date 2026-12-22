import type { KindRefInput } from './guards.ts';
import type { PropertySignature, TypeExpression } from './type-expression.ts';

export interface VerbatimItem {
	readonly kind: 'verbatim';
	readonly text: string;
}

export interface TypeParameter {
	readonly name: string;
	readonly constraint?: TypeExpression;
}

export interface TypeAliasItem {
	readonly kind: 'typeAlias';
	readonly name: string;
	readonly exported: boolean;
	readonly typeParameters?: readonly TypeParameter[];
	readonly type: TypeExpression;
	readonly comment?: readonly string[];
	readonly doc?: string;
}

export interface InterfaceItem {
	readonly kind: 'interface';
	readonly name: string;
	readonly exported: boolean;
	readonly extends?: readonly TypeExpression[];
	readonly members: readonly PropertySignature[];
	readonly verbatimMembers?: readonly string[];
	readonly comment?: readonly string[];
	readonly doc?: string;
}

export interface EnumMemberItem {
	readonly name: string;
	readonly value: string;
}

export interface EnumItem {
	readonly kind: 'enum';
	readonly name: string;
	readonly members: readonly EnumMemberItem[];
	readonly comment?: readonly string[];
}

export type NamespaceMember = TypeAliasItem | InterfaceItem | NamespaceItem;

export interface NamespaceItem {
	readonly kind: 'namespace';
	readonly name: string;
	readonly exported: boolean;
	readonly members: readonly NamespaceMember[];
	readonly comment?: readonly string[];
	readonly doc?: string;
}

export interface LookupTableItem {
	readonly kind: 'lookupTable';
	readonly name: string;
	readonly entries: readonly (readonly [id: number, text: string])[];
	readonly doc?: string;
	readonly comment?: readonly string[];
}

export interface KindNameCaseItem {
	readonly name: string;
	readonly ref: KindRefInput;
}

export interface KindNameReaderItem {
	readonly kind: 'kindNameReader';
	readonly name: string;
	readonly nameless: readonly number[];
	readonly cases: readonly KindNameCaseItem[];
	readonly comment?: readonly string[];
}

export type TypesItem = VerbatimItem | TypeAliasItem | InterfaceItem | EnumItem | NamespaceItem | LookupTableItem | KindNameReaderItem;

export interface TypesEmitInput {
	readonly items: readonly TypesItem[];
}
