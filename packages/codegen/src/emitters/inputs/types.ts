import type { TypeExpression } from './type-expression.ts';

export interface VerbatimItem {
	readonly kind: 'verbatim';
	readonly text: string;
}

export interface TypeAliasItem {
	readonly kind: 'typeAlias';
	readonly name: string;
	readonly exported: boolean;
	readonly type: TypeExpression;
	readonly comment?: readonly string[];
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

export interface NamespaceItem {
	readonly kind: 'namespace';
	readonly name: string;
	readonly members: readonly TypeAliasItem[];
	readonly comment?: readonly string[];
}

export type TypesItem = VerbatimItem | TypeAliasItem | EnumItem | NamespaceItem;

export interface TypesEmitInput {
	readonly items: readonly TypesItem[];
}
