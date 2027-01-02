import type { CycleRole } from '../dsl/rule-transforms.ts';
import type { NodeMapShape, ReparseHostsShape } from '@semmetree/model/node-model';
import type { EmitShapeFailure } from './diagnostics/emit-diagnostics.ts';
import type { ChoicePartition } from './model/choice-partition.ts';
import type { AutomaticVariants } from '../dsl/automatic-variants.ts';
import type { WhitespaceCollision } from '../dsl/whitespace.ts';
import type { AuthoredExternalAlias, ExternalAliasSite, RenderAsAliasProblem } from '../dsl/wire/render-as-visibility.ts';
import type { PrecedenceEntry, RuleListEntry } from '../dsl/rule-patterns.ts';
import type { GeneratedIdTables, PredictedKinds } from '../dsl/symbol-table.ts';
import type { AnyRule, PhaseName, Rule, RenderRule, SimplifiedRule, RuleId, SymbolRef } from '@semmetree/model/rule';
import type { AssembledNode, AssembledNonterminal } from './model/node-map.ts';
import type { LineEndings } from './model/line-endings.ts';
import type { SCCAnalysis } from './scc.ts';
import type { AliasStorage } from './alias-envelopes.ts';
import type { IrSurface } from './model/surface.ts';
import type { SpelledTriviaTable } from '@semmetree/model/node-model-members';
import type { PolymorphVariantMap } from '@semmetree/model/node-model-members';

import type { ExternalRole } from '../types/ir.ts';
export type { ExternalRole };
export type { OptionsConfig } from '../dsl/wire/options-block.ts';
import type { OptionsConfig, LayoutConfig } from '../dsl/wire/options-block.ts';
import type { BindingEffect } from '../dsl/verbs/effects.ts';
import type { ReparseHostsConfig } from '@semmetree/model/reparse-hosts';
import type { RuleCauseDeclaration } from '../dsl/primitives/rule-cause.ts';
import type { SpellingFields } from '../dsl/primitives/spellings.ts';
import type { GrammarDiagnostic } from '@semmetree/model/diagnostics';

export type RulePathSegment =
	| { readonly edge: 'content' }
	| { readonly edge: 'members'; readonly index: number }
	| { readonly edge: 'forms'; readonly index: number };

export interface KindProvenance {
	readonly renamedFrom?: Readonly<Record<string, string>>;
	readonly splitFrom?: Readonly<Record<string, string>>;
	readonly clones?: readonly string[];
	readonly collapsedFrom?: Readonly<Record<string, string>>;
	readonly variantOf?: Readonly<Record<string, string>>;
}

export interface RuleCatalogEntry {
	readonly id: RuleId;
	readonly ownerKind: string;
	readonly ruleType: AnyRule['type'];
	readonly parentId?: RuleId;
	readonly path: readonly RulePathSegment[];
	readonly childIds: readonly RuleId[];
}

export interface RuleClassification {
	readonly ruleId: RuleId;
	readonly kind: 'terminal' | 'nonterminal';
	readonly forcedBy?: 'intrinsic' | 'field' | 'named-alias';
	readonly edgeName?: string;
	readonly cstSurface?: 'named' | 'anonymous';
}

export interface RuleCatalog {
	readonly byId: ReadonlyMap<RuleId, RuleCatalogEntry>;
	readonly rootsByKind: ReadonlyMap<string, RuleId>;
	readonly classificationById: ReadonlyMap<RuleId, RuleClassification>;
}

export const KindPresenceFlag = {
	None: 0,
	TSGrammar: 1 << 0,
	TSNodeTypes: 1 << 1,
	TSInternals: 1 << 2
} as const;
export type KindPresenceFlag = number;

const KindUseFlag = {
	None: 0,
	Readable: 1 << 0,
	Buildable: 1 << 1,
	Renderable: 1 << 2
} as const;
type KindUseFlag = number;

export interface KindParserMetadata {
	readonly cSymbol: string;
	readonly parserName: string;
	readonly symbolName?: string;
	readonly literalText?: string;
	readonly literalRule?: boolean;
	readonly anon: boolean;
	readonly aux: boolean;
	readonly alias: boolean;
	readonly hidden: boolean;
	readonly keyword?: true;
	readonly aliasedNonTerminal?: true;
	readonly supertype?: true;
	readonly terminal?: true;
	readonly visibleExternal?: true;
	readonly copyOf?: readonly string[];
	readonly lexicalRank?: number;
}

export interface GeneratedMetadata {
	readonly kindId?: number;
	readonly fieldId?: number;
	readonly sourceArtifact: string;
	readonly presence?: KindPresenceFlag;
	readonly uses?: KindUseFlag;
	readonly parser?: KindParserMetadata;
}

