import type { SittirRuleFn } from '@sittir/model/wire';
import { renameRefs, type AliasSite, type CopyEffect, type Effect, type Lead, type RecordedAlias, type RecordedBindingEffect } from '../verbs/effects.ts';
import { copyNameOf, enlistWholeCopies, mintLists, VerbRefusal } from '../verbs/copy.ts';
import { emptyChoicesAt, emptyChoicesWithin, withEmptyChoicesWithin, withHoistedAnnotation } from '../annotations.ts';
import { isPrecWrapperType } from '@sittir/model/runtime-shapes';
import { type RuntimeRule } from '@sittir/model/runtime-shapes';
import type { AnyRule } from '@sittir/model/rule';
import type { GrammarDiagnostic } from '@sittir/model/diagnostics';
import { RuleWalker } from '../rule-walker.ts';
import { transform as transformFn, withDirectVariants } from '../transform/transform.ts';
import type { PATH_MODE_PLACEHOLDERS } from '../transform/transform.ts';
import { isPreference, type PreferencePlaceholder } from '../primitives/preference.ts';
import { INDENT_KEY, LABELS_KEY, type OptionsConfig, type LayoutConfig } from './options-block.ts';
import type { ReparseHostsConfig } from '@sittir/model/reparse-hosts';
import type { IsPreferencePath } from '../primitives/preference-path.ts';
import { parseSpacingAddress } from '../primitives/spacing.ts';
import { isFieldPlaceholder } from '../primitives/field.ts';
import { isAliasPlaceholder } from '../primitives/alias.ts';
import { isRulePlaceholder, type RulePlaceholder } from '../primitives/rule.ts';
import type { LeadPlaceholder } from '../primitives/lead.ts';
import type { NarrowPlaceholder } from '../primitives/narrow.ts';
import type { MergePlaceholder } from '../primitives/merge.ts';
import type { RenamePlaceholder } from '../primitives/rename.ts';
import type { NarrowEntry } from '../verbs/narrow.ts';
import type { MergeEntry } from '../verbs/merge.ts';
import type { RenameEntry } from '../verbs/rename.ts';
import {
	ABSENT_VARIANT_NAME,
	isVariantPlaceholder,
	nestVariant,
	variantMintName,
	type VariantPlaceholder
} from '../primitives/variant.ts';
import { applyPath, ApplyPathSkip, EVERY_ARM_KEY, parsePath } from '../transform/transform-path.ts';
import type { SitePaths } from '../transform/token-forms.ts';
import { renameNameList, renameRule } from './symbol-renames.ts';
import { assertNoRenamedExternal, liftRenames, resolveLiftNames, type LiftName } from './lift-names.ts';
import { divergeSharedLifts, holdsLift, liftEditorsOf, liftHoldersOf, liftVersionFor, variantsOf } from './shared-lifts.ts';
import { foldedDisplays } from './hidden-displays.ts';
import { keywordRuleName, resolveKeywordNames, spelledKeywordRuleName } from './keyword-names.ts';
import { aliasOf, isBlank, isComplexBody, isEmptyChoice, onlyAliasedSymbols, rulesEqual, splicedCounterparts, withBareSequencesSpliced, precedenceEntryOf, ruleOf, symbolNames, unwrapPrec, type SymbolSource } from '../rule-patterns.ts';
import { isParserHiddenName } from '@sittir/model/rule-patterns';
import { predictedSymbolSourceOf } from '../symbol-table.ts';
import { getEnrichElementSupertypes, getEnrichFieldBackings, getEnrichHiddenSubsequences, getEnrichMints, getEnrichRuleOrigins, getEnrichTextTokens, getEnrichVisibleSubsequenceSources, getEnrichWhitespace, nativeRuleFn, type AuthoredFieldSite, type GrammarResult } from '../enrich.ts';
import type { WhitespaceCollision } from '../whitespace.ts';
import { mintOwnersOf, withOwner, type LiftCopy } from '../enrich-ctx.ts';
import {
	externalAliasKey,
	externalAliasSitesOf,
	splitRenderAsAliases,
	upstreamAliasSitesOf,
	visibleAsOf,
	type AuthoredExternalAlias,
	type ExternalAliasSite,
	type RenderAsAliasProblem
} from './render-as-visibility.ts';
import { relabelledArm, seedAutomaticVariants, withoutAutomaticVariants, withoutLabel, type AutomaticVariants } from '../automatic-variants.ts';
import { polymorphVisibleName } from '../arm-names.ts';
import { extrasClosure } from '../extras.ts';
import { collectSymbolRefs } from '../../util/reachable-rules.ts';
import type { GrammarJson, GrammarRule, SymbolRule } from '@sittir/model/grammar-json';
import type { AuthoringRule } from '../../grammar-shapes/authoring-rule.ts';
import type { IsPath, PeelPrec, TransformPatchMap } from '../../grammar-shapes/path-type.ts';
import { ruleCauseOf, type RuleCauseDeclaration } from '../primitives/rule-cause.ts';
import { baseRulesOf, VERIFIED_TREE_SITTER } from '../shared.ts';
import { STRING, SYMBOL } from '@sittir/model/rule-types'; // @rule-type-consts

export type RenderAsConfig = ($: Record<string, AuthoringRule>) => Record<string, unknown>;

export type PatchForm =
	| 'field'
	| 'variant'
	| 'alias'
	| 'rule'
	| 'default'
	| 'group'
	| 'flatten'
	| 'regex'
	| 'refine'
	| 'preference'
	| 'lead'
	| 'narrow'
	| 'rename'
	| 'merge'
	| 'literal';

export const SITE_EDITS_KEY = 'edits';

export interface PatchSite {
	readonly ownerKind: string;
	readonly path: string;
	readonly form: PatchForm;
	readonly name?: string;
	readonly renames?: readonly string[];
	readonly lifts?: readonly string[];
}

export interface MintedRule {
	readonly kind: string;
	readonly path: string;
	readonly body: RuntimeRule;
}

export interface FieldRename {
	readonly from: string;
	readonly to: string;
}

export interface WireContext {
	readonly deposits: Map<string, RuntimeRule>;
	readonly ruleBodies: Map<string, { readonly text: string; readonly site: string }>;
	readonly syntheticInline: Set<string>;
	readonly keywordMints: Map<string, string>;
	readonly depositOwners: Map<string, readonly string[]>;
	readonly mintedRules: Map<string, MintedRule>;
	readonly inlineRemovals: Set<string>;
	readonly inlinedRules: Set<string>;
	readonly liftNames: Map<string, LiftName>;
	readonly refineForms: Map<string, RefineForm[]>;
	readonly refineDefaults: Map<string, string>;
	readonly groupRules: Map<string, DeclaredPattern>;
	readonly renderAs?: Readonly<Record<string, unknown>>;
	visibleAs?: Readonly<Record<string, string>>;
	renderAsProblems?: readonly RenderAsAliasProblem[];
	readonly externalNames: ReadonlySet<string>;
	readonly upstreamAliasKeys: ReadonlySet<string>;
	readonly upstreamAliasSites: readonly ExternalAliasSite[];
	readonly externalAliases: Map<string, AuthoredExternalAlias>;
	readonly whitespaceCollisions?: readonly WhitespaceCollision[];
	readonly expectDiagnostics?: Partial<Record<string, readonly string[]>>;
	readonly expectTestFailures?: Partial<Record<string, string>>;
	readonly reparseHosts?: ReparseHostsConfig;
	readonly options?: OptionsConfig;
	readonly layout?: LayoutConfig;
	currentRuleKind: string | null;
	enclosingLifts: readonly string[];
	currentDollar: unknown;
	readonly inlineWrites: WeakMap<object, string>;
	applyingEntries: boolean;
	readonly authoredRuleNames: ReadonlySet<string>;
	readonly ruleCauses: ReadonlyMap<string, RuleCauseDeclaration>;
	readonly undeclaredRules: ReadonlySet<string>;
	readonly reservedCauses: ReadonlyMap<string, RuleCauseDeclaration>;
	readonly undeclaredReserved: ReadonlySet<string>;
	readonly patchSites: Map<string, PatchSite>;
	readonly bindingEffects: RecordedBindingEffect[];
	extraRuleNames: ReadonlySet<string>;
	lists?: WireLists;
	readonly flattenedParents: Set<string>;
	readonly aliasTargets: Set<string>;
	readonly editedMints: Set<string>;
	readonly automaticVariants: AutomaticVariants;
	readonly baseRuleBodies: Readonly<Record<string, RuntimeRule>>;
	readonly upstreamRuleBodies: Readonly<Record<string, RuntimeRule>>;
	readonly upstreamMints: ReadonlySet<string>;
	readonly upstreamNames: ReadonlyMap<string, string>;
	readonly baseCopyMints: Map<string, BaseCopyMints>;
	readonly textTokens: ReadonlyMap<string, readonly string[]>;
	readonly symbols: () => SymbolSource | undefined;
	readonly baseSupertypeNames: ReadonlySet<string>;
	readonly liftBodies: Map<string, RuntimeRule>;
	readonly liftHolders: ReadonlyMap<string, readonly string[]>;
	readonly liftReads: Map<string, LiftRead>;
	evaluating: string | null;
	readonly liftClaims: Map<string, Set<string>>;
	readonly renamedFields: Map<string, readonly FieldRename[]>;
	readonly liftVersions: Map<string, ReadonlyMap<string, RuntimeRule>>;
	readonly liftCopies: Map<string, LiftCopy>;
	readonly elementSupertypes: ReadonlyMap<string, string>;
	activePatchSites: readonly string[];
	activeEntryPath: string | null;
	editing: string[];
	readonly entering: Set<string>;
	readonly copies: Map<string, CopyEffect>;
	readonly copyReferences: WeakMap<object, string>;
	entry: WireEntryScope | null;
	readonly source: unknown;
	evaluatedExternals: ReadonlySet<string>;
	evaluatedBodies?: ReadonlyMap<string, unknown>;
	readonly layerBodies: Map<string, unknown>;
	readonly pendingRules: Map<string, RuleFn>;
	readonly ruleDiagnostics: Map<string, readonly GrammarDiagnostic[]>;
	readonly layer: WireLayer | undefined;
}

export interface LiftRead {
	readonly reader: string;
	readonly body: RuntimeRule | undefined;
}

export interface WireEntryScope {
	readonly edited: Set<string>;
	readonly shown: Map<string, string | undefined>;
}

export type WireEntryRole = 'undone' | 'scoped' | 'outside' | 'kept' | 'unreached';

type WireEntryRoles<T> = { readonly [K in keyof T]-?: WireEntryRole };

export const WIRE_ENTRY_ROLES = {
	deposits: 'undone',
	ruleBodies: 'undone',
	syntheticInline: 'undone',
	keywordMints: 'undone',
	depositOwners: 'undone',
	mintedRules: 'undone',
	inlineRemovals: 'outside',
	inlinedRules: 'outside',
	liftNames: 'undone',
	refineForms: 'undone',
	refineDefaults: 'undone',
	groupRules: 'outside',
	renderAs: 'outside',
	visibleAs: 'outside',
	renderAsProblems: 'outside',
	externalNames: 'outside',
	upstreamAliasKeys: 'outside',
	upstreamAliasSites: 'outside',
	externalAliases: 'outside',
	whitespaceCollisions: 'outside',
	expectDiagnostics: 'outside',
	expectTestFailures: 'outside',
	reparseHosts: 'outside',
	options: 'outside',
	layout: 'outside',
	currentRuleKind: 'scoped',
	enclosingLifts: 'scoped',
	currentDollar: 'scoped',
	inlineWrites: 'unreached',
	applyingEntries: 'scoped',
	authoredRuleNames: 'outside',
	ruleCauses: 'outside',
	undeclaredRules: 'outside',
	reservedCauses: 'outside',
	undeclaredReserved: 'outside',
	patchSites: 'undone',
	bindingEffects: 'undone',
	extraRuleNames: 'outside',
	lists: 'outside',
	flattenedParents: 'undone',
	aliasTargets: 'outside',
	editedMints: 'outside',
	automaticVariants: { supertypeOwners: 'outside' } satisfies WireEntryRoles<AutomaticVariants>,
	baseRuleBodies: 'outside',
	upstreamRuleBodies: 'outside',
	upstreamMints: 'outside',
	upstreamNames: 'outside',
	baseCopyMints: 'undone',
	textTokens: 'outside',
	symbols: 'outside',
	baseSupertypeNames: 'outside',
	liftBodies: 'undone',
	liftHolders: 'outside',
	liftReads: 'undone',
	evaluating: 'scoped',
	liftClaims: 'undone',
	renamedFields: 'undone',
	liftVersions: 'undone',
	liftCopies: 'outside',
	elementSupertypes: 'outside',
	activePatchSites: 'scoped',
	activeEntryPath: 'scoped',
	editing: 'scoped',
	entering: 'scoped',
	copies: 'undone',
	copyReferences: 'unreached',
	entry: 'scoped',
	source: 'outside',
	evaluatedExternals: 'outside',
	evaluatedBodies: 'outside',
	layerBodies: 'undone',
	pendingRules: 'undone',
	ruleDiagnostics: 'kept',
	layer: { name: 'outside', depth: 'outside', diagnostics: 'kept', narrows: 'undone', leads: 'undone', renames: 'undone', merges: 'undone', enrichedUpstream: 'outside' } satisfies WireEntryRoles<WireLayer>
} as const satisfies { readonly [K in keyof WireContext]-?: WireEntryRole | Readonly<Record<string, WireEntryRole>> };

export interface WireLayer {
	readonly name: string;
	readonly depth: number;
	readonly diagnostics: GrammarDiagnostic[];
	readonly narrows: NarrowEntry[];
	readonly leads: Lead[];
	readonly renames: RenameEntry[];
	readonly merges: MergeEntry[];
	readonly enrichedUpstream?: EnrichedUpstream;
}

export interface EnrichedUpstream {
	readonly ruleBodies: Readonly<Record<string, RuntimeRule>>;
	readonly mints: ReadonlySet<string>;
	readonly names: ReadonlyMap<string, string>;
}

export interface BaseCopyMints {
	readonly owner: string;
	readonly source: string;
	readonly mints: readonly string[];
}

export interface WireLists {
	readonly extras: unknown;
	readonly supertypes: unknown;
	readonly precedences: unknown;
}

export interface RefineForm {
	readonly name: string;
	readonly selections: Record<string, number | string>;
}

let currentContext: WireContext | null = null;

export function getCurrentWireContext(): WireContext | null {
	return currentContext;
}

export function wireMintKeyword(fieldName: string, text: string, body: RuntimeRule): string | undefined {
	const context = currentContext;
	if (!context) return undefined;
	const name = spelledKeywordRuleName(fieldName, text);
	const content = withoutLabel(body) as RuntimeRule;
	const named = namedRuleOf(context, name);
	const deposit = context.deposits.get(name);
	const held = named ?? (deposit === undefined ? undefined : { body: context.copies.has(name) ? undefined : deposit });
	if (held !== undefined && !holdsBody(held, content)) {
		throw new VerbRefusal('rule-name-taken', `field '${fieldName}' mints '${name}' for ${JSON.stringify(text)}, which already holds another body`, { rule: name, field: fieldName, text });
	}
	context.keywordMints.set(name, fieldName);
	if (named !== undefined) return name;
	context.deposits.set(name, content);
	context.syntheticInline.add(name);
	return name;
}

