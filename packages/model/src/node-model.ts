import type { Multiplicity } from './multiplicity.ts';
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
	readonly facet: SlotShape;
}

type Scalar = string | number | boolean | null | undefined;

type WrittenValue<T> = T extends Scalar
	? T
	: [T] extends [ValueShape]
		? NodeModelValue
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
	readonly reparseHosts: ReparseHostsShape | null;
	readonly nodes: ReadonlyMap<string, NodeEntryShape>;
}

export interface ValueShape {
	readonly multiplicity: Multiplicity;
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
	readonly minimum?: 0 | 1 | 2;
	readonly storageInfo?: StorageKind;
	readonly refusesBare?: readonly string[];
	readonly registered?: boolean;
	readonly valueSource?: boolean;
	readonly blank?: boolean;
	readonly optionDefaultArm?: string | number;
	readonly delimiterRole?: DelimiterFacetRole;
	readonly values: readonly ValueShape[];
	readonly chain?: SlotChain;
	readonly spellings?: Readonly<Record<string, string>>;
}

export interface TokenInteriorShape {
	readonly regex: string;
	readonly slots: readonly { readonly name: string; readonly propertyName: string; readonly flag?: true }[];
}

export interface ReparseHostsShape {
	readonly hosts: Readonly<Record<string, string>>;
	readonly priority: readonly string[];
	readonly gated: readonly string[];
}

export interface NodeShape {
	readonly kind: string;
	readonly modelType: Exclude<ModelType, 'alias'>;
	readonly typeName: string;
	readonly irKey?: string;
	readonly exported?: boolean;
	readonly builderPath?: readonly string[];
	readonly builderPathAlternates?: readonly (readonly string[])[];
	readonly seated?: boolean;
	readonly unit?: boolean;
	readonly layout?: boolean;
	readonly anon?: boolean;
	readonly hidden?: boolean;
	readonly renamedFrom?: string;
	readonly splitFrom?: string;
	readonly clone?: boolean;
	readonly standsBesideSource?: boolean;
	readonly foldedKinds?: readonly NodeReference[];
	readonly kindId?: number;
	readonly variantOf?: string;
	readonly factoryShape?: FactoryShape;
	readonly rawFactoryName?: string;
	readonly coercer?: string;
	readonly forwardsTo?: string;
	readonly forwardsArguments?: boolean;
	readonly factoryFields?: readonly string[];
	readonly bareAccepts?: ReadonlySet<string>;
	readonly textLeavesThrough?: readonly string[];
	readonly shownAs?: readonly string[];
	readonly leaf?: boolean;
	readonly tokenInterior?: TokenInteriorShape;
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
	readonly admitsOnlyWhitespace?: boolean;
}

export interface KeywordShape extends NodeShape {
	readonly modelType: 'keyword';
	readonly text: string;
}