export interface GeneratedMetadataCatalog {
	readonly kindByName: ReadonlyMap<string, GeneratedMetadata>;
	readonly fieldByName: ReadonlyMap<string, GeneratedMetadata>;
}

export interface DisplayUnionMember {
	readonly storage: string;
	readonly literal: boolean;
}

export type DisplayUnions = ReadonlyMap<string, readonly DisplayUnionMember[]>;

export type ReservedWordsets = Readonly<Record<string, readonly Rule<'evaluate'>[]>>;

export interface EmptyChoice {
	readonly ownerKind: string;
	readonly path: string;
}

export interface FlaggedPattern {
	readonly ownerKind?: string;
	readonly path: string;
	readonly flags: string;
}

export interface RawGrammar {
	readonly name: string;
	readonly rules: Record<string, Rule<'evaluate'>>;
	readonly ruleCatalog: RuleCatalog;
	readonly evaluateSynthesized: ReadonlySet<string>;
	readonly extras: RuleListEntry[];
	readonly externals: RuleListEntry[];
	readonly supertypes: string[];
	readonly factoryInline: string[];
	readonly inline: string[];
	readonly conflicts: string[][];
	readonly precedences: PrecedenceEntry[][];
	readonly word: string | null;
	readonly wordMatcher: RegExp | undefined;
	readonly reserved?: ReservedWordsets;
	readonly fixedNameLiterals?: Readonly<Record<string, readonly string[]>>;
	readonly fileTypes: readonly string[];
	readonly references: SymbolRef[];
	readonly externalRoles?: Map<string, ExternalRole>;
	readonly refineForms?: Map<string, RefineForm[]>;
	readonly refineDefaults?: Map<string, string>;
	readonly spellings?: SpellingFields;
	readonly groups?: Record<string, Record<string, string> | undefined>;
	readonly renderAs?: Record<string, Rule<'evaluate'>>;
	readonly visibleAs?: Readonly<Record<string, string>>;
	readonly renderAsProblems?: readonly RenderAsAliasProblem[];
	readonly externalAliases?: readonly AuthoredExternalAlias[];
	readonly upstreamAliasSites?: readonly ExternalAliasSite[];
	readonly whitespaceCollisions?: readonly WhitespaceCollision[];
	readonly options?: OptionsConfig;
	readonly layout?: LayoutConfig;
	readonly bindingEffects?: readonly BindingEffect[];
	readonly expectDiagnostics?: Readonly<Record<string, readonly string[]>>;
	readonly expectTestFailures?: Readonly<Record<string, string>>;
	readonly reparseHosts?: ReparseHostsConfig;
	readonly ruleCauses?: Readonly<Record<string, RuleCauseDeclaration>>;
	readonly undeclaredRules?: readonly string[];
	readonly reservedCauses?: Readonly<Record<string, RuleCauseDeclaration>>;
	readonly undeclaredReserved?: readonly string[];
	readonly patchSites?: readonly PatchSite[];
	readonly stages?: EvaluationStages;
	readonly firstLayerBase?: Readonly<Record<string, Rule<'evaluate'>>>;
	readonly orphanedSyntheticGroups?: readonly string[];
	readonly textTokens?: readonly string[];
	readonly predictedKinds?: PredictedKinds;
	readonly automaticVariants?: AutomaticVariants;

	readonly bodyPatternZeroMatches?: readonly string[];
	readonly emptyChoices?: readonly EmptyChoice[];
	readonly flaggedPatterns?: readonly FlaggedPattern[];
	readonly layerDiagnostics?: readonly GrammarDiagnostic[];
	readonly derivationRecords?: DerivationRecords;
	readonly renamedFrom?: Readonly<Record<string, string>>;
	readonly splitFrom?: Readonly<Record<string, string>>;
	readonly clones?: readonly string[];
	readonly collapsedFrom?: Readonly<Record<string, string>>;
}

export interface StageEvaluation<G = RawGrammar> {
	readonly grammar: G;
	readonly ruleNames: readonly string[];
}

export interface EvaluationStages<G = RawGrammar> {
	readonly raw: StageEvaluation<G>;
	readonly enriched: StageEvaluation<G>;
}

export interface EvaluatedGrammar extends Omit<RawGrammar, 'ruleCatalog' | 'references' | 'stages' | 'fileTypes' | 'wordMatcher'> {
	readonly protectedRuleNames?: readonly string[];
	readonly stages?: EvaluationStages<EvaluatedGrammar>;
}

import type { PatchSite, RefineForm } from '../dsl/wire/wire.ts';
import type { DerivationRecords } from '../dsl/wire/derivation-records.ts';
export type { RefineForm };