export function wireRegisterMintedRule(name: string, shown: string, body: RuntimeRule): void {
	const context = currentContext;
	if (context === null) throw new Error(`registerSyntheticRule('${name}'): no active wire() context`);
	const site = { kind: context.currentRuleKind ?? '', path: context.activeEntryPath ?? '' };
	const alias = shown !== name;
	const issue = alias ? wireAliasTargetIssue(name) : undefined;
	if (issue !== undefined) throw new VerbRefusal('alias-target-invalid', `alias '${shown}' mints '${name}': ${issue}`, { rule: name, to: shown });
	const earlier = context.mintedRules.get(name);
	const named = namedRuleOf(context, name);
	if (named === undefined ? earlier === undefined && context.deposits.has(name) : !holdsBody(named, body)) {
		throw new VerbRefusal('rule-name-taken', `${alias ? `alias '${shown}' mints` : 'a variant mints'} '${name}', which the grammar already names`, { rule: name, to: shown });
	}
	if (named !== undefined) return;
	if (earlier === undefined) {
		context.mintedRules.set(name, { ...site, body });
		wireRegisterSyntheticRule(name, body);
		return;
	}
	if (!holdsBody(earlier, body)) {
		throw new VerbRefusal('edit-site-conflict', `'${earlier.kind}' at '${earlier.path}' and '${site.kind}' at '${site.path}' mint '${name}' two ways`, {
			rule: name,
			sites: [{ kind: earlier.kind, path: earlier.path }, site]
		});
	}
	const kept = context.deposits.get(name) ?? earlier.body;
	const held = emptyChoicesWithin(kept);
	const added = new Map<object, string[]>();
	for (const [at, written] of splicedCounterparts(kept, body)) {
		const records = written.filter((node) => !isEmptyChoice(node)).flatMap((node) => emptyChoicesAt(node).filter((record) => !held.includes(record)));
		if (records.length > 0) added.set(at, [...(added.get(at) ?? []), ...records]);
	}
	wireRegisterSyntheticRule(name, withEmptyChoicesWithin(kept, added));
}

export function wireRegisterSyntheticRule(name: string, content: RuntimeRule): boolean {
	if (!currentContext) return false;
	currentContext.deposits.set(name, withoutLabel(content) as RuntimeRule);
	const owner = currentContext.currentRuleKind;
	if (owner !== null) recordDepositOwner(currentContext, name, owner);
	return true;
}

function recordDepositOwner(context: WireContext, name: string, owner: string): void {
	if (owner !== name) context.depositOwners.set(name, withOwner(context.depositOwners.get(name) ?? [], owner));
}

export function wireDeclareRuleBody(name: string, text: string, site: string): string | undefined {
	if (!currentContext) throw new Error(`rule('${name}'): no active wire() context`);
	const prior = currentContext.ruleBodies.get(name);
	if (prior === undefined) {
		currentContext.ruleBodies.set(name, { text, site });
		return undefined;
	}
	return prior.text === text ? undefined : prior.site;
}

export function wireTextTokenOf(member: unknown): string | undefined {
	const { type, name } = (member ?? {}) as { type?: unknown; name?: unknown };
	return type === 'SYMBOL' && typeof name === 'string' && currentContext?.textTokens.has(name) ? name : undefined;
}

export function wireTextTokenBody(name: string): RuntimeRule {
	if (!currentContext) throw new Error(`edits: '${name}': no active wire() context`);
	return currentContext.deposits.get(name) ?? currentContext.baseRuleBodies[name]!;
}

export function wireDepositTextToken(name: string, rewrite: (body: RuntimeRule) => RuntimeRule): void {
	if (!currentContext) throw new Error(`edits: '${name}': no active wire() context`);
	const owners = currentContext.textTokens.get(name) ?? [];
	if (owners.length > 1) {
		throw new Error(`edits: an edit through '${name}' would rewrite the text token ${owners.join(', ')} share; edit each owner's site into a token of its own instead`);
	}
	currentContext.deposits.set(name, rewrite(currentContext.deposits.get(name) ?? currentContext.baseRuleBodies[name]!));
}

export function wireHasDeposit(name: string): boolean {
	return currentContext?.deposits.has(name) ?? false;
}

export function wireRegisterFlattenedParent(name: string): boolean {
	if (!currentContext) return false;
	currentContext.flattenedParents.add(name);
	return true;
}

export function wireLiftRenamedTo(name: string): string | undefined {
	for (const [liftName, named] of currentContext?.liftNames ?? []) {
		if (named.name === name) return liftName;
	}
	return undefined;
}

export function wireRenameLift(liftName: string, newName: string, hoisted: boolean = false): void {
	if (!currentContext) return;
	const named = currentContext.liftNames.get(liftName);
	if (named !== undefined && named.name !== newName) {
		throw new Error(`variant(): the shared lift '${liftName}' is named '${named.name}' by one owner and '${newName}' by another; one kind has one name`);
	}
	currentContext.liftNames.set(liftName, { name: newName, hoisted: hoisted || named?.hoisted === true });
	const body = hoisted ? wireGetLiftBody(liftName) : undefined;
	if (body !== undefined) recordLiftVersion(currentContext, liftName, body);
	recordLiftClaim(liftName);
}

export function wireHasAuthoredRule(name: string): boolean {
	return currentContext?.authoredRuleNames.has(name) ?? false;
}

export function wireRegisterRefineForms(kind: string, forms: RefineForm[], defaultName?: string): boolean {
	if (!currentContext) return false;
	currentContext.refineForms.set(kind, forms);
	if (defaultName !== undefined) currentContext.refineDefaults.set(kind, defaultName);
	return true;
}

export function patchSiteKey(site: PatchSite): string {
	return `${site.ownerKind}|${site.path}|${site.form}`;
}

export function wireRecordPatchSite(site: PatchSite): void {
	currentContext?.patchSites.set(patchSiteKey(site), site);
}

export function wireRecordBindingEffect(effect: RecordedBindingEffect): void {
	currentContext?.bindingEffects.push(effect);
}

export function wireBindingEffectCount(): number {
	return currentContext?.bindingEffects.length ?? 0;
}

export function wireRecordSiteAlias(since: number, alias: RecordedAlias): void {
	const effects = currentContext?.bindingEffects;
	if (effects === undefined) return;
	const recorded = effects.slice(since);
	const kept = recorded.filter((effect) => effect.kind !== 'alias' || effect.to !== alias.to);
	if (kept.length < recorded.length) effects.splice(since, recorded.length, ...kept, alias);
}

export function wireInPathEdit(): boolean {
	return (currentContext?.activeEntryPath ?? null) !== null;
}

export function wireWithPatchSites<T>(sites: readonly PatchSite[], fn: () => T): T {
	const context = currentContext;
	if (!context) return fn();
	const prior = context.activePatchSites;
	const priorPath = context.activeEntryPath;
	context.activePatchSites = sites.map(patchSiteKey);
	context.activeEntryPath = sites[0]?.path ?? null;
	try {
		return fn();
	} finally {
		context.activePatchSites = prior;
		context.activeEntryPath = priorPath;
	}
}

export function wireAtomic<T>(fn: () => T): T {
	const context = currentContext;
	if (!context) return fn();
	const restores = keysWithRole(context, WIRE_ENTRY_ROLES, 'undone').map(({ holder, key }) => restorerOf(key, holder[key]));
	const evaluated = new Set(context.layerBodies.keys());
	try {
		return fn();
	} catch (error) {
		discardRuleDiagnostics(context, evaluated);
		for (const restore of restores) restore();
		throw error;
	}
}

interface RoleKey {
	readonly holder: Record<string, unknown>;
	readonly key: string;
	readonly path: string;
}

function keysWithRole(holder: object | undefined, roles: Readonly<Record<string, WireEntryRole | Readonly<Record<string, WireEntryRole>>>>, role: WireEntryRole, path = ''): RoleKey[] {
	if (holder === undefined) return [];
	const fields = holder as Record<string, unknown>;
	return Object.entries(roles).flatMap(([key, keyRole]) =>
		typeof keyRole === 'object'
			? keysWithRole(fields[key] as object | undefined, keyRole, role, `${path}${key}.`)
			: keyRole === role
				? [{ holder: fields, key, path: `${path}${key}` }]
				: []
	);
}

interface OutsideMark extends RoleKey {
	readonly value: unknown;
	readonly size: number | undefined;
}

function outsideMarksOf(context: WireContext): OutsideMark[] {
	return keysWithRole(context, WIRE_ENTRY_ROLES, 'outside').map((site) => ({ ...site, value: site.holder[site.key], size: sizeOf(site.holder[site.key]) }));
}

function sizeOf(value: unknown): number | undefined {
	return value instanceof Map || value instanceof Set ? value.size : Array.isArray(value) ? value.length : undefined;
}

function refuseOutsideWrites(marks: readonly OutsideMark[]): void {
	for (const { holder, key, path, value, size } of marks) {
		const now = holder[key];
		if (now !== value || sizeOf(now) !== size) throw new Error(`wire: an edits entry wrote ${path}, which WIRE_ENTRY_ROLES classifies outside`);
	}
}

function discardRuleDiagnostics({ layer, ruleDiagnostics }: WireContext, evaluated: ReadonlySet<string>): void {
	if (layer === undefined) return;
	for (const [name, raised] of ruleDiagnostics) {
		if (evaluated.has(name)) continue;
		layer.diagnostics.splice(0, layer.diagnostics.length, ...layer.diagnostics.filter((diagnostic) => !raised.includes(diagnostic)));
		ruleDiagnostics.delete(name);
	}
}

function restorerOf(key: string, value: unknown): () => void {
	if (value instanceof Map) {
		const saved = [...value].map(([name, entry]) => [name, entry instanceof Set ? new Set(entry) : entry] as const);
		return () => {
			value.clear();
			for (const [name, entry] of saved) value.set(name, entry);
		};
	}
	if (value instanceof Set) {
		const saved = [...value];
		return () => {
			value.clear();
			for (const entry of saved) value.add(entry);
		};
	}
	if (Array.isArray(value)) {
		const saved = value.slice();
		return () => void value.splice(0, value.length, ...saved);
	}
	throw new Error(`wire: '${key}' is undone after a refused entry, but holds no Map, Set or array`);
}

export function wireEntry<T>(apply: () => T): T {
	const context = currentContext;
	if (!context) return apply();
	const enclosing = context.entry;
	const entry: WireEntryScope = { edited: new Set(), shown: new Map() };
	const outside = outsideMarksOf(context);
	context.entry = entry;
	try {
		const applied = wireAtomic(apply);
		for (const [copy, display] of entry.shown) enclosing?.shown.set(copy, display);
		return applied;
	} finally {
		context.entry = enclosing;
		refuseOutsideWrites(outside);
	}
}

export function wireEntryShown(): ReadonlyMap<string, string | undefined> {
	return currentContext?.entry?.shown ?? new Map();
}

export function wireCopyEdited(request: WireCopyRequest): boolean {
	const context = currentContext;
	const owner = context?.currentRuleKind;
	if (!context?.entry || owner === null || owner === undefined) return false;
	return context.entry.edited.has(request.from ?? requestedCopyName(request, owner));
}

export function wireCopyDeposit(copy: string): RuntimeRule | undefined {
	return currentContext?.copies.has(copy) ? currentContext.deposits.get(copy) : undefined;
}

export interface WireCopyRequest {
	readonly source: string;
	readonly part: string;
	readonly via: 'path' | 'copy';
	readonly from?: string;
	readonly name?: string;
	readonly base?: true;
}

function requestedCopyName(request: WireCopyRequest, owner: string): string {
	return request.name ?? copyNameOf(request.source, request.part, owner);
}

export function wireCopy(request: WireCopyRequest, edit: (body: RuntimeRule) => RuntimeRule): string | undefined {
	const context = currentContext;
	const owner = context?.currentRuleKind;
	if (context?.layer === undefined || owner === null || owner === undefined)
		throw new VerbRefusal('edit-entry-invalid', `copy('${request.source}'): a copy is made only during a layer pass: in a rule callback, a replacing function or a helper`);
	const name = requestedCopyName(request, owner);
	if (request.from !== undefined && request.from !== name) {
		refuseForeignCopy(owner, request.from);
		return undefined;
	}
	const prior = context.copies.get(name);
	if (prior !== undefined && !sameCopy(prior, request, owner)) return undefined;
	if (context.entry?.edited.has(name)) return name;
	const body = prior === undefined ? freshCopyBody(context, request, name, owner) : context.deposits.get(name);
	if (body === undefined) return undefined;
	if (prior === undefined)
		context.copies.set(name, {
			kind: 'copy',
			copy: name,
			source: request.source,
			part: request.part,
			...(request.base === true ? { base: true as const } : {}),
			context: owner,
			display: undefined,
			admitted: undefined,
			origin: request.via === 'path' && context.activeEntryPath !== null ? { kind: 'path', owner, path: context.activeEntryPath } : { kind: 'copy', owner }
		});
	context.deposits.set(name, insideCopy(context, name, () => edit(body)));
	context.entry?.edited.add(name);
	return name;
}

export function wireEnteringRule<T>(rule: string, fn: () => T): T | undefined {
	const context = currentContext;
	if (context === null || context.entering.has(rule)) return undefined;
	context.entering.add(rule);
	try {
		return insideCopy(context, rule, fn);
	} finally {
		context.entering.delete(rule);
	}
}

function insideCopy<T>(context: WireContext, name: string, fn: () => T): T {
	context.editing.push(name);
	try {
		return fn();
	} finally {
		context.editing.pop();
	}
}

export function wireIsInsideCopy(): boolean {
	return (currentContext?.editing.length ?? 0) > 0;
}

export function wireCopyBody(request: WireCopyRequest): RuntimeRule | undefined {
	const context = currentContext;
	const owner = context?.currentRuleKind;
	if (context === null || owner === null || owner === undefined) return undefined;
	if (request.from !== undefined) return context.deposits.get(request.from);
	const name = requestedCopyName(request, owner);
	return context.copies.has(name) ? context.deposits.get(name) : request.part === '.' ? copySourceBody(context, request) : undefined;
}

export function wireCopyOf(copy: string): CopyEffect | undefined {
	return currentContext?.copies.get(copy);
}

export function wireNoteCopyDisplay(copy: string, display: string | undefined): void {
	const effect = currentContext?.copies.get(copy);
	if (effect === undefined || (display === undefined && effect.display !== undefined)) return;
	currentContext!.copies.set(copy, { ...effect, display });
	currentContext!.entry?.shown.set(copy, display);
}

export function wireCopyReference(rule: unknown): string | undefined {
	return typeof rule === 'object' && rule !== null ? currentContext?.copyReferences.get(rule) : undefined;
}

export function wireNoteCopyReference<R>(rule: R, copy: string): R {
	if (typeof rule === 'object' && rule !== null) currentContext?.copyReferences.set(rule, copy);
	return rule;
}

export function wireEditCopy(copy: string, edit: (body: RuntimeRule) => RuntimeRule): void {
	const context = currentContext;
	const body = context?.deposits.get(copy);
	if (context && body !== undefined) context.deposits.set(copy, insideCopy(context, copy, () => edit(body)));
}

function copySourceBody(context: WireContext, request: WireCopyRequest): RuntimeRule | undefined {
	if (request.base !== true) return sourceBodyOf(context, request.source);
	const body = upstreamBodyNamed(context, request.source);
	return body === undefined ? undefined : underCurrentNames(context, body);
}

