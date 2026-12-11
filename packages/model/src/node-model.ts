import type {
	DisplayUnions,
	EnumMember,
	FactoryShape,
	FieldStorageKind,
	FlagTokens,
	FullForm,
	ListDelimiter,
	ModelType,
	PolymorphVariantMap,
	Seat,
	SlotChain,
	SpelledTriviaTable,
	UnresolvedRef
} from './node-model-members.ts';
import type { DelimiterFacetRole } from './node-model-members.ts';

export interface NodeReference {
	readonly kind: string;
}

export interface SlotReference {
	readonly name: string;
}

export interface ValueReference {
	readonly node: NodeReference | UnresolvedRef;
}

export interface StorageKind {
	readonly kind: FieldStorageKind;
}

export interface DelimiterPreferenceShape {
	readonly open: SlotReference;
	readonly token: NodeReference;
	readonly facet: SlotReference;
}

type Scalar = string | number | boolean | null | undefined;

type WrittenValue<T> = T extends Scalar
	? T
	: T extends RegExp
		? string
		: T extends UnresolvedRef
			? T['name']
			: T extends ReadonlySet<infer U>
				? WrittenValue<U>[]
				: T extends ReadonlyMap<string, infer V>
					? V extends { readonly kind: string }
						? Written<V>[]
						: { [key: string]: WrittenValue<V> }
					: T extends readonly (infer U)[]
						? WrittenValue<U>[]
						: [keyof T] extends [never]
							? T
							: [keyof T] extends ['kind']
								? T extends { readonly kind: infer K }
									? K
									: never
								: [keyof T] extends ['name']
									? T extends { readonly name: infer N }
										? N
										: never
									: [keyof T] extends ['node']
										? T extends { readonly node: infer N }
											? WrittenValue<N>
											: never
										: T extends object
											? Written<T>
											: T;

type WrittenMember<T> = undefined extends T ? WrittenValue<Exclude<T, undefined | false>> : WrittenValue<T>;

export type Written<S> = S extends unknown ? { [K in keyof S]: WrittenMember<S[K]> } : never;

export interface NodeMapShape {
	readonly name: string;
	readonly root: string | null;
	readonly polymorphVariants: PolymorphVariantMap;
	readonly fieldAliasMap: Readonly<Record<string, Readonly<Record<string, string>>>>;
	readonly displayUnions: DisplayUnions;
	readonly spelledTrivia: SpelledTriviaTable | null;
	readonly fixedNameLiterals: Readonly<Record<string, readonly string[]>>;
	readonly reservedWordsets: Readonly<Record<string, readonly string[]>>;
	readonly relaxedKeywords: Readonly<Record<string, readonly string[]>>;
	readonly nodes: ReadonlyMap<string, NodeEntryShape>;
}

export interface ValueShape {
	readonly multiplicity: string;
	readonly name?: string;
	readonly parseKind?: UnresolvedRef;
	readonly value?: string;
	readonly canonical?: string;
	readonly readOnly?: true;
	readonly seat?: Seat;
	readonly default?: true;
	readonly relaxedKeywords?: readonly string[];
	readonly reservedWordsets?: readonly string[];
}

export interface SlotShape {
	readonly name: string;
	readonly propertyName: string;
	readonly required: boolean;
	readonly multiple: boolean;
	readonly nonEmpty: boolean;
	readonly storageInfo?: StorageKind;
	readonly registeredOption?: 'spelling' | 'choice';
	readonly valueSource?: boolean;
	readonly blank?: boolean;
	readonly optionDefaultArm?: string | number;
	readonly delimiterRole?: DelimiterFacetRole;
	readonly values: readonly ValueShape[];
	readonly chain?: SlotChain;
	readonly spellings?: Readonly<Record<string, string>>;
}