export interface PunctuationShape extends NodeShape {
	readonly modelType: 'punctuation';
	readonly text: string;
	readonly unbuildable?: boolean;
	readonly admitsOnlyWhitespace?: boolean;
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
	readonly singleElementNeedsLeading?: boolean;
	readonly singleElementNeedsTrailing?: boolean;
	readonly singleElementNoTrailingKinds?: readonly string[];
	readonly defaultDelimiter: string;
	readonly separator?: string;
	readonly separatorCandidateKindNames?: readonly string[];
	readonly resolvedSeparatorArm?: string | number;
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
	readonly exported?: boolean;
	readonly builderPath?: readonly string[];
	readonly builderPathAlternates?: readonly (readonly string[])[];
	readonly seated?: boolean;
	readonly renamedFrom?: string;
	readonly splitFrom?: string;
	readonly clone?: boolean;
	readonly variantOf?: string;
	readonly rawFactoryName?: string;
	readonly coercer?: string;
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

export type NodeModelValue = ({ readonly kind: 'node-ref' } & Written<NodeRefValueShape>) | ({ readonly kind: 'terminal' } & Written<TerminalValueShape>);

type OptionalKeys<S> = { [K in keyof S]-?: {} extends Pick<S, K> ? K : never }[keyof S];

type RequiredKeys<S> = Exclude<keyof S, OptionalKeys<S>>;

type ExactKeys<All, Listed extends readonly unknown[]> = number extends Listed['length'] ? never : Exclude<All, Listed[number]> extends never ? Listed : never;

export interface KeyList<S> {
	readonly required: readonly RequiredKeys<S>[];
	readonly optional: readonly OptionalKeys<S>[];
}

export const keysOf =
	<S>() =>
	<const R extends readonly RequiredKeys<S>[], const O extends readonly OptionalKeys<S>[]>(lists: {
		readonly required: ExactKeys<RequiredKeys<S>, R>;
		readonly optional: ExactKeys<OptionalKeys<S>, O>;
	}): { readonly required: R; readonly optional: O } =>
		lists as { readonly required: R; readonly optional: O };

export const NODE_MAP_KEYS = keysOf<NodeMapShape>()({
	required: ['name', 'root', 'polymorphVariants', 'fieldAliasMap', 'displayUnions', 'spelledTrivia', 'fixedNameLiterals', 'reservedWordsets', 'relaxedKeywords', 'reparseHosts', 'nodes'],
	optional: []
});

export type NodeRefValueShape = Pick<ValueShape, 'multiplicity' | 'name' | 'parseKind' | 'seat' | 'default' | 'relaxedKeywords' | 'reservedWordsets'>;

export type TerminalValueShape = Pick<ValueShape, 'multiplicity' | 'parseKind' | 'value' | 'canonical' | 'readOnly'>;

export const NODE_REF_VALUE_KEYS = keysOf<NodeRefValueShape>()({
	required: ['multiplicity'],
	optional: ['name', 'parseKind', 'seat', 'default', 'relaxedKeywords', 'reservedWordsets']
});

export const TERMINAL_VALUE_KEYS = keysOf<TerminalValueShape>()({
	required: ['multiplicity'],
	optional: ['parseKind', 'value', 'canonical', 'readOnly']
});

export const SLOT_KEYS = keysOf<SlotShape>()({
	required: ['name', 'propertyName', 'required', 'multiple', 'nonEmpty', 'values'],
	optional: ['minimum', 'storageInfo', 'refusesBare', 'registered', 'valueSource', 'blank', 'optionDefaultArm', 'delimiterRole', 'chain', 'spellings']
});

export const NODE_KEYS = keysOf<NodeShape>()({
	required: ['kind', 'modelType', 'typeName'],
	optional: [
		'exported',
		'leaf',
		'irKey',
		'builderPath',
		'builderPathAlternates',
		'seated',
		'unit',
		'layout',
		'anon',
		'hidden',
		'renamedFrom',
		'splitFrom',
		'clone',
		'standsBesideSource',
		'foldedKinds',
		'kindId',
		'variantOf',
		'factoryShape',
		'rawFactoryName',
		'coercer',
		'forwardsTo',
		'forwardsArguments',
		'factoryFields',
		'bareAccepts',
		'textLeavesThrough',
		'shownAs',
		'tokenInterior'
	]
});

export const COMPOUND_KEYS = keysOf<CompoundShape>()({
	required: [...NODE_KEYS.required, 'slots'],
	optional: [...NODE_KEYS.optional, 'fullForm', 'interiorPart', 'delimiterOf', 'spelledFields', 'delimiterPreference', 'templateLayout', 'flagTokens', 'slotDefaults']
});

export const PATTERN_KEYS = keysOf<PatternShape>()({
	required: NODE_KEYS.required,
	optional: [...NODE_KEYS.optional, 'pattern', 'leafPattern', 'fixedLiteralText', 'admitsOnlyWhitespace']
});

export const KEYWORD_KEYS = keysOf<KeywordShape>()({ required: [...NODE_KEYS.required, 'text'], optional: NODE_KEYS.optional });

export const PUNCTUATION_KEYS = keysOf<PunctuationShape>()({ required: [...NODE_KEYS.required, 'text'], optional: [...NODE_KEYS.optional, 'unbuildable', 'admitsOnlyWhitespace'] });

export const ENUM_KEYS = keysOf<EnumShape>()({ required: [...NODE_KEYS.required, 'members'], optional: NODE_KEYS.optional });

export const SUPERTYPE_KEYS = keysOf<SupertypeShape>()({ required: [...NODE_KEYS.required, 'subtypes'], optional: [...NODE_KEYS.optional, 'defaultVariantSubtype'] });

export const LIST_KEYS = keysOf<ListShape>()({
	required: [...NODE_KEYS.required, 'slots', 'nonEmpty', 'leadingDelimiter', 'trailingDelimiter', 'defaultDelimiter', 'elementKinds'],
	optional: [...NODE_KEYS.optional, 'singleElementNeedsLeading', 'singleElementNeedsTrailing', 'singleElementNoTrailingKinds', 'separator', 'separatorCandidateKindNames', 'resolvedSeparatorArm', 'elementSeats', 'templateLayout', 'flagTokens', 'slotDefaults']
});

export const ALIAS_KEYS = keysOf<AliasShape>()({
	required: ['kind', 'modelType', 'typeName', 'storageNode'],
	optional: ['exported', 'irKey', 'builderPath', 'builderPathAlternates', 'seated', 'renamedFrom', 'splitFrom', 'clone', 'variantOf', 'rawFactoryName', 'coercer']
});

export const DELIMITER_PREFERENCE_KEYS = keysOf<DelimiterPreferenceShape>()({ required: ['open', 'token', 'facet'], optional: [] });

type ValueKeysListed =
	| (typeof NODE_REF_VALUE_KEYS)['required'][number]
	| (typeof NODE_REF_VALUE_KEYS)['optional'][number]
	| (typeof TERMINAL_VALUE_KEYS)['required'][number]
	| (typeof TERMINAL_VALUE_KEYS)['optional'][number];

export const VALUE_KEYS_COVER: Exclude<keyof ValueShape, ValueKeysListed> extends never ? true : never = true;