function unrenamed(ruleBodies: Readonly<Record<string, RuntimeRule>>): ReadonlyMap<string, string> {
	return new Map(Object.keys(ruleBodies).map((name) => [name, name]));
}

function upstreamBodyNamed(context: WireContext, name: string): RuntimeRule | undefined {
	for (const [rule, current] of context.upstreamNames) if (current === name) return context.upstreamRuleBodies[rule];
	return undefined;
}

function underCurrentNames(context: WireContext, body: RuntimeRule): RuntimeRule {
	return renameRefs(body, (name) => context.upstreamNames.get(name) ?? name) as RuntimeRule;
}

function currentBodyOf(context: WireContext, name: string): RuntimeRule | undefined {
	const deposit = context.liftBodies.get(name) ?? context.deposits.get(name);
	if (deposit !== undefined) return deposit;
	if (context.editedMints.has(name)) return undefined;
	const body = evaluateLayerRule(context, name, context.currentDollar, context.baseRuleBodies[name]);
	return (body ?? context.baseRuleBodies[name]) as RuntimeRule | undefined;
}

function sourceBodyOf(context: WireContext, source: string): RuntimeRule | undefined {
	const reader = context.currentRuleKind;
	if (reader === null || !context.liftHolders.has(source)) return currentBodyOf(context, source);
	runLiftHolders(context, source, context.currentDollar);
	const body = currentBodyOf(context, source);
	context.liftReads.set(source, { reader, body });
	return body;
}

function runLiftHolders(context: WireContext, lift: string, $: unknown, seen: Set<string> = new Set()): void {
	if (seen.has(lift) || !context.liftHolders.has(lift)) return;
	seen.add(lift);
	const run = (holder: string): void => {
		runLiftHolders(context, holder, $, seen);
		evaluateLayerRule(context, holder, $, context.baseRuleBodies[holder]);
	};
	context.liftHolders.get(lift)!.forEach(run);
	for (const [holder, body] of context.deposits) if (context.pendingRules.has(holder) && holdsLift(body, lift)) run(holder);
}

function memoizeLayerRules(rules: Record<string, RuleFn>, context: WireContext): void {
	for (const [name, fn] of Object.entries(rules)) {
		context.pendingRules.set(name, fn);
		rules[name] = function layerRule($, previous) {
			runLiftHolders(context, name, $);
			return evaluateLayerRule(context, name, $, previous);
		} as RuleFn;
	}
}

interface HeldRule {
	readonly body: unknown;
}

function namedRuleOf(context: WireContext, name: string): HeldRule | undefined {
	return grammarRuleOf(context, name, context.currentDollar) ?? context.groupRules.get(name);
}

function grammarNames(context: WireContext, name: string): boolean {
	return context.authoredRuleNames.has(name) || Object.hasOwn(context.baseRuleBodies, name);
}

function isRunning(context: WireContext, name: string): boolean {
	return context.layer !== undefined && grammarNames(context, name) && !context.layerBodies.has(name) && !context.pendingRules.has(name);
}

function grammarRuleOf(context: WireContext, name: string, $: unknown): HeldRule | undefined {
	if (!grammarNames(context, name)) return undefined;
	const running = isRunning(context, name);
	if (!running) {
		runLiftHolders(context, name, $);
		evaluateLayerRule(context, name, $, context.baseRuleBodies[name]);
	}
	return { body: running || context.copies.has(name) ? undefined : sourceBodyOf(context, name) };
}

function holdsBody({ body }: HeldRule, minted: RuntimeRule): boolean {
	return body !== undefined && rulesEqual(withBareSequencesSpliced(ruleOf(body)), withBareSequencesSpliced(minted));
}

function evaluateLayerRule(context: WireContext, name: string, $: unknown, previous: unknown): unknown {
	if (context.layerBodies.has(name)) return context.layerBodies.get(name);
	const evaluate = context.pendingRules.get(name);
	if (evaluate === undefined) return undefined;
	context.pendingRules.delete(name);
	const { entry, applyingEntries, activePatchSites, activeEntryPath, editing, evaluating, layer } = context;
	const raisedBefore = layer?.diagnostics.length ?? 0;
	context.entry = null;
	context.applyingEntries = false;
	context.activePatchSites = [];
	context.activeEntryPath = null;
	context.editing = [];
	context.evaluating = name;
	try {
		const body = (evaluate as (d: unknown, p: unknown) => unknown)($, previous);
		context.layerBodies.set(name, body);
		return body;
	} finally {
		Object.assign(context, { entry, applyingEntries, activePatchSites, activeEntryPath, editing, evaluating });
		context.ruleDiagnostics.set(name, layer?.diagnostics.slice(raisedBefore) ?? []);
	}
}

function sameCopy(prior: CopyEffect, request: WireCopyRequest, owner: string): boolean {
	if (prior.source === request.source && prior.part === request.part && prior.base === request.base) return true;
	refuseCopyName(owner, request, prior.copy);
	return false;
}

function refuseCopyName(owner: string, request: WireCopyRequest, name: string): void {
	wireRefuse({
		code: 'rule-name-taken',
		ownerKind: owner,
		message: `copy: '${request.source}' at '${request.part}' copies to '${name}', which the grammar already names`,
		details: { kind: owner, source: request.source, part: request.part, copy: name }
	});
}

function refuseForeignCopy(owner: string, copy: string): void {
	wireRefuse({
		code: 'edit-entry-invalid',
		ownerKind: owner,
		message: `edits: '${owner}': a path reaches the copy '${copy}', which another kind made`,
		details: { kind: owner, copy }
	});
}

function freshCopyBody(context: WireContext, request: WireCopyRequest, name: string, owner: string): RuntimeRule | undefined {
	const declared = context.authoredRuleNames.has(name) || context.groupRules.has(name);
	if (Object.hasOwn(context.baseRuleBodies, name) || (declared && name !== owner) || context.deposits.has(name)) {
		refuseCopyName(owner, request, name);
		return undefined;
	}
	if (request.base !== true && request.source !== context.evaluating && isRunning(context, request.source)) {
		wireRefuse({
			code: 'edit-site-conflict',
			ownerKind: owner,
			message: `copy: '${owner}' copies '${request.source}', which is not written yet, since it needs '${context.evaluating}' first`,
			details: { kind: owner, source: request.source, needs: context.evaluating }
		});
		return undefined;
	}
	const source = copySourceBody(context, request);
	if (source === undefined && request.base === true) {
		wireRefuse({
			code: 'edit-entry-invalid',
			ownerKind: owner,
			message: `copy.base: '${request.source}' has no upstream rule, so it has no base body`,
			details: { kind: owner, source: request.source }
		});
		return undefined;
	}
	if (source === undefined) {
		wireRefuse({
			code: 'edit-site-missing',
			ownerKind: owner,
			message: `copy: '${request.source}' names no rule of the grammar`,
			details: { kind: owner, source: request.source }
		});
		return undefined;
	}
	const copied = request.base === true ? baseCopyBody(context, request, name, owner) : request.part === '.' ? source : copyPartOf(source, request, owner);
	return copied === undefined ? undefined : (withoutAutomaticVariants(copied) as RuntimeRule);
}

function baseCopyBody(context: WireContext, request: WireCopyRequest, name: string, owner: string): RuntimeRule | undefined {
	const upstream = upstreamBodyNamed(context, request.source)!;
	const body = request.part === '.' ? upstream : copyPartOf(upstream, request, owner);
	if (body === undefined) return undefined;
	const reached = reachedUpstreamMints(context, body);
	if ('evicted' in reached) {
		wireRefuse({
			code: 'edit-entry-invalid',
			ownerKind: owner,
			message: `copy.base: '${request.source}' reaches upstream's '${reached.evicted}', whose name a layer renamed another rule onto, so the grammar no longer has it`,
			details: { kind: owner, source: request.source, name: reached.evicted }
		});
		return undefined;
	}
	if (reached.mints.length > 0) context.baseCopyMints.set(name, { owner, source: request.source, mints: reached.mints });
	return underCurrentNames(context, body);
}

function reachedUpstreamMints(context: WireContext, body: RuntimeRule): { readonly mints: readonly string[] } | { readonly evicted: string } {
	const mints: string[] = [];
	const seen = new Set<string>();
	const pending = [...symbolNames(body)];
	for (let name = pending.pop(); name !== undefined; name = pending.pop()) {
		if (seen.has(name)) continue;
		seen.add(name);
		if (Object.hasOwn(context.upstreamRuleBodies, name) && !context.upstreamNames.has(name)) return { evicted: name };
		if (!context.upstreamMints.has(name)) continue;
		mints.push(name);
		pending.push(...symbolNames(context.upstreamRuleBodies[name]));
	}
	return { mints };
}

export function refuseChangedBaseCopyMints(context: WireContext, rules: Readonly<Record<string, unknown>>): void {
	for (const { owner, source, mints } of context.baseCopyMints.values()) {
		const mint = mints.find((rule) => {
			const live = rules[context.upstreamNames.get(rule)!] as RuntimeRule | undefined;
			return live === undefined || !rulesEqual(live, underCurrentNames(context, context.upstreamRuleBodies[rule]!));
		});
		if (mint === undefined) continue;
		const named = context.upstreamNames.get(mint)!;
		recordRefusal(context, context.layer?.name ?? '', {
			code: 'edit-entry-invalid',
			ownerKind: owner,
			message: `copy.base: '${source}' reaches '${named}', which enrich minted upstream, and the grammar no longer has it as upstream has it`,
			details: { kind: owner, source, mint: named }
		});
	}
}

function copyPartOf(body: RuntimeRule, request: WireCopyRequest, owner: string): RuntimeRule | undefined {
	const segments = parsePath(request.part);
	const refuse = (code: string, reason: string): undefined => {
		wireRefuse({ code, ownerKind: owner, message: `copy: '${request.source}' at '${request.part}': ${reason}`, details: { kind: owner, source: request.source, part: request.part } });
		return undefined;
	};
	if (segments.some((segment) => segment.kind !== 'index' && segment.kind !== 'fieldName')) return refuse('edit-entry-invalid', 'a part is reached by index and field segments only');
	let part: RuntimeRule | undefined;
	try {
		applyPath(body, segments, (member) => (part = member));
	} catch (error) {
		if (!(error instanceof ApplyPathSkip)) throw error;
	}
	return part ?? refuse('edit-site-missing', 'the path names no part of the rule');
}

export function continuedRenames(earlier: readonly FieldRename[], from: string, to: string): readonly FieldRename[] {
	const continued = earlier.filter((rename) => rename.to === from);
	return [...earlier.filter((rename) => rename.to !== from), ...(continued.length === 0 ? [{ from, to }] : continued.map((rename) => ({ from: rename.from, to })))];
}

export function wireRecordRenamedField(from: string, to: string): void {
	if (!currentContext) return;
	for (const key of currentContext.activePatchSites) currentContext.renamedFields.set(key, continuedRenames(currentContext.renamedFields.get(key) ?? [], from, to));
}

function recordLiftClaim(liftName: string): void {
	if (!currentContext) return;
	for (const key of currentContext.activePatchSites) {
		const claims = currentContext.liftClaims.get(key) ?? new Set<string>();
		currentContext.liftClaims.set(key, claims.add(liftName));
	}
}

export function wireGetCurrentRuleKind(): string | null {
	return currentContext?.currentRuleKind ?? null;
}

export function wireGetFieldOwner(): string | null {
	return currentContext?.enclosingLifts.at(-1) ?? currentContext?.currentRuleKind ?? null;
}

export function wireGetCurrentDollar(): unknown {
	return currentContext?.currentDollar;
}

export function wireNoteInlineWrite<R>(rule: R): R {
	const context = currentContext;
	if (context && !context.applyingEntries && context.currentRuleKind !== null && typeof rule === 'object' && rule !== null) context.inlineWrites.set(rule, context.currentRuleKind);
	return rule;
}

export function wireIsInlineWrite(rule: unknown): boolean {
	const context = currentContext;
	return !!context && context.currentRuleKind !== null && typeof rule === 'object' && rule !== null && context.inlineWrites.get(rule) === context.currentRuleKind;
}

export function wireIsApplyingEntries(): boolean {
	return currentContext?.applyingEntries === true;
}

export function wireApplyingEntries<T>(fn: () => T): T {
	const context = currentContext;
	if (!context) return fn();
	const prior = context.applyingEntries;
	context.applyingEntries = true;
	try {
		return fn();
	} finally {
		context.applyingEntries = prior;
	}
}

export function wireAutomaticVariants(): AutomaticVariants {
	return automaticVariantsOf(currentContext);
}

function automaticVariantsOf(context: WireContext | null | undefined): AutomaticVariants {
	if (!context) throw new Error('wire: an arm label was read outside a wire context');
	return context.automaticVariants;
}

export function wireIsExtraRule(name: string): boolean {
	return currentContext?.extraRuleNames.has(name) ?? false;
}

export function wireGetLiftBody(name: string): RuntimeRule | undefined {
	const context = currentContext;
	if (!context || !Object.hasOwn(context.baseRuleBodies, name)) return undefined;
	const editor = liftEditorOf(context);
	return liftVersionFor(context.liftVersions, name, editor === null ? context.enclosingLifts : [editor, ...context.enclosingLifts]) ?? currentBodyOf(context, name);
}

export function wireRuleBody(name: string): RuntimeRule | undefined {
	return currentContext ? currentBodyOf(currentContext, name) : undefined;
}

export function wireElementSlotOf(liftName: string): string | undefined {
	return currentContext?.elementSupertypes.get(liftName);
}

export function wireWithLiftScope<T>(liftName: string, fn: () => T): T {
	const context = currentContext;
	if (!context) return fn();
	const owner = context.currentRuleKind;
	const lifts = context.enclosingLifts;
	context.enclosingLifts = [...lifts, liftName];
	if (context.elementSupertypes.has(liftName)) context.currentRuleKind = liftName;
	try {
		return fn();
	} finally {
		context.currentRuleKind = owner;
		context.enclosingLifts = lifts;
	}
}

export function wireSetLiftBody(name: string, body: RuntimeRule, edited?: RuntimeRule): void {
	recordLiftClaim(name);
	const context = currentContext;
	if (!context) return;
	const reader = earlierReaderOf(context, name, body);
	if (reader !== undefined) {
		throw new VerbRefusal('edit-site-conflict', `'${reader}' has already read '${name}' and would keep it without this edit, so the edit has to come first`, { rule: name, reader });
	}
	const current = wireGetLiftBody(name);
	if (edited !== undefined && current !== edited) {
		const editors = liftEditorsOf(context.liftVersions, name);
		throw new VerbRefusal('edit-site-conflict', `what it writes makes ${editors.map((editor) => `'${editor}'`).join(', ')} change '${name}' too, and one of the two edits would be lost`, { rule: name, editors });
	}
	context.liftBodies.set(name, body);
	context.layerBodies.set(name, body);
	recordLiftVersion(context, name, body, current);
}

function recordLiftVersion(context: WireContext, lift: string, body: RuntimeRule, before: RuntimeRule = body): void {
	const editor = liftEditorOf(context);
	if (editor !== null) context.liftVersions.set(lift, new Map([...(context.liftVersions.get(lift) ?? [[lift, before] as const]), [editor, body]]));
}

function earlierReaderOf(context: WireContext, lift: string, body: RuntimeRule): string | undefined {
	if (isRunning(context, lift)) return lift;
	const read = context.liftReads.get(lift);
	return read?.body === undefined || rulesEqual(read.body, body) ? undefined : read.reader;
}