export interface NodeShape {
	readonly kind: string;
	readonly modelType: Exclude<ModelType, 'alias'>;
	readonly typeName: string;
	readonly irKey?: string;
	readonly exported: boolean;
	readonly builderPath?: readonly string[];
	readonly builderPathAlternates?: readonly (readonly string[])[];
	readonly seated?: boolean;
	readonly unit?: boolean;
	readonly layout?: boolean;
	readonly anon?: boolean;
	readonly renamedFrom?: string;
	readonly splitFrom?: string;
	readonly foldedKinds?: readonly NodeReference[];
	readonly kindId?: number;
	readonly variantOf?: string;
	readonly factoryShape?: FactoryShape;
	readonly forwardsTo?: string;
	readonly forwardsArguments?: boolean;
	readonly factoryFields?: readonly string[];
	readonly bareAccepts?: ReadonlySet<string>;
	readonly textLeavesThrough?: readonly string[];
	readonly shownAs?: readonly string[];
	readonly leaf: boolean;
}

export interface CompoundShape extends NodeShape {
	readonly modelType: 'branch' | 'lexedPattern' | 'envelope' | 'polymorph' | 'supertypeEnvelope';
	readonly slots: readonly SlotShape[];
	readonly fullForm?: FullForm;
	readonly interiorPart?: string;
	readonly delimiterOf?: string;
	readonly spelledFields?: Readonly<Record<string, string>>;
	readonly delimiterPreference?: DelimiterPreferenceShape;
	readonly templateLayout?: unknown;
	readonly flagTokens?: FlagTokens;
	readonly slotDefaults?: Readonly<Record<string, string>>;
}

export interface PatternShape extends NodeShape {
	readonly modelType: 'pattern';
	readonly pattern?: string;
	readonly leafPattern?: string;
	readonly fixedLiteralText?: string;
}

export interface KeywordShape extends NodeShape {
	readonly modelType: 'keyword';
	readonly text: string;
}

export interface PunctuationShape extends NodeShape {
	readonly modelType: 'punctuation';
	readonly text: string;
	readonly unbuildable?: boolean;
}

export interface EnumShape extends NodeShape {
	readonly modelType: 'enum';
	readonly members: readonly EnumMember[];
}

export interface SupertypeShape extends NodeShape {
	readonly modelType: 'supertype';
	readonly subtypes: readonly ValueReference[];
	readonly defaultVariantSubtype?: ValueReference;
}

export interface ListShape extends NodeShape {
	readonly modelType: 'list';
	readonly slots: readonly SlotShape[];
	readonly nonEmpty: boolean;
	readonly leadingDelimiter: ListDelimiter;
	readonly trailingDelimiter: ListDelimiter;
	readonly singleElementNeedsTrailing?: boolean;
	readonly defaultDelimiter: string;
	readonly separator?: string;
	readonly separatorCandidateKindNames?: readonly string[];
	readonly elementKinds: readonly string[];
	readonly elementSeats?: readonly Seat[];
	readonly templateLayout?: unknown;
	readonly flagTokens?: FlagTokens;
	readonly slotDefaults?: Readonly<Record<string, string>>;
}

export interface AliasShape {
	readonly kind: string;
	readonly modelType: 'alias';
	readonly typeName: string;
	readonly irKey?: string;
	readonly exported: boolean;
	readonly builderPath?: readonly string[];
	readonly builderPathAlternates?: readonly (readonly string[])[];
	readonly seated?: boolean;
	readonly renamedFrom?: string;
	readonly splitFrom?: string;
	readonly variantOf?: string;
	readonly storageNode: NodeReference;
}

export type NodeEntryShape =
	| CompoundShape
	| PatternShape
	| KeywordShape
	| PunctuationShape
	| EnumShape
	| SupertypeShape
	| ListShape
	| AliasShape;

export type NodeModelRecord = Written<NodeMapShape>;
export type NodeModelNode = Written<Exclude<NodeEntryShape, AliasShape>>;
export type NodeModelAlias = Written<AliasShape>;
export type NodeModelSlot = Written<SlotShape>;
export type NodeModelEntry = NodeModelNode | NodeModelAlias;