export type NarrowedField = ({ readonly fieldName: string } | { readonly fieldName?: undefined; readonly ruleId: RuleId }) &
	(
		| { readonly via: 'literal'; readonly literal: string }
		| { readonly via: 'arm'; readonly arm: string }
		| {
				readonly via: 'text';
				readonly path: string;
				readonly text: string;
				readonly stringTexts: readonly string[];
				readonly nodeArms: readonly string[];
		  }
	);

export interface LinkedRefineForm extends RefineForm {
	readonly narrowedFields: readonly NarrowedField[];
}

export interface LinkedGrammar {
	readonly name: string;
	readonly root?: string;
	readonly rules: Record<string, Rule<'link'>>;
	readonly supertypes: Set<string>;
	readonly factoryInline: ReadonlySet<string>;
	readonly externalRoles: Map<string, ExternalRole>;
	readonly externals?: readonly RuleListEntry[];
	readonly evaluateSynthesized?: ReadonlySet<string>;
	readonly extras?: readonly RuleListEntry[];
	readonly nodelessExtrasRun?: RegExp;
	readonly lineEndings: LineEndings;
	readonly word: string | null;
	readonly reserved?: ReservedWordsets;
	readonly fixedNameLiterals?: Readonly<Record<string, readonly string[]>>;
	readonly reparseHosts?: ReparseHostsConfig;
	readonly fileTypes: readonly string[];
	readonly provenance?: KindProvenance;
	readonly references: SymbolRef[];
	readonly displayUnions?: DisplayUnions;
	readonly folds?: ReadonlyMap<string, readonly string[]>;
	readonly foldPlaces?: ReadonlyMap<string, string>;
	readonly topLevelAliasBodies?: Map<string, Rule<'link'>>;
	readonly leafTextPatterns?: ReadonlyMap<string, string>;
	readonly refineForms?: ReadonlyMap<string, readonly LinkedRefineForm[]>;
	readonly refineDefaults?: ReadonlyMap<string, string>;
	readonly parentAliasedKinds?: ReadonlySet<string>;
	readonly visibleAliasTargets?: ReadonlyMap<string, readonly string[]>;
	readonly displayLexemes?: ReadonlyMap<string, readonly string[]>;
	readonly terminalAliasWireIds?: ReadonlyMap<string, readonly number[]>;
	readonly wordMatcher?: RegExp;
	readonly splicedNames: ReadonlySet<string>;
	readonly cycleSeats: ReadonlyMap<string, CycleRole>;
	readonly generatedIdTables: GeneratedIdTables;
}

export interface NormalizedGrammar {
	readonly name: string;
	readonly root?: string;
	readonly rules: Record<string, RenderRule>;
	readonly word: string | null;
	readonly wordMatcher?: RegExp;
	readonly reserved?: ReservedWordsets;
	readonly fixedNameLiterals?: Readonly<Record<string, readonly string[]>>;
	readonly reparseHosts?: ReparseHostsConfig;
	readonly fileTypes: readonly string[];
	readonly provenance?: KindProvenance;
	readonly references: SymbolRef[];
	readonly linkedRules: Record<string, Rule<'link'>>;
	readonly externals?: readonly RuleListEntry[];
	readonly extras?: readonly RuleListEntry[];
	readonly nodelessExtrasRun?: RegExp;
	readonly lineEndings?: LineEndings;
	readonly displayUnions?: DisplayUnions;
	readonly folds?: ReadonlyMap<string, readonly string[]>;
	readonly foldPlaces?: ReadonlyMap<string, string>;
	readonly topLevelAliasBodies?: Map<string, Rule<'link'>>;
	readonly leafTextPatterns?: ReadonlyMap<string, string>;
	readonly parentAliasedKinds?: ReadonlySet<string>;
	readonly visibleAliasTargets?: ReadonlyMap<string, readonly string[]>;
	readonly displayLexemes?: ReadonlyMap<string, readonly string[]>;
	readonly terminalAliasWireIds?: ReadonlyMap<string, readonly number[]>;
	readonly externalRoles?: ReadonlyMap<string, ExternalRole>;
	readonly refineForms?: ReadonlyMap<string, readonly LinkedRefineForm[]>;
	readonly refineDefaults?: ReadonlyMap<string, string>;
	readonly cycleSeats?: ReadonlyMap<string, CycleRole>;
}