function liftEditorOf(context: WireContext, rule: string | null = context.evaluating ?? context.currentRuleKind): string | null {
	const parent = rule === null ? undefined : context.depositOwners.get(rule)?.find((owner) => variantsOf(context.layerBodies, owner).includes(rule));
	return parent === undefined ? rule : liftEditorOf(context, parent);
}

function baseRuleBodiesOf(base: BaseArg | undefined): Readonly<Record<string, RuntimeRule>> {
	return baseRulesOf<RuntimeRule>(base) ?? {};
}

function baseSupertypeNamesOf(base: BaseArg | undefined): ReadonlySet<string> {
	return symbolNamesOf(overriddenList(base?.grammar?.supertypes ?? base?.supertypes, undefined));
}

function baseSymbolSourceOf(base: BaseArg | undefined): () => SymbolSource | undefined {
	const rules = baseRulesOf<AnyRule>(base) ?? {};
	if (Object.keys(rules).length === 0) return () => undefined;
	let symbols: SymbolSource | undefined;
	return () =>
		(symbols ??= predictedSymbolSourceOf({
			rules,
			externals: [...baseExternalNames(base)].map((name) => ({ type: 'SYMBOL' as const, name })),
			extras: [],
			supertypes: [...baseSupertypeNamesOf(base)],
			inline: [...symbolNamesOf(overriddenList(base?.grammar?.inline ?? base?.inline, undefined))],
			word: null
		}));
}

export function wireSymbols(): SymbolSource | undefined {
	return currentContext?.symbols();
}

export function wireIsBaseSupertype(name: string): boolean {
	return currentContext?.baseSupertypeNames.has(name) ?? false;
}

export function wireIsShown(name: string): boolean {
	return !isParserHiddenName(name) && !wireIsBaseSupertype(name);
}

export function wireAliasSite(): AliasSite | undefined {
	const owner = currentContext?.currentRuleKind;
	if (owner === null || owner === undefined) return undefined;
	return { copies: currentContext!.editing.toReversed(), ...(wireIsShown(owner) ? { owner } : {}) };
}

export function withWireContext<T>(
	ruleKind: string | null,
	fn: (ctx: WireContext) => T,
	base?: unknown
): { result: T; ctx: WireContext } {
	const ctx: WireContext = {
		deposits: new Map(),
		depositOwners: new Map(),
		mintedRules: new Map(),
		ruleBodies: new Map(),
		syntheticInline: new Set(),
		keywordMints: new Map(),
		inlineRemovals: new Set(),
		inlinedRules: new Set(),
		liftNames: new Map(),
		refineForms: new Map(),
		refineDefaults: new Map(),
		renderAs: undefined,
		externalNames: new Set(),
		upstreamAliasKeys: new Set(),
		upstreamAliasSites: [],
		externalAliases: new Map(),
		options: undefined,
		currentRuleKind: ruleKind,
		enclosingLifts: [],
		currentDollar: undefined,
		inlineWrites: new WeakMap(),
		applyingEntries: false,
		authoredRuleNames: new Set(),
		ruleCauses: new Map(),
		undeclaredRules: new Set(),
		reservedCauses: new Map(),
		undeclaredReserved: new Set(),
		patchSites: new Map(),
		bindingEffects: [],
		extraRuleNames: new Set(),
		flattenedParents: new Set(),
		aliasTargets: new Set(),
		editedMints: new Set(),
		automaticVariants: seedAutomaticVariants(base),
		baseRuleBodies: baseRuleBodiesOf(base as BaseArg | undefined),
		upstreamRuleBodies: baseRuleBodiesOf(base as BaseArg | undefined),
		upstreamMints: getEnrichMints(base),
		upstreamNames: unrenamed(baseRuleBodiesOf(base as BaseArg | undefined)),
		baseCopyMints: new Map(),
		textTokens: getEnrichTextTokens(base),
		symbols: baseSymbolSourceOf(base as BaseArg | undefined),
		baseSupertypeNames: baseSupertypeNamesOf(base as BaseArg | undefined),
		liftBodies: new Map(),
		liftHolders: liftHoldersOf(baseRuleBodiesOf(base as BaseArg | undefined)),
		liftReads: new Map(),
		evaluating: null,
		liftClaims: new Map(),
		renamedFields: new Map(),
		liftVersions: new Map(),
		liftCopies: new Map(),
		elementSupertypes: getEnrichElementSupertypes(base),
		activePatchSites: [],
		activeEntryPath: null,
		editing: [],
		entering: new Set(),
		layerBodies: new Map(),
		pendingRules: new Map(),
		ruleDiagnostics: new Map(),
		groupRules: new Map(),
		copies: new Map(),
		copyReferences: new WeakMap(),
		entry: null,
		source: base,
		evaluatedExternals: new Set(),
		layer: undefined
	};
	const prev = currentContext;
	currentContext = ctx;
	try {
		const result = fn(ctx);
		return { result, ctx };
	} finally {
		currentContext = prev;
	}
}

type BaseKind<Base extends GrammarJson = GrammarJson> = Base extends {
	readonly rules: infer R;
}
	? keyof R & string
	: keyof Base & string;

export type GroupsConfig = Partial<Record<string, RuleFn>>;

export type EditsConfig<Base extends GrammarJson = GrammarJson> = [GrammarRule] extends [
	Base['rules'][keyof Base['rules']]
]
	? Partial<Record<BaseKind<Base>, PatchEntry>>
	: Base extends { readonly rules: infer R }
		? { readonly [K in keyof R]?: TransformPatchMap | readonly TransformPatchMap[] }
		: Partial<Record<BaseKind<Base>, PatchEntry>>;

export type PatchEntry = PatchMap | readonly PatchMap[];

export type PatchMap = Record<string, unknown>;

type RulesOf<B> = B extends { readonly rules: infer R } ? R : never;

type PathModeValue = ((...args: never[]) => unknown) | { readonly __sittirPlaceholder: (typeof PATH_MODE_PLACEHOLDERS)[number] };

type RunsFlat<M> = true extends {
	readonly [K in keyof M]: `${K & (string | number)}` extends `-${string}`
		? true
		: `${K & (string | number)}` extends `${bigint}`
			? [Extract<M[K], PathModeValue>] extends [never]
				? false
				: true
			: true;
}[keyof M]
	? false
	: true;

type PatchKeyCheck<Rule, M, Minted extends string, Rules, Replaced extends string = never> = [RunsFlat<M>, PeelPrec<Rule>] extends [
	true,
	{ readonly type: 'CHOICE' } | { readonly content: unknown }
]
	? M
	: {
			readonly [Path in keyof M]: Path extends string | number
				? string extends Path
					? M[Path]
					: `${Path}` extends typeof EVERY_ARM_KEY
						? M[Path]
						: '.' extends Replaced
							? M[Path]
							: `${Path}` extends `${Replaced}/${string}`
								? M[Path]
								: IsPath<Rule, `${Path}`, Minted, Rules> extends true
									? M[Path]
									: { readonly 'edits: no such path in this rule': `${Path}` }
				: M[Path];
		};

type ReplacedKeys<M> = M extends unknown
	? {
			readonly [K in keyof M]: M[K] extends ((...args: never[]) => unknown) | { readonly type: string } | string ? `${K & (string | number)}` : never;
		}[keyof M]
	: never;

type MintedLabels<M> = M extends unknown
	? {
			readonly [K in keyof M]: M[K] extends { readonly name: infer N extends string }
				? M[K] extends { readonly __sittirPlaceholder: 'field' } | { readonly type: 'FIELD' }
					? N
					: never
				: never;
		}[keyof M]
	: never;

type CheckMaps<Rule, E extends readonly unknown[], Minted extends string, Rules, Replaced extends string = never> = E extends readonly [
	infer Head,
	...infer Tail
]
	? readonly [PatchKeyCheck<Rule, Head, Minted, Rules, Replaced>, ...CheckMaps<Rule, Tail, Minted | MintedLabels<Head>, Rules, Replaced | ReplacedKeys<Head>>]
	: readonly [];

type PatchEntryCheck<Rule, E, Rules> = E extends readonly unknown[]
	? number extends E['length']
		? { readonly [I in keyof E]: PatchKeyCheck<Rule, E[I], MintedLabels<E[number]>, Rules, ReplacedKeys<E[number]>> }
		: CheckMaps<Rule, E, never, Rules>
	: PatchKeyCheck<Rule, E, never, Rules>;

export type IsShaped<B> = 0 extends 1 & B ? false : [GrammarRule] extends [RulesOf<B>[keyof RulesOf<B>]] ? false : true;

export type EditsCheck<B, P, Reauthored extends PropertyKey = never> = IsShaped<B> extends false
	? unknown
	: {
			readonly [K in keyof P]: K extends (string extends Reauthored ? never : Reauthored)
				? P[K]
				: K extends keyof RulesOf<B>
					? PatchEntryCheck<RulesOf<B>[K], P[K], RulesOf<B>>
					: P[K];
		};

type DeclaredLabels<O> = {
	[K in Exclude<keyof O, typeof LABELS_KEY | typeof INDENT_KEY> & string]: `${K}/${keyof O[K] & string}`;
}[Exclude<keyof O, typeof LABELS_KEY | typeof INDENT_KEY> & string];

type PreferencePathCheck<M> = {
	readonly [Path in keyof M]: Path extends string
		? string extends Path
			? M[Path]
			: IsPreferencePath<Path> extends true
				? M[Path]
				: { readonly 'options: not a path': Path }
		: M[Path];
};

type LabelsCheck<B, O, M> = {
	readonly [Address in keyof M]: Address extends string
		? string extends Address
			? M[Address]
			: IsPreferencePath<Address> extends false
				? { readonly 'options: _labels address is not a path': Address }
				: M[Address] extends DeclaredLabels<O>
					? M[Address] extends `${infer Root}/${string}`
						? IsShaped<B> extends true
							? Root extends keyof RulesOf<B>
								? { readonly "options: a label's kind is virtual, this names a real kind": Root }
								: M[Address]
							: M[Address]
						: M[Address]
					: { readonly 'options: _labels names no declared label': M[Address] }
		: M[Address];
};

export type OptionsCheck<B, O> = {
	readonly [K in keyof O]: K extends typeof LABELS_KEY
		? LabelsCheck<B, O, O[K]>
		: K extends typeof INDENT_KEY
			? PreferencePlaceholder
			: PreferencePathCheck<O[K]>;
};

export type ShapedSymbols<B extends GrammarJson> = {
	readonly [R in keyof B['rules'] & string]: SymbolRule<R>;
} & {
	readonly [name: string]: SymbolRule<string>;
};

export type WireConfig<B extends GrammarJson, NewRules extends string = string> = Omit<
	Grammar<NewRules, keyof B['rules'] & string>,
	'rules' | 'conflicts' | 'extras'
> & {
	readonly extras?: ($: ShapedSymbols<B>, previous?: readonly GrammarRule[]) => readonly AuthoringRule[];
	readonly conflicts?: (
		$: ShapedSymbols<B>,
		previous: readonly (readonly AuthoringRule[])[]
	) => readonly (readonly AuthoringRule[])[];
	readonly rules?: {
		readonly [K in keyof B['rules'] & string]?: ($: ShapedSymbols<B>, previous: B['rules'][K]) => unknown;
	} & {
		readonly [name: string]: ($: ShapedSymbols<B>, previous?: any) => unknown;
	};
	readonly factoryInline?: ($: ShapedSymbols<B>) => unknown[];
	readonly groups?: Partial<Record<string, ($: ShapedSymbols<B>, previous?: GrammarRule) => unknown>>;
	readonly edits?: EditsConfig<B>;
	readonly options?: OptionsConfig;
	readonly layout?: LayoutConfig;
	readonly renderAs?: RenderAsConfig;
	readonly expectDiagnostics?: Partial<Record<string, readonly string[]>>;
	readonly expectTestFailures?: Partial<Record<string, string>>;
	readonly reparseHosts?: ReparseHostsConfig;
};

type ConflictsFn = (this: unknown, $: unknown, previous?: unknown[][]) => unknown[][];

export interface WiredOpts {
	readonly name: string;
	readonly rules: Record<string, RuleFn>;
	readonly conflicts?: ConflictsFn;
	readonly externals?: DollarFn<unknown[]>;
	readonly extras?: DollarFn<unknown[]>;
	readonly supertypes?: DollarFn<unknown[]>;
	readonly factoryInline?: DollarFn<unknown[]>;
	readonly inline?: DollarFn<unknown[]>;
	readonly word?: DollarFn<unknown>;
	readonly precedences?: DollarFn<unknown[][]>;
	readonly reserved?: Record<string, DollarFn<unknown[]>>;
	readonly __wireContext__?: WireContext;
}

type RuleFn = SittirRuleFn;
type DollarFn<T> = (this: unknown, $: unknown, previous?: T) => T;

export function wire<B extends GrammarJson = any, const P = EditsConfig<B>, const O = OptionsConfig, const Reauthored extends string = never>(
	config: WireConfig<B> & {
		readonly rules?: { readonly [K in Reauthored]: unknown };
		readonly edits?: P & NoInfer<EditsCheck<B, P, Reauthored>>;
		readonly options?: O & OptionsCheck<B, O>;
	},
	base: B,
	source: unknown = base
): WiredOpts {
	return wireImpl(config as unknown as WireConfig<any>, base, source);
}

export function wireWithoutConfig(name: string, base: GrammarResult): WiredOpts {
	return wireImpl({ name }, base, base);
}

