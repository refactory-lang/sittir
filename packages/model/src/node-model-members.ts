import type { PortableMountCall } from './portable-table.ts';

export interface Seat {
	readonly kind: string;
	readonly shape: 'arm' | 'flatten' | 'elements' | 'tuple' | 'forwarded';
	readonly mount?: string;
	readonly seated?: true;
	readonly call?: PortableMountCall;
	readonly nested?: Readonly<Record<string, PortableMountCall>>;
	readonly always?: true;
}

export type ClassifiedFactoryShape = 'config' | 'spread' | 'text' | 'constant' | 'nullary' | 'direct' | 'elements' | 'forwarded';

export type FactoryShape = ClassifiedFactoryShape;

export interface PolymorphVariantDescriptor {
	readonly definedBy: 'enrich' | 'override';
	readonly childKind: Readonly<Record<string, string>>;
	readonly helperKind?: Readonly<Record<string, string>>;
	readonly helperChildKind?: Readonly<Record<string, readonly string[]>>;
}

export type PolymorphVariantMap = Readonly<Record<string, PolymorphVariantDescriptor>>;

export interface SpelledTriviaForm {
	readonly kind: string;
	readonly opens: readonly string[];
	readonly closes: readonly string[];
}

export type SpelledTriviaTable = { readonly forms: readonly SpelledTriviaForm[] } | { readonly reason: string };

export interface UnresolvedRef {
	readonly kind: 'unresolved-ref';
	readonly name: string;
}

export type FieldStorageKind = 'verbatim' | 'boolean' | 'count' | 'kindEnum' | 'mixedEnum';

export type ModelType =
	| 'envelope'
	| 'branch'
	| 'polymorph'
	| 'supertypeEnvelope'
	| 'supertype'
	| 'enum'
	| 'keyword'
	| 'punctuation'
	| 'pattern'
	| 'lexedPattern'
	| 'list'
	| 'alias';

export interface SlotChain {
	readonly storage: readonly string[];
	readonly slots: readonly string[];
	readonly list?: true;
}

export interface FullFormAffix {
	readonly texts: readonly string[];
	readonly slot?: string;
	readonly decided?: boolean;
	readonly followedBy?: string;
}

export interface FullForm {
	readonly open: FullFormAffix;
	readonly close: FullFormAffix;
}

export type DelimiterFacetRole = 'input' | 'preferred' | 'run' | 'mirror' | 'content';

export interface DelimiterArm {
	readonly text: string;
	readonly singleLine: boolean;
}

export interface DelimiterFacets {
	readonly open: string;
	readonly close: string;
	readonly arms: readonly DelimiterArm[];
	readonly run?: string;
	readonly maxRun?: number;
	readonly closeLead: string;
	readonly escape?: string;
}

export interface DisplayUnionMember {
	readonly storage: string;
	readonly literal: boolean;
}

export type DisplayUnions = ReadonlyMap<string, readonly DisplayUnionMember[]>;

export type ListDelimiter = 'mandatory' | 'optional' | 'none';

export interface EnumMember {
	readonly kind: string;
	readonly text: string;
}

export interface FlagTokens {
	readonly anon: readonly string[];
	readonly named: readonly string[];
}