export interface SimplifiedGrammar {
	readonly name: string;
	readonly root?: string;
	readonly aliasStorages: ReadonlyMap<string, AliasStorage>;
	readonly displayUnions?: DisplayUnions;
	readonly folds?: ReadonlyMap<string, readonly string[]>;
	readonly foldPlaces?: ReadonlyMap<string, string>;
	readonly topLevelAliasBodies?: Map<string, Rule<'link'>>;
	readonly leafTextPatterns?: ReadonlyMap<string, string>;
	readonly parentAliasedKinds?: ReadonlySet<string>;
	readonly visibleAliasTargets?: ReadonlyMap<string, readonly string[]>;
	readonly displayLexemes?: ReadonlyMap<string, readonly string[]>;
	readonly terminalAliasWireIds?: ReadonlyMap<string, readonly number[]>;
	readonly externalRoles?: ReadonlyMap<string, ExternalRole>;
	readonly rules: Record<string, SimplifiedRule>;
	readonly normalizedRules: Record<string, RenderRule>;
	readonly factoryInline: ReadonlySet<string>;
	readonly word: string | null;
	readonly wordMatcher?: RegExp;
	readonly reserved?: ReservedWordsets;
	readonly fixedNameLiterals?: Readonly<Record<string, readonly string[]>>;
	readonly reparseHosts?: ReparseHostsConfig;
	readonly fileTypes: readonly string[];
	readonly provenance?: KindProvenance;
	readonly references: SymbolRef[];
	readonly linkedRules: Record<string, Rule<'link'>>;
	readonly externals?: readonly RuleListEntry[];
	readonly evaluateSynthesized?: ReadonlySet<string>;
	readonly extras?: readonly RuleListEntry[];
	readonly nodelessExtrasRun?: RegExp;
	readonly lineEndings: LineEndings;
	readonly refineForms?: ReadonlyMap<string, readonly LinkedRefineForm[]>;
	readonly refineDefaults?: ReadonlyMap<string, string>;
	readonly splicedNames: ReadonlySet<string>;
	readonly cycleSeats: ReadonlyMap<string, CycleRole>;
	readonly generatedIdTables: GeneratedIdTables;
}

export type PhaseRuleOf<P extends PhaseName> = P extends 'simplify'
	? SimplifiedRule
	: P extends 'normalize'
		? RenderRule
		: Rule<P>;

export type Grammar<P extends PhaseName> = P extends 'evaluate'
	? RawGrammar
	: P extends 'link'
		? LinkedGrammar
		: P extends 'normalize'
			? NormalizedGrammar
			: SimplifiedGrammar;

export interface SignaturePool {
	readonly signatures: Map<string, string>;
}

export interface NodeMap extends NodeMapShape {
	readonly name: string;
	readonly root: string | null;
	readonly nodes: Map<string, AssembledNode>;
	readonly droppedKinds?: ReadonlySet<string>;
	readonly nodeByRuleId: ReadonlyMap<RuleId, AssembledNode>;
	readonly nodeByKindId: ReadonlyMap<number, AssembledNode>;
	readonly slotByRuleId: ReadonlyMap<string, ReadonlyMap<RuleId, AssembledNonterminal>>;
	readonly choicePartitions?: ReadonlyMap<string, ReadonlyMap<RuleId, ChoicePartition>>;
	readonly slotChoiceTextFailures?: ReadonlyMap<string, readonly EmitShapeFailure[]>;
	readonly displayUnions: DisplayUnions;
	readonly terminalAliasWireIds?: ReadonlyMap<string, readonly number[]>;
	readonly signatures: SignaturePool;
	readonly normalizedRules: Record<string, RenderRule>;
	readonly word?: string | null;
	readonly wordMatcher?: RegExp;
	readonly reserved?: ReservedWordsets;
	readonly fixedNameLiterals: Readonly<Record<string, readonly string[]>>;
	readonly reparseHosts: ReparseHostsShape | null;
	readonly fileTypes: readonly string[];
	readonly provenance?: KindProvenance;
	readonly externals?: readonly RuleListEntry[];
	readonly extras?: readonly RuleListEntry[];
	readonly nodelessExtrasRun?: RegExp;
	readonly lineEndings?: LineEndings;
	readonly refineForms?: ReadonlyMap<string, readonly LinkedRefineForm[]>;
	readonly refineDefaults?: ReadonlyMap<string, string>;
	scc?: SCCAnalysis;
	readonly irSurface: IrSurface;
	readonly layout: ReadonlySet<string>;
	readonly spelledTrivia: SpelledTriviaTable | null;
	readonly reservedWordsets: Readonly<Record<string, readonly string[]>>;
	readonly polymorphVariants: PolymorphVariantMap;
	readonly fieldAliasMap: Readonly<Record<string, Readonly<Record<string, string>>>>;
	wordLeafReserved?: readonly string[];
	unbound?: true;
	claimed?: true;
}
