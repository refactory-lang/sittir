import type { EvaluatedGrammar } from '../compiler/types.ts';
import type { GrammarJson } from '@semmetree/model/grammar-json';
import type { GrammarDiagnostic } from '@semmetree/model/diagnostics';
import type { AutomaticVariants } from './automatic-variants.ts';
import type { ConflictResolutionsInput } from './conflict-resolutions.ts';
import type { GrammarResult } from './enrich.ts';
import { isRecord } from '@semmetree/model/rule-patterns';
import type { Effect, Provenance } from './verbs/effects.ts';
import type { DerivationRecords } from './wire/derivation-records.ts';
import type { LiftName } from './wire/lift-names.ts';
import { continuedRenames, type FieldRename, type PatchSite } from './wire/wire.ts';

export type LayerRecords = Pick<
	EvaluatedGrammar,
	| 'options'
	| 'layout'
	| 'renderAs'
	| 'visibleAs'
	| 'reparseHosts'
	| 'refineForms'
	| 'refineDefaults'
	| 'spellings'
	| 'ruleCauses'
	| 'undeclaredRules'
	| 'reservedCauses'
	| 'undeclaredReserved'
	| 'patchSites'
	| 'externalRoles'
	| 'expectDiagnostics'
	| 'expectTestFailures'
	| 'protectedRuleNames'
	| 'whitespaceCollisions'
	| 'renderAsProblems'
	| 'externalAliases'
	| 'upstreamAliasSites'
	| 'bodyPatternZeroMatches'
>;

export interface SynthesizedRules {
	readonly after: number;
	readonly names: readonly string[];
}

export interface StageBases {
	readonly name: string;
	readonly raw: GrammarResult;
	readonly enriched: GrammarResult;
	readonly inherited: LayerRecord | undefined;
}

export interface LayerFixpoint {
	readonly checked: GrammarResult;
	readonly diagnostics: readonly GrammarDiagnostic[];
}

export interface LayerRecord {
	readonly depth: number;
	readonly upstream: GrammarJson;
	readonly firstLayerBase: GrammarResult;
	readonly generated: boolean;
	readonly fixpoint: () => LayerFixpoint;
	readonly resolutions: ConflictResolutionsInput;
	readonly deadMints: ReadonlySet<string>;
	readonly textTokens: readonly string[];
	readonly liftNames: ReadonlyMap<string, LiftName>;
	readonly effects: readonly Effect[];
	readonly records: LayerRecords;
	readonly synthesized: readonly SynthesizedRules[];
	readonly automaticVariants: AutomaticVariants;
	readonly stageBases: StageBases | undefined;
	readonly enrichedUpstream: GrammarResult;
	readonly projections: Provenance;
	readonly derivationRecords: DerivationRecords;
	readonly diagnostics: readonly GrammarDiagnostic[];
}

export const LAYER_RECORD_KEY: unique symbol = Symbol.for('semmetree.layerRecord');

export function layerRecordOf(result: unknown): LayerRecord | undefined {
	const grammar = isRecord(result) ? result.grammar : undefined;
	const rules = isRecord(grammar) ? grammar.rules : undefined;
	const start: unknown = isRecord(rules) ? Object.values(rules)[0] : undefined;
	return isRecord(start) ? (Reflect.get(start, LAYER_RECORD_KEY) as LayerRecord | undefined) : undefined;
}

export function withLayerRecord<R extends object>(body: R, record: LayerRecord): R {
	return Object.defineProperty({ ...body }, LAYER_RECORD_KEY, { value: record, enumerable: false });
}

type RecordMerge<K extends keyof LayerRecords> = (inherited: LayerRecords[K], own: LayerRecords[K]) => LayerRecords[K];

function mergedEntries<T extends object>(inherited: T | undefined, own: T | undefined): T | undefined {
	return inherited === undefined && own === undefined ? undefined : { ...inherited, ...own } as T;
}