export function wireImpl(cfg: WireConfig<any>, base: unknown, source: unknown, layer?: WireLayer, declared: EvaluatedConfig = evaluatedConfig(cfg)): WiredOpts {
	const baseArg = base as BaseArg | undefined;
	const externalNames = baseExternalNames(baseArg);
	const { renderAs, minted, whitespaceCollisions } = withEnrichedWhitespace(declared.renderAs, base);
	const upstreamSites = upstreamAliasSitesOf(baseRuleBodiesOf(baseArg), externalNames);
	const visibilityOver = (externals: ReadonlySet<string>) =>
		visibleAsOf(renderAs, { externals, minted, upstreamSites, entryAliases: { names: declared.names, anonymous: declared.anonymous } });
	const { visibleAs, problems: renderAsProblems } = visibilityOver(externalNames);
	assertNoSpacingAddressPatches(cfg.edits ?? {}, knownRuleNames(cfg, baseArg));
	assertNoDeclaredGroupPatches(cfg.edits ?? {}, cfg.groups);
	const context: WireContext = {
		deposits: new Map(),
		depositOwners: new Map(),
		mintedRules: new Map(),
		ruleBodies: new Map(),
		syntheticInline: new Set(),
		keywordMints: new Map(),
		inlineRemovals: new Set(),
		inlinedRules: new Set(),
		liftNames: new Map(),
		refineForms: new Map(),
		refineDefaults: new Map(),
		renderAs,
		visibleAs,
		renderAsProblems,
		externalNames,
		upstreamAliasKeys: new Set(upstreamSites.map(externalAliasKey)),
		upstreamAliasSites: upstreamSites,
		externalAliases: new Map(),
		whitespaceCollisions,
		expectDiagnostics: cfg.expectDiagnostics,
		expectTestFailures: cfg.expectTestFailures,
		reparseHosts: cfg.reparseHosts,
		options: cfg.options,
		layout: cfg.layout,
		currentRuleKind: null,
		enclosingLifts: [],
		currentDollar: undefined,
		inlineWrites: new WeakMap(),
		applyingEntries: false,
		authoredRuleNames: new Set(Object.keys(cfg.rules ?? {})),
		...declaredRuleCauses(cfg.rules ?? {}),
		...declaredReservedCauses(cfg.reserved ?? {}),
		bindingEffects: [],
		extraRuleNames: new Set(),
		flattenedParents: new Set(),
		aliasTargets: new Set(),
		editedMints: new Set(),
		automaticVariants: seedAutomaticVariants(base),
		baseRuleBodies: baseRuleBodiesOf(baseArg),
		upstreamRuleBodies: layer?.enrichedUpstream?.ruleBodies ?? baseRuleBodiesOf(baseArg),
		upstreamMints: layer?.enrichedUpstream?.mints ?? getEnrichMints(base),
		upstreamNames: layer?.enrichedUpstream?.names ?? unrenamed(baseRuleBodiesOf(baseArg)),
		baseCopyMints: new Map(),
		textTokens: getEnrichTextTokens(base),
		symbols: baseSymbolSourceOf(baseArg),
		baseSupertypeNames: baseSupertypeNamesOf(baseArg),
		liftBodies: new Map(),
		liftHolders: liftHoldersOf(baseRuleBodiesOf(baseArg)),
		liftReads: new Map(),
		evaluating: null,
		liftClaims: new Map(),
		renamedFields: new Map(),
		liftVersions: new Map(),
		liftCopies: new Map(),
		elementSupertypes: getEnrichElementSupertypes(base),
		activePatchSites: [],
		activeEntryPath: null,
		editing: [],
		entering: new Set(),
		layerBodies: new Map(),
		pendingRules: new Map(),
		ruleDiagnostics: new Map(),
		groupRules: new Map(),
		copies: new Map(),
		copyReferences: new WeakMap(),
		entry: null,
		source,
		evaluatedExternals: new Set(),
		layer
	};

	const edits = cfg.edits ?? {};
	const outRules: Record<string, RuleFn> = { ...cfg.rules } as Record<string, RuleFn>;

	const mintEdits = composeOrSynthesizePatchedParents(outRules, edits, context);
	injectPlaceholderHiddenRules(outRules, edits, context, baseExternalNames(baseArg), knownRuleNames(cfg, baseArg));
	for (const [kind, entry] of mintEdits) outRules[kind] = buildPatchedParentFn(kind, patchSetsOf(entry), undefined, context);
	for (const name of context.textTokens.keys()) outRules[name] ??= makeDeferredContentFn(context, name);
	for (const baseName of Object.keys(context.baseRuleBodies)) {
		if (!(baseName in outRules)) outRules[baseName] = passthroughBaseRuleFn;
	}
	wrapAllRuleFns(outRules, context);
	memoizeLayerRules(outRules, context);
	applyWirePatternReplacement(outRules, context.authoredRuleNames, declared.patterns, context);
	applyWireVisibleExternalsRewrite(outRules, context, cfg.externals !== undefined);

	if (baseArg) {
		for (const name of getEnrichHiddenSubsequences(base)) {
			context.syntheticInline.add(name);
		}
		for (const name of getEnrichFieldBackings(base)) {
			context.syntheticInline.add(name);
		}
		for (const name of getEnrichVisibleSubsequenceSources(base)) {
			context.inlineRemovals.add(name);
		}
		applyWirePatternReplacement(outRules, context.authoredRuleNames, declared.patterns, context);
	}
	recordAliasTargets(outRules, context);
	const settleVisibility = (evaluated: ReadonlySet<string>): void => {
		const settled = visibilityOver(evaluated);
		context.visibleAs = settled.visibleAs;
		context.renderAsProblems = settled.problems;
	};
	const externals = evaluatingExternals(cfg, outRules, { base: baseArg, context }, settleVisibility, [
		(bodies) =>
			divergeSharedLifts(bodies, context.liftVersions, {
				symbols: context.symbols(),
				hidden: getEnrichHiddenSubsequences(base),
				declare: (name, copy) => {
					context.liftCopies.set(name, copy);
					recordDepositOwner(context, name, copy.holder);
					if (context.syntheticInline.has(copy.lift)) context.syntheticInline.add(name);
					outRules[name] = evaluatedRuleOf(name, context);
				},
				refuse: (lift, editors) => recordRefusal(context, cfg.name, sharedLiftRefusal(lift, editors))
			}),
		(bodies) => resolveLiftNames(bodies, context.liftNames, getEnrichMints(base), context.evaluatedExternals),
		(bodies) => resolveKeywordNames(bodies, context),
		(bodies) => refuseFoldedDisplays(bodies, context)
	]);
	returnEvaluatedBodies(outRules, context);

	const inline = wrapInlineCallback(cfg.inline as DollarFn<unknown[]> | undefined, context);
	const supertypes = wrapSupertypesCallback(evaluatedList('supertypes', context) as DollarFn<unknown[]>, context);

	const renamedCallbacks = Object.fromEntries(
		(['extras', 'precedences'] as const)
			.filter((key) => key in cfg || baseDeclares(baseArg, key))
			.map((key) => [key, renamingCallback(key === 'precedences' ? mintRankedLevels(evaluatedList(key, context), context, baseArg) : evaluatedList(key, context), renameNameList, context)])
	);
	const wired = {
		...cfg,
		rules: outRules,
		...renamedCallbacks,
		externals,
		...(cfg.reserved === undefined ? {} : { reserved: renamingReserved(cfg.reserved, context) }),
		...renamingWord(cfg.word as DollarFn<unknown> | undefined, baseWordOf(baseArg), context),
		conflicts: undefined,
		inline: renamingCallback(inline, renameNameList, context),
		supertypes: renamingCallback(supertypes, renameNameList, context)
	} as unknown as WiredOpts;
	Object.defineProperty(wired, '__wireContext__', {
		value: context,
		enumerable: false,
		configurable: true
	});
	return wired;
}

function refuseFoldedDisplays(bodies: ReadonlyMap<string, unknown>, context: WireContext): void {
	for (const [rule, displays] of foldedDisplays(bodies))
		recordRefusal(context, context.layer?.name ?? '', {
			code: 'hidden-display-fold',
			ownerKind: rule,
			message: `'${rule}' is shown as ${displays.map((display) => `'${display}'`).join(' and ')}: a hidden rule takes one display, and a site that shows it as another shows a copy of it`,
			details: { kind: rule, displays }
		});
}

export function protectedWireRuleNames(context: WireContext): string[] {
	return [...context.deposits.keys(), ...Object.keys(context.renderAs ?? {})];
}

function declaredCauses(declared: Readonly<Record<string, unknown>>): { readonly causes: Map<string, RuleCauseDeclaration>; readonly undeclared: Set<string> } {
	const causes = new Map<string, RuleCauseDeclaration>();
	const undeclared = new Set<string>();
	for (const [name, fn] of Object.entries(declared)) {
		const declaration = ruleCauseOf(fn);
		if (declaration === undefined) undeclared.add(name);
		else causes.set(name, declaration);
	}
	return { causes, undeclared };
}

function declaredRuleCauses(rules: Record<string, RuleFn>): Pick<WireContext, 'ruleCauses' | 'undeclaredRules' | 'patchSites'> {
	const { causes: ruleCauses, undeclared: undeclaredRules } = declaredCauses(rules);
	const patchSites = new Map<string, PatchSite>();
	for (const [name, declaration] of ruleCauses) {
		const fields = declaration.kind === 'reauthored' ? declaration.fields : undefined;
		for (const [path, field] of Object.entries(fields ?? {})) {
			const site: PatchSite = { ownerKind: name, path, form: 'field', name: field };
			patchSites.set(patchSiteKey(site), site);
		}
	}
	return { ruleCauses, undeclaredRules, patchSites };
}

function declaredReservedCauses(reserved: Readonly<Record<string, unknown>>): Pick<WireContext, 'reservedCauses' | 'undeclaredReserved'> {
	const { causes: reservedCauses, undeclared: undeclaredReserved } = declaredCauses(reserved);
	return { reservedCauses, undeclaredReserved };
}

function baseWordOf(base: BaseArg | undefined): string | undefined {
	const word = ((base?.grammar ?? base) as { word?: unknown } | undefined)?.word;
	return typeof word === 'string' ? word : undefined;
}

function renamingWord(user: DollarFn<unknown> | undefined, baseWord: string | undefined, context: WireContext): { word?: DollarFn<unknown> } {
	if (user !== undefined) return { word: renamingCallback(user, renameNameList, context) };
	if (baseWord === undefined) return {};
	return {
		word: function renamedBaseWord(this: unknown, $: unknown) {
			return ($ as Record<string, unknown>)[renameNameList(baseWord, liftRenames(context.liftNames)) as string];
		}
	};
}

function renamingReserved(reserved: unknown, context: WireContext): unknown {
	if (reserved === null || typeof reserved !== 'object' || Array.isArray(reserved)) return reserved;
	return Object.fromEntries(
		Object.entries(reserved as Record<string, unknown>).map(([contextName, list]) => [
			contextName,
			typeof list === 'function'
				? renamingCallback(list as () => unknown, renameRule, context)
				: renameRule(list, liftRenames(context.liftNames))
		])
	);
}

function baseDeclares(base: BaseArg | undefined, key: string): boolean {
	const grammar = (base?.grammar ?? base) as Record<string, unknown> | undefined;
	return grammar?.[key] !== undefined;
}

export function layerSymbols(): ShapedSymbols<GrammarJson>;
export function layerSymbols(names: ReadonlySet<string>): Record<string, unknown>;
export function layerSymbols(names?: ReadonlySet<string>): Record<string, unknown> {
	const symbol = nativeRuleFn<(name: string) => unknown>('sym');
	return new Proxy({} as Record<string, unknown>, {
		get(_target, name) {
			if (typeof name !== 'string') return undefined;
			if (names === undefined || names.has(name)) return symbol(name);
			return Object.assign(new ReferenceError(`Undefined symbol '${name}'`), { symbol: symbol(name) });
		}
	});
}

interface WireEntryCtx {
	readonly base: BaseArg | undefined;
	readonly context: WireContext;
}

function sharedLiftRefusal(lift: string, editors: readonly string[]): WireNotice {
	const [first, second] = editors.map((editor) => `'${editor}'`);
	return {
		code: 'edit-site-conflict',
		ownerKind: editors.at(-1)!,
		message: `edits: ${first} and ${second} share '${lift}' and change it differently, so one would get the other's edit; write what both should have as an edit of '${lift}' itself`,
		details: { rule: lift, editors }
	};
}

function evaluatingExternals(
	cfg: WireConfig<any>,
	rules: Readonly<Record<string, RuleFn>>,
	ctx: WireEntryCtx,
	settleVisibility: (externals: ReadonlySet<string>) => void,
	operations: readonly ((bodies: Map<string, unknown>) => void)[]
): DollarFn<unknown> {
	const { context } = ctx;
	const user = cfg.externals as DollarFn<unknown> | undefined;
	const callbacks = Object.entries(rules);
	return function evaluatingExternals(this: unknown, $: unknown, previous?: unknown) {
		if (context.evaluatedBodies !== undefined) throw new Error('wire: the runtime called externals twice, and wire evaluates its rules once');
		const value = user === undefined ? previous : user.call(this, $, previous);
		context.evaluatedExternals = symbolNamesOf(value);
		assertNoRenamedExternal(context.evaluatedExternals, context.liftNames);
		settleVisibility(context.evaluatedExternals);
		const symbols = layerSymbols(
			new Set([...callbacks.map(([name]) => name), ...Object.keys(context.baseRuleBodies), ...context.evaluatedExternals])
		);
		evaluateWireLists(cfg, { ...ctx, symbols });
		settleGroups(context, cfg.name, symbols);
		const bodies = new Map<string, unknown>();
		for (const [name, callback] of callbacks) {
			if (context.editedMints.has(name) && context.deposits.get(name) === undefined) refuseEditSite(name, cfg, ctx);
			else {
				const body = callback.call(symbols, symbols, context.baseRuleBodies[name]);
				if (!isOwnCopyReference(context, name, body)) bodies.set(name, body);
			}
		}
		for (const [name, body] of context.deposits) if (!bodies.has(name) && !Object.hasOwn(context.baseRuleBodies, name)) bodies.set(name, body);
		for (const operation of operations) operation(bodies);
		context.evaluatedBodies = bodies;
		return value;
	};
}

function isOwnCopyReference(context: WireContext, name: string, body: unknown): boolean {
	if (!context.copies.has(name)) return false;
	const reference = body as { readonly type?: string; readonly name?: string; readonly content?: { readonly type?: string; readonly name?: string } } | null;
	const symbol = reference?.type === 'ALIAS' ? reference.content : reference;
	return symbol?.type === 'SYMBOL' && symbol.name === name;
}

function refuseEditSite(kind: string, cfg: WireConfig<any>, ctx: WireEntryCtx): void {
	recordRefusal(ctx.context, cfg.name, {
		code: 'edit-site-missing',
		ownerKind: kind,
		message: `edits: '${kind}' names no rule of the base or of the layer's rules:, nor a kind the layer minted before it evaluated '${kind}'`,
		details: { kind }
	});
}

export interface WireNotice {
	readonly code: string;
	readonly ownerKind: string;
	readonly message: string;
	readonly details: Record<string, unknown>;
}

function recordRefusal(context: WireContext | null, grammar: string, { code, ownerKind, message, details }: WireNotice): void {
	if (context?.layer === undefined) throw new Error(message);
	context.layer.diagnostics.push({ scope: 'grammar', code, severity: 'fail', canProceed: false, grammar, ownerKind, message, details });
}

export function wireRefuse(refusal: WireNotice): void {
	recordRefusal(currentContext, currentContext?.layer?.name ?? '', refusal);
}

export function wireWarn(notice: WireNotice): void {
	recordNotice('warning', notice);
}

export function wireInfo(notice: WireNotice): void {
	recordNotice('info', notice);
}

function recordNotice(severity: 'warning' | 'info', { code, ownerKind, message, details }: WireNotice): void {
	const layer = currentContext?.layer;
	layer?.diagnostics.push({ scope: 'grammar', code, severity, canProceed: true, grammar: layer.name, ownerKind, message, details });
}

function aboveFirstLayer(context: WireContext | null): context is WireContext {
	return context?.layer !== undefined && context.layer.depth !== 1;
}

export function wireAliasTargetIssue(to: string): string | undefined {
	const context = currentContext;
	if (!aboveFirstLayer(context)) return undefined;
	return Object.hasOwn(context.baseRuleBodies, to) ? 'the grammar already names the target' : undefined;
}

export function wireSiteFlipIssue(before: string, after: string): string | undefined {
	if (!aboveFirstLayer(currentContext)) return undefined;
	return isParserHiddenName(before) !== isParserHiddenName(after) ? 'flips hiddenness' : undefined;
}

function queuedEditOwner(context: WireContext | null): string | null | undefined {
	return context?.editing.at(-1) ?? context?.currentRuleKind;
}

export function wireQueueLead(entry: LeadPlaceholder): void {
	const list = queuedEditOwner(currentContext);
	if (currentContext?.layer === undefined || list === null || list === undefined)
		throw new Error(`lead('${entry.item}', '${entry.field}'): a lead entry applies in a layer pass, as the '.' entry of a list kind`);
	currentContext.layer.leads.push({ list, item: entry.item, field: entry.field, admits: entry.admits });
}