export type NodeModelValue =
	| ({ readonly kind: 'node-ref' } & Written<Pick<ValueShape, 'multiplicity' | 'name' | 'parseKind' | 'seat' | 'default' | 'relaxedKeywords' | 'reservedWordsets'>>)
	| ({ readonly kind: 'terminal' } & Written<Pick<ValueShape, 'multiplicity' | 'parseKind' | 'value' | 'canonical' | 'readOnly'>>);

type ExactKeys<S, K extends readonly (keyof S)[]> = Exclude<keyof S, K[number]> extends never ? K : never;

export const keysOf =
	<S>() =>
	<const K extends readonly (keyof S)[]>(keys: ExactKeys<S, K>): K =>
		keys as K;

export const NODE_MAP_KEYS = keysOf<NodeMapShape>()(['name', 'root', 'polymorphVariants', 'fieldAliasMap', 'displayUnions', 'spelledTrivia', 'fixedNameLiterals', 'reservedWordsets', 'relaxedKeywords', 'nodes']);

export const VALUE_KEYS = keysOf<ValueShape>()(['multiplicity', 'name', 'parseKind', 'value', 'canonical', 'readOnly', 'seat', 'default', 'relaxedKeywords', 'reservedWordsets']);

export const SLOT_KEYS = keysOf<SlotShape>()(['name', 'propertyName', 'required', 'multiple', 'nonEmpty', 'storageInfo', 'registeredOption', 'valueSource', 'blank', 'optionDefaultArm', 'delimiterRole', 'values', 'chain', 'spellings']);

export const NODE_KEYS = keysOf<NodeShape>()([
	'kind',
	'modelType',
	'typeName',
	'irKey',
	'exported',
	'builderPath',
	'builderPathAlternates',
	'seated',
	'unit',
	'layout',
	'anon',
	'renamedFrom',
	'splitFrom',
	'foldedKinds',
	'kindId',
	'variantOf',
	'factoryShape',
	'forwardsTo',
	'forwardsArguments',
	'factoryFields',
	'bareAccepts',
	'textLeavesThrough',
	'shownAs',
	'leaf'
]);

export const COMPOUND_KEYS = keysOf<CompoundShape>()([...NODE_KEYS, 'slots', 'fullForm', 'interiorPart', 'delimiterOf', 'spelledFields', 'delimiterPreference', 'templateLayout', 'flagTokens', 'slotDefaults']);

export const PATTERN_KEYS = keysOf<PatternShape>()([...NODE_KEYS, 'pattern', 'leafPattern', 'fixedLiteralText']);

export const KEYWORD_KEYS = keysOf<KeywordShape>()([...NODE_KEYS, 'text']);

export const PUNCTUATION_KEYS = keysOf<PunctuationShape>()([...NODE_KEYS, 'text', 'unbuildable']);

export const ENUM_KEYS = keysOf<EnumShape>()([...NODE_KEYS, 'members']);

export const SUPERTYPE_KEYS = keysOf<SupertypeShape>()([...NODE_KEYS, 'subtypes', 'defaultVariantSubtype']);

export const LIST_KEYS = keysOf<ListShape>()([
	...NODE_KEYS,
	'slots',
	'nonEmpty',
	'leadingDelimiter',
	'trailingDelimiter',
	'singleElementNeedsTrailing',
	'defaultDelimiter',
	'separator',
	'separatorCandidateKindNames',
	'elementKinds',
	'elementSeats',
	'templateLayout',
	'flagTokens',
	'slotDefaults'
]);

export const ALIAS_KEYS = keysOf<AliasShape>()(['kind', 'modelType', 'typeName', 'irKey', 'exported', 'builderPath', 'builderPathAlternates', 'seated', 'renamedFrom', 'splitFrom', 'variantOf', 'storageNode']);