function mergedMap<K, V>(inherited: ReadonlyMap<K, V> | undefined, own: ReadonlyMap<K, V> | undefined): Map<K, V> | undefined {
	return inherited === undefined && own === undefined ? undefined : new Map([...(inherited ?? []), ...(own ?? [])]);
}

function namesOf(inherited: readonly string[] | undefined, own: readonly string[] | undefined): string[] {
	return [...new Set([...(inherited ?? []), ...(own ?? [])])];
}

function continuedSite(earlier: PatchSite | undefined, site: PatchSite): PatchSite {
	const from = earlier?.name;
	const to = site.name;
	if (earlier?.renames === undefined || from === undefined || site.renames === undefined || to === undefined) return site;
	const chain = site.renames.reduce<readonly FieldRename[]>((renames, renamed) => continuedRenames(renames, renamed, to), earlier.renames.map((original) => ({ from: original, to: from })));
	return { ...site, renames: [...new Set(chain.filter((rename) => rename.to === to).map((rename) => rename.from))] };
}

function mergedPatchSites(inherited: readonly PatchSite[] | undefined, own: readonly PatchSite[] | undefined): readonly PatchSite[] | undefined {
	if (inherited === undefined && own === undefined) return undefined;
	const merged = new Map<string, PatchSite>();
	for (const site of [...(inherited ?? []), ...(own ?? [])]) merged.set(`${site.ownerKind}:${site.path}`, continuedSite(merged.get(`${site.ownerKind}:${site.path}`), site));
	return [...merged.values()];
}

const RECORD_MERGES: { readonly [K in keyof LayerRecords]-?: RecordMerge<K> } = {
	options: mergedEntries,
	layout: (inherited, own) => own ?? inherited,
	renderAs: mergedEntries,
	visibleAs: mergedEntries,
	reparseHosts: (inherited, own) => own ?? inherited,
	refineForms: mergedMap,
	refineDefaults: mergedMap,
	spellings: mergedMap,
	ruleCauses: mergedEntries,
	undeclaredRules: (inherited, own) => (inherited === undefined && own === undefined ? undefined : namesOf(inherited, own)),
	reservedCauses: mergedEntries,
	undeclaredReserved: (inherited, own) => (inherited === undefined && own === undefined ? undefined : namesOf(inherited, own)),
	patchSites: mergedPatchSites,
	externalRoles: mergedMap,
	expectDiagnostics: mergedEntries,
	expectTestFailures: mergedEntries,
	protectedRuleNames: namesOf,
	whitespaceCollisions: (inherited, own) => own ?? inherited,
	renderAsProblems: (inherited, own) => (inherited === undefined && own === undefined ? undefined : [...(inherited ?? []), ...(own ?? [])]),
	externalAliases: (inherited, own) => (inherited === undefined && own === undefined ? undefined : [...(inherited ?? []), ...(own ?? [])]),
	upstreamAliasSites: (inherited, own) => (inherited === undefined && own === undefined ? undefined : [...(inherited ?? []), ...(own ?? [])]),
	bodyPatternZeroMatches: (inherited, own) => {
		const names = [...(inherited ?? []), ...(own ?? [])];
		return names.length === 0 ? undefined : names;
	}
};

export function mergedRecords(inherited: LayerRecords | undefined, own: LayerRecords): LayerRecords {
	const merges = RECORD_MERGES as Readonly<Record<keyof LayerRecords, (inherited: unknown, own: unknown) => unknown>>;
	return Object.fromEntries(
		(Object.keys(merges) as (keyof LayerRecords)[]).flatMap((key) => {
			const value = merges[key](inherited?.[key], own[key]);
			return value === undefined ? [] : [[key, value]];
		})
	) as LayerRecords;
}

export function synthesizedOf(after: number, own: LayerRecords): readonly SynthesizedRules[] {
	const names = Object.keys({ ...own.renderAs });
	return names.length === 0 ? [] : [{ after, names }];
}