export function wireQueueRename(entry: RenamePlaceholder): void {
	const from = queuedEditOwner(currentContext);
	if (currentContext?.layer === undefined || from === null || from === undefined)
		throw new Error(`rename('${entry.to}'): a rename entry applies in a layer pass, as the '.' entry of a kind`);
	currentContext.layer.renames.push({ from, to: entry.to });
}

export function wireQueueMerge(entry: MergePlaceholder): void {
	if (currentContext?.layer === undefined)
		throw new Error(`merge('${entry.name}'): a merge entry applies in a layer pass, as the '.' entry of a kind`);
	currentContext.layer.merges.push({ name: entry.name, kinds: entry.kinds });
}

export function wireQueueNarrow(entry: NarrowPlaceholder, path: string): void {
	const owner = queuedEditOwner(currentContext);
	if (currentContext?.layer === undefined || owner === null || owner === undefined)
		throw new Error(`narrow at '${path}': a narrow entry applies in a layer pass, as an edits entry`);
	currentContext.layer.narrows.push({ owner, path, direction: entry.direction, admits: entry.admits });
}

function evaluateWireLists(cfg: WireConfig<any>, ctx: WireEntryCtx & { readonly symbols: Record<string, unknown> }): void {
	const { base, context, symbols: $ } = ctx;
	const evaluated = (key: keyof WireLists, previous: unknown): unknown => {
		const own = cfg[key] as DollarFn<unknown> | undefined;
		return own === undefined ? previous : own.call($, $, previous ?? []);
	};
	const lists: WireLists = {
		extras: evaluated('extras', baseListOf(base, 'extras')),
		supertypes: evaluated('supertypes', namedSymbols(baseListOf(base, 'supertypes'))),
		precedences: normalizedPrecedences(evaluated('precedences', baseListOf(base, 'precedences')))
	};
	context.lists = lists;
	context.extraRuleNames = extraRuleNamesOf(lists, base);
}

function normalizedPrecedences(groups: unknown): unknown {
	return Array.isArray(groups)
		? groups.map((group: unknown) => (Array.isArray(group) ? group.map((entry: unknown) => precedenceEntryOf(entry) ?? entry) : group))
		: groups;
}

function evaluatedList(key: keyof WireLists, context: WireContext): DollarFn<unknown> {
	return function evaluatedList() {
		if (context.lists === undefined)
			throw new Error(
				`wire: the runtime asked for ${key} before it called externals, where wire evaluates its lists; the call order was verified against tree-sitter ${VERIFIED_TREE_SITTER}`
			);
		return context.lists[key];
	};
}

export function namedSymbols(names: unknown): unknown[] {
	const symbol = nativeRuleFn<(name: string) => unknown>('sym');
	return (Array.isArray(names) ? names : []).map((name) => (typeof name === 'string' ? symbol(name) : name));
}

function returnEvaluatedBodies(rules: Record<string, RuleFn>, context: WireContext): void {
	for (const name of Object.keys(rules)) rules[name] = evaluatedRuleOf(name, context);
}

function evaluatedRuleOf(name: string, context: WireContext): RuleFn {
	return function evaluatedRule(_$, previous) {
		if (previous !== undefined && previous !== context.baseRuleBodies[name]) {
			throw new Error(`wire: the base body the grammar runtime passes for '${name}' is not the one wire holds`);
		}
		if (context.evaluatedBodies === undefined) {
			throw new Error(
				`wire: the runtime asked for '${name}' before it called externals, where wire evaluates its rules; the call order was verified against tree-sitter ${VERIFIED_TREE_SITTER}`
			);
		}
		return context.evaluatedBodies.get(name);
	};
}

function renamingCallback<F extends (...args: never[]) => unknown>(
	user: F | undefined,
	rename: (value: unknown, renames: ReadonlyMap<string, string>) => unknown,
	context: WireContext
): DollarFn<unknown> {
	return function renamed(this: unknown, $: unknown, previous?: unknown) {
		const value = user === undefined ? previous : (user as unknown as (d: unknown, p?: unknown) => unknown).call(this, $, previous);
		return rename(value, liftRenames(context.liftNames));
	} as unknown as DollarFn<unknown>;
}

const MAX_LEVEL_COPIES = 256;

function mintOwnerEdges(context: WireContext, base: BaseArg | undefined, shown: (name: string) => string): ReadonlyMap<string, readonly string[]> {
	const edges = new Map<string, string[]>();
	const add = (owner: string, mint: string): void => {
		if (shown(owner) === shown(mint)) return;
		const mints = edges.get(shown(owner)) ?? [];
		if (!mints.includes(shown(mint))) edges.set(shown(owner), [...mints, shown(mint)]);
	};
	for (const [mint, origin] of getEnrichRuleOrigins(base)) for (const owner of mintOwnersOf(origin)) add(owner, mint);
	for (const [mint, owners] of context.depositOwners) for (const owner of owners) add(owner, mint);
	for (const copy of context.copies.values()) if (copy.part === '.') for (const mint of edges.get(shown(copy.source)) ?? []) add(copy.copy, mint);
	return edges;
}

type InlineClosure = (rule: string) => ReadonlySet<string>;

function inlineClosures(bodies: ReadonlyMap<string, unknown>, inlined: ReadonlySet<string>): InlineClosure {
	const closures = new Map<string, ReadonlySet<string>>();
	return function inlineClosureOf(rule: string): ReadonlySet<string> {
		const known = closures.get(rule);
		if (known !== undefined) return known;
		const closure = new Set([rule]);
		const visit = (name: string): void => {
			const refs = new Set<string>();
			collectSymbolRefs(bodies.get(name), refs);
			for (const ref of refs)
				if (inlined.has(ref) && !closure.has(ref)) {
					closure.add(ref);
					visit(ref);
				}
		};
		visit(rule);
		closures.set(rule, closure);
		return closure;
	};
}

function splicedMintOwnerEdges(
	edges: ReadonlyMap<string, readonly string[]>,
	rules: readonly string[],
	inlined: ReadonlySet<string>,
	inlineClosureOf: InlineClosure
): ReadonlyMap<string, readonly string[]> {
	const spliced = new Map<string, readonly string[]>();
	const add = (owner: string, mints: readonly string[]): void => {
		const held = spliced.get(owner) ?? [];
		spliced.set(owner, [...held, ...mints.filter((mint) => mint !== owner && !held.includes(mint))]);
	};
	for (const [owner, mints] of edges)
		if (!inlined.has(owner)) add(owner, mints);
		else for (const caller of rules) if (!inlined.has(caller) && inlineClosureOf(caller).has(owner)) add(caller, mints);
	return spliced;
}

function reachedMintOwnerEdges(
	edges: ReadonlyMap<string, readonly string[]>,
	bodies: ReadonlyMap<string, unknown>,
	inlineClosureOf: InlineClosure
): ReadonlyMap<string, readonly string[]> {
	const reachedBy = new Map(
		[...edges.keys()].map((owner) => {
			const own = new Set(mintsOf(owner, edges));
			const reached = new Set<string>();
			const visit = (rule: string): void => {
				const refs = new Set<string>();
				for (const spliced of inlineClosureOf(rule)) collectSymbolRefs(bodies.get(spliced), refs);
				for (const ref of refs)
					if (own.has(ref) && !reached.has(ref)) {
						reached.add(ref);
						visit(ref);
					}
			};
			visit(owner);
			return [owner, [...reached]] as const;
		})
	);
	const minted = new Set([...edges.values()].flat());
	const anchored = new Set([...edges.keys()].filter((owner) => !minted.has(owner)));
	for (const owner of anchored) for (const mint of reachedBy.get(owner) ?? []) if (edges.has(mint)) anchored.add(mint);
	return new Map([...anchored].map((owner) => [owner, reachedBy.get(owner) ?? []]));
}

function mintsOf(owner: string, edges: ReadonlyMap<string, readonly string[]>): readonly string[] {
	const found = new Set<string>();
	const visit = (name: string): void => {
		for (const mint of edges.get(name) ?? [])
			if (mint !== owner && !found.has(mint)) {
				found.add(mint);
				visit(mint);
			}
	};
	visit(owner);
	return [...found].sort();
}

function levelCombinations(choices: readonly (readonly unknown[])[]): unknown[][] {
	return choices.reduce<unknown[][]>((partial, options) => partial.flatMap((prefix) => options.map((option) => [...prefix, option])), [[]]);
}

function rankedRuleOf(entry: unknown): string | undefined {
	const listed = precedenceEntryOf(entry);
	return listed?.type === SYMBOL ? listed.name : undefined;
}

function namedLevelOf(entry: unknown): string | undefined {
	const listed = precedenceEntryOf(entry);
	return listed?.type === STRING ? listed.value : undefined;
}

function precedenceNamesIn(rule: unknown, names: Set<string> = new Set()): Set<string> {
	if (rule === null || typeof rule !== 'object') return names;
	const { type, value, content, members } = rule as { type?: unknown; value?: unknown; content?: unknown; members?: unknown };
	if (typeof type === 'string' && isPrecWrapperType(type) && typeof value === 'string') names.add(value);
	precedenceNamesIn(content, names);
	if (Array.isArray(members)) for (const member of members) precedenceNamesIn(member, names);
	return names;
}

function mintRankedLevels(list: DollarFn<unknown>, context: WireContext, base: BaseArg | undefined): DollarFn<unknown> {
	return function ranked(this: unknown, $: unknown, previous?: unknown) {
		const levels = (list as unknown as (d: unknown, p?: unknown) => unknown).call(this, $, previous);
		const bodies = context.evaluatedBodies;
		if (!Array.isArray(levels) || bodies === undefined) return levels;
		const renames = liftRenames(context.liftNames);
		const shown = (name: string): string => renames.get(name) ?? name;
		const rankedName = (entry: unknown): string | undefined => {
			const rule = rankedRuleOf(entry);
			return rule === undefined ? undefined : shown(rule);
		};
		const inlined = new Set([...context.inlinedRules].map(shown));
		const inlineClosureOf = inlineClosures(bodies, inlined);
		const recorded = mintOwnerEdges(context, base, shown);
		const edges = reachedMintOwnerEdges(splicedMintOwnerEdges(recorded, [...bodies.keys()], inlined, inlineClosureOf), bodies, inlineClosureOf);
		const live = (rule: string): boolean => {
			const body = bodies.get(rule);
			return body !== undefined && !isBlank(body);
		};
		const reduces = (mint: string): boolean => live(mint) && !inlined.has(mint);
		const mints = new Set([...recorded.values()].flat());
		const staleCopy = (level: unknown): boolean =>
			Array.isArray(level) && level.some((entry: unknown) => {
				const rule = rankedName(entry);
				return rule !== undefined && mints.has(rule) && !live(rule);
			});
		const refuse = (code: string, owner: string, message: string, details: Record<string, unknown>): void => {
			if (context.layer !== undefined) recordRefusal(context, context.layer.name, { code, ownerKind: owner, message, details });
		};
		const ownersOf = new Map<string, string[]>();
		for (const [owner, owned] of edges) for (const mint of owned) ownersOf.set(mint, [...(ownersOf.get(mint) ?? []), owner]);
		const rankOf = (rule: string, seen: ReadonlySet<string> = new Set()): ReadonlySet<string> => {
			const ranks = new Set<string>(
				levels.flatMap((level: unknown, index: number) =>
					Array.isArray(level) ? level.flatMap((entry: unknown, position: number) => (rankedName(entry) === rule ? [`${index}:${position}`] : [])) : []
				)
			);
			for (const owner of ownersOf.get(rule) ?? []) if (!seen.has(owner)) for (const rank of rankOf(owner, new Set([...seen, rule]))) ranks.add(rank);
			return ranks;
		};
		const rankKey = (rule: string): string => [...rankOf(rule)].sort().join(',');
		const refused = new Set<string>();
		for (const [mint, owners] of ownersOf) {
			if (owners.length < 2 || !reduces(mint) || new Set(owners.map(rankKey)).size < 2) continue;
			refused.add(mint);
			refuse(
				'precedence-mint-shared-by-owners',
				owners[0]!,
				`'${mint}' holds productions of ${owners.map((owner) => `'${owner}'`).join(' and ')}, which the precedences rank differently: one reduction cannot be ranked as each of them`,
				{ mint, owners, ranks: owners.map(rankKey) }
			);
		}
		const seen = new Set<string>();
		const once = (level: unknown): boolean => {
			const key = JSON.stringify(level);
			if (seen.has(key)) return false;
			seen.add(key);
			return true;
		};
		return levels.filter((level: unknown) => !staleCopy(level)).flatMap((level: unknown): unknown[] => {
			if (!Array.isArray(level)) return [level];
			const minted = level.map((entry: unknown) => {
				const owner = rankedName(entry);
				return owner === undefined ? [] : mintsOf(owner, edges).filter((mint) => reduces(mint) && !refused.has(mint));
			});
			const copies = minted.reduce((product, mints) => product * (1 + mints.length), 1) - 1;
			if (copies === 0) return [level];
			const names = level.map((entry: unknown) => rankedName(entry) ?? namedLevelOf(entry) ?? '?');
			const named = new Set(level.flatMap((entry: unknown) => namedLevelOf(entry) ?? []));
			for (const [index, mints] of minted.entries()) {
				const owner = rankedName(level[index])!;
				if (mints.length === 0) continue;
				const carried = [owner, ...mints].flatMap((rule) => [...inlineClosureOf(rule)].flatMap((spliced) => [...precedenceNamesIn(bodies.get(spliced))]));
				const clash = carried.find((name) => named.has(name));
				if (clash !== undefined) {
					refuse(
						'precedence-level-mixed-mint',
						owner,
						`the precedences level [${names.join(', ')}] ranks '${owner}' by name and also holds the named level '${clash}' that '${owner}' or its mints carry: a copy per mint would rank two of them strictly where upstream ties them`,
						{ level: names, owner, named: clash, mints }
					);
					return [level];
				}
			}
			if (copies > MAX_LEVEL_COPIES) {
				const owner = minted.findIndex((mints) => mints.length > 0);
				refuse(
					'precedence-level-copies-over-budget',
					rankedName(level[owner])!,
					`the precedences level [${names.join(', ')}] would need ${copies} copies to rank its owners' mints, over the ${MAX_LEVEL_COPIES} a level may take`,
					{ level: names, copies, budget: MAX_LEVEL_COPIES }
				);
				return [level];
			}
			const choices = level.map((entry: unknown, index: number) => [entry, ...minted[index]!.map((mint) => ({ type: SYMBOL, name: mint }))]);
			return levelCombinations(choices).filter((combination) => {
				const ranks = combination.flatMap((entry) => rankedName(entry) ?? []);
				return new Set(ranks).size === ranks.length;
			});
		}).filter(once);
	} as unknown as DollarFn<unknown>;
}

function knownRuleNames(cfg: WireConfig<any>, base: BaseArg | undefined): ReadonlySet<string> {
	const baseRules = baseRulesOf<unknown>(base) ?? {};
	return new Set([...Object.keys(cfg.rules ?? {}), ...Object.keys(cfg.groups ?? {}), ...Object.keys(baseRules)]);
}

function isRetiredAddressKey(key: string, rules: ReadonlySet<string>): boolean {
	if (rules.has(key) || rules.has(`_${key}`)) return false;
	return parseSpacingAddress(key) !== undefined;
}

