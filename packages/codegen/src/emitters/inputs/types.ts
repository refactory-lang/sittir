import type { KindRefInput } from './guards.ts';
import type { PropertySignature, TypeExpression } from './type-expression.ts';
import type { ValueExpression } from './value-expression.ts';

export interface ImportSpecifierInput {
	readonly name: string;
	readonly local?: string;
	readonly typeOnly?: boolean;
}

export interface ImportItem {
	readonly kind: 'import';
	readonly source: string;
	readonly typeOnly: boolean;
	readonly specifiers: readonly [ImportSpecifierInput, ...ImportSpecifierInput[]];
	readonly reexport?: boolean;
}

export interface NamespaceImportItem {
	readonly kind: 'namespaceImport';
	readonly source: string;
	readonly name: string;
	readonly typeOnly: boolean;
}

export interface ExportStarItem {
	readonly kind: 'exportStar';
	readonly source: string;
}

export interface TypeParameter {
	readonly name: string;
	readonly constraint?: TypeExpression;
	readonly const?: boolean;
	readonly default?: TypeExpression;
}

export interface SignatureParameter {
	readonly name: string;
	readonly type: TypeExpression;
	readonly optional?: boolean;
	readonly rest?: boolean;
}

export interface SignatureInput {
	readonly typeParameters?: readonly TypeParameter[];
	readonly parameters: readonly SignatureParameter[];
	readonly returnType: TypeExpression;
}

export interface FunctionItem {
	readonly kind: 'function';
	readonly name: string;
	readonly writer: string;
	readonly exported?: false;
	readonly overloads: readonly SignatureInput[];
	readonly implementation: SignatureInput;
	readonly body: readonly string[];
	readonly comment?: readonly string[];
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
	readonly typeParameters?: readonly TypeParameter[];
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

export interface ExportTypesItem {
	readonly kind: 'exportTypes';
	readonly names: readonly [string, ...string[]];
}

export interface ExportFromItem {
	readonly kind: 'exportFrom';
	readonly source: string;
	readonly specifiers: readonly [ImportSpecifierInput, ...ImportSpecifierInput[]];
}

export type ModuleImport = ImportItem | NamespaceImportItem | ExportStarItem | ExportTypesItem | ExportFromItem;

export interface ConstantItem {
	readonly kind: 'constant';
	readonly name: string;
	readonly exported: boolean;
	readonly type: TypeExpression;
	readonly value: ValueExpression;
	readonly comment?: readonly string[];
}

export interface BuilderNamespaceDecl {
	readonly name: string;
	readonly type: TypeExpression;
	readonly value: ValueExpression;
}

export interface BuilderNamespaceItem {
	readonly kind: 'builderNamespace';
	readonly name: string;
	readonly interface: string;
	readonly decls: readonly BuilderNamespaceDecl[];
	readonly returns: ValueExpression;
	readonly comment?: readonly string[];
}

export interface TextBlockItem {
	readonly kind: 'text';
	readonly site: string;
	readonly text: string;
}

export type TypesItem = ModuleImport | TextBlockItem | TypeAliasItem | InterfaceItem | EnumItem | NamespaceItem | LookupTableItem | KindNameReaderItem | BuilderNamespaceItem | ConstantItem | FunctionItem;

export interface TypesEmitInput {
	readonly items: readonly TypesItem[];
}