function assertNoSpacingAddressPatches(edits: EditsConfig, rules: ReadonlySet<string>): void {
	for (const key of Object.keys(edits)) {
		if (!edits[key]) continue;
		if (isRetiredAddressKey(key, rules)) {
			throw new Error(`edits: '${key}' is a spacing address; declare it under options: against the site it names`);
		}
	}
}

function declaredGroupMintName(key: string): string {
	return `_${key}`;
}

function settleGroups(context: WireContext, grammar: string, symbols: unknown): void {
	for (const [name, { key, body }] of context.groupRules) {
		const held = grammarRuleOf(context, name, symbols);
		if (held === undefined || holdsBody(held, body)) continue;
		context.groupRules.delete(name);
		recordRefusal(context, grammar, {
			code: 'rule-name-taken',
			ownerKind: key,
			message: `groups: '${key}' mints '${name}', which the grammar already names`,
			details: { rule: name, to: key }
		});
	}
}

function assertNoDeclaredGroupPatches(edits: EditsConfig, groups: GroupsConfig | undefined): void {
	for (const key of Object.keys(groups ?? {})) {
		for (const patchKey of [key, declaredGroupMintName(key)]) {
			if (!(edits as Record<string, unknown>)[patchKey]) continue;
			throw new Error(
				`edits: '${patchKey}' names the groups: declaration '${key}' — its body is declared under groups:; write the field()/variant() in that body`
			);
		}
	}
}

export function authoredFieldSites(edits: EditsConfig | undefined): ReadonlyMap<string, readonly AuthoredFieldSite[]> {
	return authoredSites(edits, isFieldPlaceholder, (path, field) => ({ path, name: field.name }));
}

export function authoredVariantSites(edits: EditsConfig | undefined): ReadonlyMap<string, SitePaths> {
	return authoredSites(edits, isVariantPlaceholder, (path) => path);
}

function authoredSites<P, S>(
	edits: EditsConfig | undefined,
	marks: (patch: unknown) => patch is P,
	siteOf: (path: readonly number[], patch: P) => S
): ReadonlyMap<string, readonly S[]> {
	const sites = new Map<string, S[]>();
	for (const [kind, entry] of Object.entries(edits ?? {})) {
		if (!entry) continue;
		for (const set of patchSetsOf(entry)) {
			for (const [key, patch] of Object.entries(set)) {
				if (!marks(patch) || key === EVERY_ARM_KEY) continue;
				const path = parsePath(key);
				const indices = path.flatMap((segment) => (segment.kind === 'index' ? [segment.value] : []));
				if (indices.length === path.length) sites.set(kind, [...(sites.get(kind) ?? []), siteOf(indices, patch)]);
			}
		}
	}
	return sites;
}

function patchSetsOf(entry: PatchEntry): readonly PatchMap[] {
	const items = Array.isArray(entry) ? entry : [entry];
	return nestVariantsByPath(items.filter((item): item is PatchMap => !isPreference(item)));
}

/**
 * A variant patched at a position INSIDE another variant's position is minted
 * inside that variant's rule, so its name composes through it:
 * `{ '2/0': variant('exception'), '2/0/0': variant('as') }` mints
 * `_except_clause_exception` and `_except_clause_exception_named`, not a flat
 * `_except_clause_as` that reads as a sibling of the group it lives in. The
 * arm keeps its own short name, so the spelling stays `exception.as`.
 */
function nestVariantsByPath(sets: readonly PatchMap[]): readonly PatchMap[] {
	const variantAt = new Map<string, VariantPlaceholder>();
	for (const set of sets) {
		for (const [key, value] of Object.entries(set)) {
			if (isVariantPlaceholder(value) && value.absent !== true) variantAt.set(key, value);
		}
	}
	if (variantAt.size < 2) return sets;
	const ancestorsOf = (key: string): readonly string[] => {
		const segments = key.split('/');
		const names: string[] = [];
		for (let i = 1; i < segments.length; i++) {
			const prefix = segments.slice(0, i).join('/');
			const outer = variantAt.get(prefix);
			if (outer !== undefined) names.push(outer.name);
		}
		return names;
	};
	return sets.map((set) => {
		let changed = false;
		const out: PatchMap = {};
		for (const [key, value] of Object.entries(set)) {
			if (!isVariantPlaceholder(value)) {
				out[key] = value;
				continue;
			}
			const nested = nestVariant(value, ancestorsOf(key));
			changed ||= nested !== value;
			out[key] = nested;
		}
		return changed ? out : set;
	});
}

function composeOrSynthesizePatchedParents(
	rules: Record<string, RuleFn>,
	edits: EditsConfig,
	context: WireContext
): [string, NonNullable<EditsConfig[string]>][] {
	const mintEdits: [string, NonNullable<EditsConfig[string]>][] = [];
	for (const [kind, entry] of Object.entries(edits)) {
		if (!entry) continue;
		if (!(kind in rules) && !(kind in context.baseRuleBodies)) {
			context.editedMints.add(kind);
			mintEdits.push([kind, entry]);
			continue;
		}
		rules[kind] = buildPatchedParentFn(kind, patchSetsOf(entry), rules[kind], context);
	}
	return mintEdits;
}

function buildPatchedParentFn(
	kind: string,
	patchSets: readonly PatchMap[],
	userFn: SittirRuleFn | undefined,
	context: WireContext
): SittirRuleFn {
	return function wiredPatchedParent($, original) {
		const base = userFn ? userFn($, original) : (context.deposits.get(kind) ?? original);
		return withDirectVariants(base, ...(patchSets as readonly Parameters<typeof transformFn>[1][]));
	};
}

function elementSupertypesOf(kind: string, context: WireContext): string[] {
	const body = context.baseRuleBodies[kind];
	if (body === undefined || context.elementSupertypes.size === 0) return [];
	const refs = new Set<string>();
	collectSymbolRefs(body, refs);
	return [...refs].filter((ref) => context.elementSupertypes.has(ref));
}

function placeholderHiddenName(value: unknown, parentKind: string): string | undefined {
	if (isFieldPlaceholder(value)) return keywordRuleName(value.name);
	if (isVariantPlaceholder(value)) return polymorphVisibleName(parentKind, variantMintName(value));
	if (isAliasPlaceholder(value)) return `_${value.name}`;
	if (isRulePlaceholder(value)) return value.name;
	return undefined;
}

interface BaseArg {
	grammar?: {
		rules?: Record<string, RuleFn>;
		externals?: unknown;
		extras?: unknown;
		precedences?: unknown;
		supertypes?: unknown;
		inline?: unknown;
		conflicts?: unknown;
	};
	rules?: Record<string, RuleFn>;
	externals?: unknown;
	extras?: unknown;
	precedences?: unknown;
	supertypes?: unknown;
	inline?: unknown;
	conflicts?: unknown;
}

export function symbolNamesOf(entries: unknown): Set<string> {
	const names = new Set<string>();
	for (const entry of Array.isArray(entries) ? entries : []) {
		if (typeof entry === 'string') {
			names.add(entry);
			continue;
		}
		const symbol = entry as { type?: unknown; name?: unknown } | null;
		if (symbol && typeof symbol === 'object' && symbol.type === 'SYMBOL' && typeof symbol.name === 'string') {
			names.add(symbol.name);
		}
	}
	return names;
}

function overriddenList(baseValue: unknown, own: unknown): unknown {
	const previous = withStringGlobalShim(() =>
		typeof baseValue === 'function'
			? (baseValue as (dollar: unknown, previous: unknown) => unknown)(makeSimpleDollarProxy(), [])
			: baseValue
	);
	return typeof own === 'function'
		? withStringGlobalShim(() =>
				(own as (dollar: unknown, previous: unknown) => unknown)(makeSimpleDollarProxy(), previous ?? [])
			)
		: (own ?? previous);
}

function baseListOf(base: BaseArg | undefined, key: 'extras' | 'supertypes' | 'precedences'): unknown {
	return overriddenList(base?.grammar?.[key] ?? base?.[key], undefined);
}

function extraRuleNamesOf(lists: WireLists, base: BaseArg | undefined): ReadonlySet<string> {
	const supertypes = symbolNamesOf(lists.supertypes);
	const rules = baseRulesOf<unknown>(base) ?? {};
	return extrasClosure(symbolNamesOf(lists.extras), supertypes, (name) => {
		if (!supertypes.has(name)) return undefined;
		const body = rules[name];
		const rule = (
			typeof body === 'function'
				? withStringGlobalShim(() => (body as (dollar: unknown, original: unknown) => unknown)(makeSimpleDollarProxy(), undefined))
				: body
		) as { type?: unknown; members?: unknown } | undefined;
		return rule?.type === 'CHOICE' ? symbolNamesOf(rule.members) : undefined;
	});
}

export function upstreamSymbolNames(base: unknown): ReadonlySet<string> {
	const arg = base as BaseArg | undefined;
	return new Set([...Object.keys(baseRulesOf<unknown>(arg) ?? {}), ...baseExternalNames(arg)]);
}

export function upstreamConflictSets(base: unknown): string[][] {
	const arg = base as BaseArg | undefined;
	const conflicts = arg?.grammar?.conflicts ?? arg?.conflicts;
	return (Array.isArray(conflicts) ? conflicts : []).map((set) => [...symbolNamesOf(set)]);
}

function baseExternalNames(base: BaseArg | undefined): ReadonlySet<string> {
	const externals = base?.grammar?.externals ?? base?.externals;
	return symbolNamesOf(
		typeof externals === 'function'
			? withStringGlobalShim(() => (externals as (dollar: unknown) => unknown)(makeSimpleDollarProxy()))
			: externals
	);
}

function injectPlaceholderHiddenRules(
	rules: Record<string, RuleFn>,
	edits: EditsConfig,
	context: WireContext,
	externals: ReadonlySet<string>,
	known: ReadonlySet<string>
): void {
	const declared = new Set<string>();
	for (const [kind, entry] of Object.entries(edits)) {
		if (!entry) continue;
		for (const patchMap of patchSetsOf(entry)) {
			for (const value of Object.values(patchMap)) {
				if (!isRulePlaceholder(value) || declared.has(value.name)) continue;
				if (known.has(value.name) || value.name in rules || externals.has(value.name)) {
					throw new Error(`rule('${value.name}'): '${value.name}' is already a rule of this grammar`);
				}
				declared.add(value.name);
			}
			const parents = [kind, ...elementSupertypesOf(kind, context)];
			const mints = Object.values(patchMap).flatMap((value) =>
				(isVariantPlaceholder(value) ? parents : [kind]).map((parent) => ({ value, hiddenName: placeholderHiddenName(value, parent) }))
			);
			const defaultAbsent = defaultAbsentVariantName(kind, patchMap);
			if (defaultAbsent !== undefined) mints.push({ value: undefined, hiddenName: defaultAbsent });
			for (const { value, hiddenName } of mints) {
				if (hiddenName === undefined || hiddenName in rules || externals.has(hiddenName)) continue;
				rules[hiddenName] = isRulePlaceholder(value) ? declaredRuleFn(value) : makeDeferredContentFn(context, hiddenName);
			}
		}
	}
}

function defaultAbsentVariantName(kind: string, patchMap: PatchMap): string | undefined {
	const variants = Object.entries(patchMap).filter((entry): entry is [string, VariantPlaceholder] => isVariantPlaceholder(entry[1]));
	if (variants.some(([, v]) => v.absent === true)) return undefined;
	const throughOptional = variants.some(([key]) => {
		if (key === EVERY_ARM_KEY) return false;
		const segs = parsePath(key);
		return segs.length === 3 && segs.every((s) => s.kind === 'index') && (segs[1] as { value: number }).value === 0;
	});
	return throughOptional ? polymorphVisibleName(kind, ABSENT_VARIANT_NAME) : undefined;
}

function declaredRuleFn(placeholder: RulePlaceholder): SittirRuleFn {
	return function declaredRule($) {
		return placeholder.body($);
	};
}

function makeDeferredContentFn(context: WireContext, hiddenName: string): SittirRuleFn {
	return function deferredHiddenRule(_$, previous) {
		const body = context.deposits.get(hiddenName);
		if (body) return body;
		if (previous !== undefined) return previous;
		const blankFn = (globalThis as { blank?: () => unknown }).blank;
		return blankFn ? blankFn() : { type: 'BLANK' };
	};
}

function wrapAllRuleFns(rules: Record<string, RuleFn>, context: WireContext): void {
	for (const [name, fn] of Object.entries(rules)) {
		rules[name] = wrapOneRuleFn(name, fn, context);
	}
}

function wrapOneRuleFn(name: string, fn: RuleFn, context: WireContext): RuleFn {
	return function wiredRuleFn($, previous) {
		const prevContext = currentContext;
		const prevKind = context.currentRuleKind;
		const prevLifts = context.enclosingLifts;
		const prevDollar = context.currentDollar;
		currentContext = context;
		context.currentRuleKind = name;
		context.enclosingLifts = [];
		context.currentDollar = $;
		try {
			return withDirectVariants(fn($, previous));
		} finally {
			context.currentRuleKind = prevKind;
			context.enclosingLifts = prevLifts;
			context.currentDollar = prevDollar;
			currentContext = prevContext;
		}
	};
}


function wrapSupertypesCallback(userSupertypes: DollarFn<unknown[]> | undefined, context: WireContext): DollarFn<unknown[]> {
	return function wiredSupertypes(this: unknown, $: unknown, previous?: unknown) {
		const base = userSupertypes ? (userSupertypes as (d: unknown, p?: unknown) => unknown[]).call(this, $, previous) : ((previous as unknown[] | undefined) ?? []);
		const listed = new Set(symbolNamesOf(base));
		const flattened = [...context.flattenedParents]
			.filter((name) => !listed.has(name) && !context.aliasTargets.has(name))
			.map((name) => symbolizeRef($, name));
		return [...base, ...flattened];
	} as unknown as DollarFn<unknown[]>;
}

export function dropFlattenedParentAliases(grammar: { rules: Record<string, AnyRule>; supertypes?: unknown }, opts: Pick<WiredOpts, '__wireContext__'>): ReadonlySet<string> {
	const context = opts.__wireContext__;
	const changed = new Set<string>();
	if (context === undefined) return changed;
	const listed = symbolNamesOf(grammar.supertypes);
	const parents = new Set([...context.flattenedParents].filter((name) => listed.has(name)));
	if (parents.size === 0) return changed;
	const walker = new RuleWalker<AnyRule>();
	const unaliased = (node: AnyRule): AnyRule => {
		const alias = node as { type?: string; content?: AnyRule };
		if (alias.type !== 'ALIAS' || alias.content === undefined) return node;
		const target = unwrapPrec(alias.content) as { type?: string; name?: unknown } | undefined;
		return target?.type === 'SYMBOL' && typeof target.name === 'string' && parents.has(target.name) ? alias.content : node;
	};
	for (const [name, rule] of Object.entries(grammar.rules)) {
		const next = unaliased(walker.map(rule, unaliased));
		if (next === rule) continue;
		grammar.rules[name] = next;
		changed.add(name);
	}
	return changed;
}

function recordAliasTargets(rules: Record<string, RuleFn>, context: WireContext): void {
	const walker = new RuleWalker<AnyRule>();
	for (const [name, fn] of Object.entries(rules)) {
		rules[name] = function aliasRecordingRuleFn(this: unknown, $, previous) {
			const rule = (fn as (d: unknown, p: unknown) => AnyRule).call(this, $, previous);
			walker.fold(rule, context.aliasTargets, (targets, node) => {
				const alias = node as { type?: string; named?: boolean; value?: unknown };
				if (alias.type === 'ALIAS' && alias.named !== false && typeof alias.value === 'string') targets.add(alias.value);
				return targets;
			});
			return rule;
		} as RuleFn;
	}
}

function wrapInlineCallback(userInline: DollarFn<unknown[]> | undefined, context: WireContext): DollarFn<unknown[]> {
	return buildWiredInlineFn(userInline, context);
}

function buildWiredInlineFn(userInline: DollarFn<unknown[]> | undefined, context: WireContext): DollarFn<unknown[]> {
	return function wiredInline(this: unknown, $: unknown, previous?: unknown[]): unknown[] {
		let base = userInline ? userInline.call(this, $, previous) : (previous ?? []);
		if (context.inlineRemovals.size > 0) {
			base = (base as unknown[]).filter((entry) => {
				const symbol = entry as { type?: string; name?: string } | null;
				return !(
					symbol &&
					typeof symbol === 'object' &&
					symbol.type === 'SYMBOL' &&
					typeof symbol.name === 'string' &&
					context.inlineRemovals.has(symbol.name)
				);
			});
		}
		const existingNames = collectInlineNames(base as unknown[]);
		const appended: unknown[] = [];
		for (const name of context.syntheticInline) {
			if (existingNames.has(name)) continue;
			if (context.inlineRemovals.has(name)) continue;
			appended.push(nativeInlineRef($, name));
		}
		const inlined = appended.length === 0 ? (base as unknown[]) : [...(base as unknown[]), ...appended];
		const listed = mintLists({ inline: renameNameList(inlined, liftRenames(context.liftNames)) });
		enlistWholeCopies(listed, context.copies.values());
		context.inlinedRules.clear();
		for (const name of collectInlineNames(listed.inline)) context.inlinedRules.add(name);
		return inlined;
	};
}

function collectInlineNames(entries: readonly unknown[]): Set<string> {
	const names = new Set<string>();
	for (const entry of entries) {
		if (!entry || typeof entry !== 'object') continue;
		const symbol = entry as { type?: string; name?: string };
		if (symbol.type === 'SYMBOL' && typeof symbol.name === 'string') {
			names.add(symbol.name);
		}
	}
	return names;
}

function nativeInlineRef($: unknown, name: string): unknown {
	const nativeSym = (globalThis as { sym?: (name: string) => unknown }).sym;
	if (typeof nativeSym === 'function') return nativeSym(name);
	return ($ as Record<string, unknown>)[name];
}

function symbolizeRef(_$: unknown, name: string): unknown {
	return { type: 'SYMBOL', name };
}

const passthroughBaseRuleFn: SittirRuleFn = function passthroughBaseRuleFn(_$, previous) {
	return previous;
};

interface WirePatternCandidate {
	readonly name: string;
	readonly body: RuntimeRule;
	readonly aliasAs?: string;
}

export interface DeclaredPattern {
	readonly key: string;
	readonly body: RuntimeRule;
}

export interface EvaluatedConfig {
	readonly patterns: readonly DeclaredPattern[];
	readonly renderAs: Readonly<Record<string, unknown>> | undefined;
	readonly names: Readonly<Record<string, string>>;
	readonly anonymous: ReadonlySet<string>;
}

export function evaluatedConfig(cfg: Pick<WireConfig<any>, 'groups' | 'renderAs'>): EvaluatedConfig {
	const evaluated = cfg.renderAs === undefined ? undefined : (withStringGlobalShim(() => cfg.renderAs!(layerSymbols() as Record<string, AuthoringRule>)) ?? undefined);
	const { bodies, names, anonymous } = splitRenderAsAliases(evaluated);
	return { patterns: declaredPatterns(cfg.groups), renderAs: evaluated === undefined ? undefined : bodies, names, anonymous };
}

export function factoryInlineNamesOf(cfg: Pick<WireConfig<any>, 'factoryInline'>): ReadonlySet<string> {
	const factoryInline = cfg.factoryInline;
	return factoryInline === undefined ? new Set() : symbolNamesOf(withStringGlobalShim(() => factoryInline(layerSymbols() as ShapedSymbols<any>)));
}

function declaredPatterns(groups: GroupsConfig | undefined): DeclaredPattern[] {
	const declared: [key: string, value: RuleFn][] = [];
	for (const [key, value] of Object.entries(groups ?? {})) {
		if (value === undefined) continue;
		if (key.startsWith('_')) {
			throw new Error(
				`groups['${key}']: body-pattern keys must be visible kind names (no leading underscore); write a hidden pattern as a rule under rules: instead`
			);
		}
		declared.push([key, value]);
	}
	const $ = declared.length === 0 ? undefined : layerSymbols();
	return declared.map(([key, value]) => {
		let body: RuntimeRule;
		try {
			const result = value.call(undefined, $, undefined);
			if (!result || typeof result !== 'object' || typeof (result as { type?: unknown }).type !== 'string') {
				throw new Error(`groups['${key}']: body fn did not return a rule object`);
			}
			body = result as RuntimeRule;
		} catch (e) {
			throw new Error(`groups['${key}']: failed to evaluate body fn: ${(e as Error).message}`);
		}
		if (!isComplexBody(body)) {
			throw new Error(
				`groups['${key}']: body is not a complex structural pattern (need SEQ ≥2, CHOICE ≥2, or REPEAT with non-trivial content)`
			);
		}
		return { key, body };
	});
}

export function makeSimpleDollarProxy(): Record<string, RuntimeRule> {
	return new Proxy({} as Record<string, RuntimeRule>, {
		get(_target, name: string): RuntimeRule {
			const symbol = { type: 'SYMBOL', name };
			return symbol;
		}
	});
}

function replaceInBodyRt(rule: unknown, candidates: readonly WirePatternCandidate[], automatic: () => AutomaticVariants): unknown {
	if (!rule || typeof rule !== 'object') return rule;
	const r = rule as { type: string; members?: unknown[]; content?: unknown };
	for (const c of candidates) {
		if (rulesEqual(rule as RuntimeRule, c.body as RuntimeRule)) {
			const site =
				c.aliasAs === undefined
					? { type: 'SYMBOL', name: c.name }
					: aliasOf(c.name, c.aliasAs);
			return relabelledArm(site, rule, automatic());
		}
	}
	const t = r.type;
	if (t === 'SEQ' || t === 'CHOICE') {
		const members = r.members;
		if (!Array.isArray(members)) return rule;
		let changed = false;
		const newMembers = members.map((m) => {
			const replaced = replaceInBodyRt(m, candidates, automatic);
			if (replaced !== m) changed = true;
			return replaced;
		});
		return changed ? { ...r, members: newMembers } : rule;
	}
	if (
		t === 'OPTIONAL' ||
		t === 'REPEAT' ||
		t === 'REPEAT1' ||
		t === 'FIELD' ||
		isPrecWrapperType(t) ||
		t === 'TOKEN'
	) {
		const newContent = replaceInBodyRt(r.content, candidates, automatic);
		return newContent !== r.content ? { ...r, content: newContent } : rule;
	}
	return rule;
}

function withStringGlobalShim<T>(fn: () => T): T {
	const g = globalThis as Record<string, unknown>;
	const shims: Record<string, unknown> = {
		string: (value: string) => ({ type: 'STRING', value }),
		indent: () => ({ type: 'INDENT' }),
		dedent: () => ({ type: 'DEDENT' })
	};
	const added: string[] = [];
	for (const [name, shim] of Object.entries(shims)) {
		if (name in g) continue;
		g[name] = shim;
		added.push(name);
	}
	try {
		return fn();
	} finally {
		for (const name of added) delete g[name];
	}
}

function namedAliasOf(rule: unknown, name: string): unknown {
	const native = (globalThis as { alias?: (content: unknown, value: unknown) => unknown }).alias;
	if (typeof native !== 'function') throw new Error('renderAs: no global alias() found; a visible external is aliased inside a runtime that injects alias()');
	return native(rule, { type: 'SYMBOL', name });
}

function rewriteVisibleExternalRefsRt(rule: unknown, hiddenToVisible: ReadonlyMap<string, string>): unknown {
	if (!rule || typeof rule !== 'object') return rule;
	const r = rule as { type: string; members?: unknown[]; content?: { readonly type?: string }; name?: string };
	const t = r.type;
	if (t === 'ALIAS' && (unwrapPrec(r.content) as { readonly type?: string } | undefined)?.type === 'SYMBOL') return rule;
	if (t === 'SYMBOL') {
		const visibleName = hiddenToVisible.get(r.name ?? '');
		if (visibleName === undefined) return rule;
		return namedAliasOf(rule, visibleName);
	}
	if (t === 'SEQ' || t === 'CHOICE') {
		const members = r.members;
		if (!Array.isArray(members)) return rule;
		let changed = false;
		const newMembers = members.map((m) => {
			const replaced = rewriteVisibleExternalRefsRt(m, hiddenToVisible);
			if (replaced !== m) changed = true;
			return replaced;
		});
		return changed ? { ...r, members: newMembers } : rule;
	}
	if (
		t === 'OPTIONAL' ||
		t === 'REPEAT' ||
		t === 'REPEAT1' ||
		t === 'FIELD' ||
		isPrecWrapperType(t) ||
		t === 'TOKEN' ||
		t === 'ALIAS'
	) {
		const newContent = rewriteVisibleExternalRefsRt(r.content, hiddenToVisible);
		return newContent !== r.content ? { ...r, content: newContent } : rule;
	}
	return rule;
}

function stampHoistedFn(fn: RuleFn): RuleFn {
	return function hoistedRuleFn($, previous) {
		return withHoistedAnnotation(fn($, previous));
	};
}

function recordAuthoredExternalAliases(ruleName: string, result: unknown, context: WireContext): void {
	for (const site of externalAliasSitesOf(result, context.evaluatedExternals)) {
		if (!context.upstreamAliasKeys.has(externalAliasKey(site))) context.externalAliases.set(`${ruleName}\0${externalAliasKey(site)}`, { rule: ruleName, ...site });
	}
}

function buildVisibleExternalsRewritingFn(ruleName: string, fn: RuleFn, context: WireContext): RuleFn {
	return function visibleExternalsRewritingRuleFn($, previous) {
		const result = fn($, previous);
		recordAuthoredExternalAliases(ruleName, result, context);
		return rewriteVisibleExternalRefsRt(result, new Map(Object.entries(context.visibleAs ?? {})));
	};
}

function withEnrichedWhitespace(
	declared: Readonly<Record<string, unknown>> | undefined,
	base: unknown
): {
	readonly renderAs: Readonly<Record<string, unknown>> | undefined;
	readonly minted: ReadonlySet<string>;
	readonly whitespaceCollisions: readonly WhitespaceCollision[];
} {
	const { bodies, collisions } = getEnrichWhitespace(base);
	const whitespaceCollisions = [
		...collisions,
		...Object.keys(declared ?? {})
			.filter((name) => Object.hasOwn(bodies, name))
			.map((name) => ({ name, site: 'renderAs' as const }))
	];
	if (Object.keys(bodies).length === 0) return { renderAs: declared, minted: new Set<string>(), whitespaceCollisions };
	return { renderAs: { ...declared, ...bodies }, minted: new Set(Object.keys(bodies)), whitespaceCollisions };
}

function applyWireVisibleExternalsRewrite(rules: Record<string, RuleFn>, context: WireContext, appendsExternals: boolean): void {
	if (Object.keys(context.visibleAs ?? {}).length === 0 && context.externalNames.size === 0 && !appendsExternals) return;
	for (const [name, fn] of Object.entries(rules)) {
		rules[name] = buildVisibleExternalsRewritingFn(name, fn, context);
	}
}

export function unmatchedGroupPatterns(
	rules: Readonly<Record<string, { readonly type: string }>>,
	baseRules: Readonly<Record<string, unknown>>,
	context: Pick<WireContext, 'authoredRuleNames' | 'groupRules'>,
	effects: readonly Effect[]
): string[] {
	const complex = (name: string): boolean => Object.hasOwn(rules, name) && isComplexBody(rules[name]!);
	const groups = [...context.groupRules.keys()].filter(complex);
	if (groups.length === 0) return [];
	const patterns = new Set([...[...context.authoredRuleNames].filter((name) => name.startsWith('_') && !Object.hasOwn(baseRules, name) && complex(name)), ...groups]);
	const held = new Set<string>();
	for (const [name, body] of Object.entries(rules)) if (!patterns.has(name)) symbolNames(body, held);
	const sources = new Map(effects.flatMap((effect) => (effect.kind === 'copy' ? [[effect.copy, effect.source] as const] : [])));
	for (const name of held) {
		const source = sources.get(name);
		if (source !== undefined) held.add(source);
	}
	return groups.filter((name) => !held.has(name));
}

function declaredBody(body: RuntimeRule): RuleFn {
	return function declaredBodyFn($) {
		for (const name of symbolNames(body)) {
			const symbol: unknown = ($ as Readonly<Record<string, unknown>>)[name];
			if (symbol instanceof ReferenceError) throw symbol;
		}
		return body;
	};
}

export function applyWirePatternReplacement(
	rules: Record<string, RuleFn>,
	authoredRuleNames: ReadonlySet<string>,
	patterns: readonly DeclaredPattern[],
	context: WireContext
): void {
	const declared: WirePatternCandidate[] = [];
	for (const { key, body } of patterns) {
		const hiddenName = declaredGroupMintName(key);
		context.groupRules.set(hiddenName, { key, body });
		declared.push({ name: hiddenName, body, aliasAs: key });
		if (!grammarNames(context, hiddenName)) rules[hiddenName] = stampHoistedFn(wrapOneRuleFn(hiddenName, declaredBody(body), context));
	}

	const originals = new Map(Object.entries(rules));
	const authored = [...authoredRuleNames].filter((name) => originals.has(name));
	const evaluationOrder = [...authored.filter((name) => name.startsWith('_')), ...authored.filter((name) => !name.startsWith('_'))];
	const bodies = new Map<string, unknown>();
	let folding:
		| { readonly names: ReadonlySet<string>; readonly candidates: readonly WirePatternCandidate[] }
		| undefined;
	const fold = (runtime$: Parameters<RuleFn>[0]): NonNullable<typeof folding> => {
		if (folding === undefined) {
			const detected: WirePatternCandidate[] = [];
			const minted = declared.filter((c) => context.groupRules.has(c.name));
			const mintedNames = new Set(minted.map((c) => c.name));
			for (const name of evaluationOrder) {
				const body = originals.get(name)!(runtime$, context.baseRuleBodies[name]);
				bodies.set(name, body);
				if (name.startsWith('_') && !mintedNames.has(name) && isComplexBody(body as RuntimeRule)) detected.push({ name, body: body as RuntimeRule });
			}
			const all = [...detected, ...minted];
			const aliasOnly = onlyAliasedSymbols([...bodies.values(), ...minted.map((c) => c.body)]);
			folding = {
				names: new Set(all.map((c) => c.name)),
				candidates: all.filter((c) => c.aliasAs !== undefined || !aliasOnly.has(c.name))
			};
		}
		return folding;
	};
	for (const [name, fn] of originals) {
		rules[name] = function patternReplacingRuleFn($, previous) {
			const { names, candidates } = fold($);
			const body = bodies.has(name) ? bodies.get(name) : fn($, previous);
			return names.has(name) ? body : replaceInBodyRt(body, candidates, () => context.automaticVariants);
		};
	}
}
