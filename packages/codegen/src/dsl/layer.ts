import { emptyChoicesWithin, withEmptyChoices } from './annotations.ts';
import { enrichShapeDiagnostics, enrichShapesOf } from './enrich-shapes.ts';
import type { GrammarJson, SymbolRule } from '@semmetree/model/grammar-json';
import type { GrammarDiagnostic } from '@semmetree/model/diagnostics';
import type { Rule, TokenRule } from '@semmetree/model/rule';
import { FIELD, PATTERN, STRING } from '@semmetree/model/rule-types'; // @rule-type-consts
import { EMPTY_CONFLICT_RESOLUTIONS, sameConflictSet, type ConflictResolutionsInput, type ResolutionSectionInput } from './conflict-resolutions.ts';
import {
	enrich,
	getEnrichMints,
	getEnrichTextTokens,
	nativeRuleFn,
	stampWiredVariants,
	withEnrichSidecarsOf,
	type EnrichedGrammar,
	type GrammarResult
} from './enrich.ts';
import type { TransformPatchMap } from '../grammar-shapes/path-type.ts';
import type { ExternalRole } from '../types/ir.ts';
import { layerRecordOf, mergedRecords, synthesizedOf, withLayerRecord, type LayerFixpoint, type LayerRecord, type LayerRecords, type StageBases } from './layer-record.ts';
import { sentinelNamesOf, withRoleScope } from './primitives/role.ts';
import { ruleCauseOf, withRuleCause, type RuleCauseDeclaration } from './primitives/rule-cause.ts';
import { isTokenWrapperType } from '../types/runtime-shapes.ts';
import { type RuntimeRule } from '@semmetree/model/runtime-shapes';
import { ruleOf, symbolNames } from './rule-patterns.ts';
import { isRecord, type GrammarRecord } from '@semmetree/model/rule-patterns';
import { spellingFieldsOf } from './primitives/spellings.ts';
import { followedText, looksAround } from '../util/pattern-pieces.ts';
import { RuleWalker } from './rule-walker.ts';
import { shownDisplaysOf } from './rule-transforms.ts';
import type { AnyRule } from '@semmetree/model/rule';
import { baseRulesOf, VERIFIED_TREE_SITTER } from './shared.ts';
import { enlistWholeCopies, verbCtxOf, type VerbCtx } from './verbs/copy.ts';
import { appendProvenance, displayFamiliesOf, effectsForOwners, provenanceOf, renameMapOf, rewriteInherited, scopedAlias, splitFromOf, type Effect, type Provenance } from './verbs/effects.ts';
import { applyLeads } from './verbs/lead.ts';
import { copyBaseOf } from './automatic-variants.ts';
import { applyRenames, renamedLists, vacatedNames, type ListRename } from './verbs/rename.ts';
import { applyMerges } from './verbs/merge.ts';
import { applyNarrows } from './verbs/narrow.ts';
import { deadEnrichMints, reachableRuleNames, withoutDeadNames, type ReachableGrammar } from './wire/dead-mints.ts';
import { derivationRecordsOf } from './wire/derivation-records.ts';
import type { LiftName } from './wire/lift-names.ts';
import type { OptionsConfig } from './wire/options-block.ts';
import {
	authoredFieldSites,
	authoredVariantSites,
	dropFlattenedParentAliases,
	evaluatedConfig,
	factoryInlineNamesOf,
	layerSymbols,
	namedSymbols,
	protectedWireRuleNames,
	refuseChangedBaseCopyMints,
	symbolNamesOf,
	unmatchedGroupPatterns,
	wireImpl,
	type EditsCheck,
	type EnrichedUpstream,
	type EvaluatedConfig,
	type IsShaped,
	type OptionsCheck,
	type WireConfig,
	type WireContext,
	type WiredOpts,
	type WireLayer
} from './wire/wire.ts';

declare const LAYER_BASE: unique symbol;

export type ContextsConfig = ($: Readonly<Record<string, SymbolRule<string>>>) => Readonly<Record<string, unknown>>;

export type LayerConfig<B extends GrammarJson = any> = Omit<WireConfig<EnrichedGrammar<B>>, 'name'> & {
	readonly name?: string;
	readonly resolutions?: ConflictResolutionsInput;
	readonly contexts?: ContextsConfig;
	readonly generated?: true;
};

const LAYER_CONFIG_KEYS = {
	name: true,
	rules: true,
	edits: true,
	resolutions: true,
	supertypes: true,
	inline: true,
	extras: true,
	externals: true,
	word: true,
	conflicts: true,
	precedences: true,
	reserved: true,
	groups: true,
	options: true,
	layout: true,
	renderAs: true,
	reparseHosts: true,
	factoryInline: true,
	expectDiagnostics: true,
	expectTestFailures: true,
	contexts: true,
	generated: true
} as const satisfies { readonly [K in keyof LayerConfig]-?: true };

function unknownConfigKeys(grammar: string, config: LayerConfig): GrammarDiagnostic[] {
	const known = Object.keys(LAYER_CONFIG_KEYS);
	return Object.keys(config)
		.filter((key) => !Object.hasOwn(LAYER_CONFIG_KEYS, key))
		.map((key): GrammarDiagnostic => ({
			scope: 'grammar',
			code: 'config-key-unknown',
			severity: 'fail',
			canProceed: false,
			grammar,
			message: `wire(): '${key}' is not a config key; the keys are ${known.join(', ')}`,
			details: { key, known }
		}));
}

type LayerCallback = (this: unknown, $: unknown, previous?: unknown) => unknown;

export interface PendingBase<B = unknown> {
	readonly grammar: { readonly name: string; readonly externals: readonly unknown[]; readonly [key: string]: unknown };
	readonly [LAYER_BASE]?: B;
}

export interface LayerOptions<B = unknown> {
	readonly name?: string;
	readonly rules: Readonly<Record<string, LayerCallback>>;
	readonly externals: LayerCallback;
	readonly [LAYER_BASE]?: B;
}

export interface LayerLists {
	readonly externals: unknown;
	readonly reserved?: Readonly<Record<string, unknown>>;
	readonly extras?: unknown;
	readonly word?: unknown;
	readonly conflicts: readonly (readonly unknown[])[];
	readonly inline: readonly unknown[];
	readonly supertypes: readonly unknown[];
	readonly precedences?: unknown;
}

const LAYER_LIST_RENAMES = {
	externals: 'refs',
	reserved: 'refs',
	extras: 'refs',
	precedences: 'refs',
	word: 'names',
	conflicts: 'names',
	inline: 'names',
	supertypes: 'names'
} as const satisfies { readonly [K in keyof LayerLists]-?: ListRename };

export interface LayerOutput {
	readonly name: string;
	readonly bodies: ReadonlyMap<string, unknown>;
	readonly lists: LayerLists;
	readonly record: LayerRecord;
	readonly wire: WireContext;
}

export interface LayerCtx extends VerbCtx {
	readonly config: LayerConfig;
	readonly depth: number;
	readonly inherited: LayerRecord | undefined;
	readonly upstream: GrammarJson;
	readonly base: GrammarResult;
	readonly resolutions: ConflictResolutionsInput;
	readonly conflictsAuthored: boolean;
	readonly wire: WireContext;
	readonly protectedNames: readonly string[];
	readonly rules: Record<string, Rule<'evaluate'>>;
	readonly symbols: Record<string, unknown>;
	readonly stageBases: StageBases | undefined;
	readonly enrichedUpstream: GrammarResult;
}

interface LayerHandle {
	readonly pending: PendingBase;
	readonly source: GrammarResult;
	consumed: boolean;
}

const LAYER_HANDLE: unique symbol = Symbol.for('semmetree.layerHandle') as never;

const PENDING_KEYS = ['rules', 'extras', 'conflicts', 'precedences', 'inline', 'supertypes', 'word', 'reserved'] as const;

function handleOf(externals: unknown): LayerHandle | undefined {
	return Array.isArray(externals) ? (Reflect.get(externals, LAYER_HANDLE) as LayerHandle | undefined) : undefined;
}

function withHandle(externals: unknown, handle: LayerHandle): unknown[] {
	return Object.defineProperty([...((externals as readonly unknown[] | undefined) ?? [])], LAYER_HANDLE, { value: handle });
}

function grammarResultOf(base: unknown): GrammarResult {
	if (!isRecord(base)) throw new Error(`enrich(): a base is a grammar, not ${typeof base}`);
	return ('grammar' in base ? base : { grammar: base }) as unknown as GrammarResult;
}

export function pendingBase<B extends GrammarJson>(base: B | GrammarResult): PendingBase<B> {
	const source = grammarResultOf(base);
	if (handleOf(source.grammar.externals)?.consumed === false)
		throw new Error(`enrich(): '${source.grammar.name}' is a pending base no layer pass consumed; give enrich() the result of grammar()`);
	const grammar: Record<string, unknown> = { name: source.grammar.name };
	const pending = { grammar } as unknown as PendingBase<B>;
	grammar.externals = withHandle(source.grammar.externals, { pending, source, consumed: false });
	for (const key of PENDING_KEYS) {
		Object.defineProperty(grammar, key, {
			get() {
				throw new Error(
					`enrich(): the runtime read the base's ${key} before the layer pass completed it; the call order was verified against tree-sitter ${VERIFIED_TREE_SITTER}`
				);
			},
			enumerable: true,
			configurable: true
		});
	}
	return pending;
}

function copyProperties(target: object, source: object, skip: ReadonlySet<PropertyKey>): void {
	for (const key of Reflect.ownKeys(source)) {
		if (skip.has(key)) continue;
		const enumerable = Object.getOwnPropertyDescriptor(source, key)!.enumerable;
		Object.defineProperty(target, key, { value: Reflect.get(source, key), writable: true, enumerable, configurable: true });
	}
}

function completePendingBase(pending: PendingBase, completed: GrammarResult): void {
	const grammar = pending.grammar as Record<string, unknown>;
	const handle = handleOf(grammar.externals)!;
	for (const key of PENDING_KEYS) Object.defineProperty(grammar, key, { value: undefined, writable: true, enumerable: true, configurable: true });
	copyProperties(grammar, completed.grammar, new Set());
	grammar.externals = withHandle(completed.grammar.externals, handle);
	grammar.reserved = { ...(completed.grammar.reserved as Readonly<Record<string, unknown>> | undefined) };
	copyProperties(pending, completed, new Set(['grammar']));
}

type BaseEditsCheck<B, P, Reauthored extends PropertyKey> = IsShaped<B> extends true ? EditsCheck<EnrichedGrammar<B>, P, Reauthored> : unknown;

type BaseOptionsCheck<B, O> = B extends GrammarJson ? OptionsCheck<EnrichedGrammar<B>, O> : unknown;

type BaseLayerConfig<B> = Omit<B extends GrammarJson ? LayerConfig<B> : LayerConfig<GrammarJson>, 'edits' | 'options'>;

export function layerOptions<B = any, const P = unknown, const O = unknown, const Reauthored extends string = never>(
	config: BaseLayerConfig<NoInfer<B>> & {
		readonly rules?: { readonly [K in Reauthored]: unknown };
		readonly edits?: P & NoInfer<BaseEditsCheck<B, P, Reauthored>> & Readonly<Record<string, TransformPatchMap | readonly TransformPatchMap[]>>;
		readonly options?: O & BaseOptionsCheck<NoInfer<B>, O> & OptionsConfig;
	}
): LayerOptions<B> {
	const layer = config as LayerConfig;
	let output: LayerOutput | undefined;
	const options: Record<string, unknown> = {
		...configOptions(layer),
		externals: function layerEntry(this: unknown, _$: unknown, previous?: unknown): unknown {
			const handle = handleOf(previous);
			if (handle === undefined) throw new Error(`wire(): the runtime gave externals that carry no pending base; a layer's base is given through enrich()`);
			if (handle.consumed) throw new Error(`wire(): a layer pass already consumed the pending base of '${handle.source.grammar.name}'`);
			handle.consumed = true;
			output = runLayerPass(handle.pending, layer);
			fillLayerOptions(options, output);
			return output.lists.externals;
		}
	};
	Object.defineProperty(options, 'rules', {
		get() {
			if (output === undefined)
				throw new Error(
					`wire(): the runtime read options.rules before it called externals, where the layer pass runs; the call order was verified against tree-sitter ${VERIFIED_TREE_SITTER}`
				);
			return ruleCallbacksOf(output.bodies);
		},
		enumerable: true,
		configurable: true
	});
	return options as unknown as LayerOptions<B>;
}

function returning(value: unknown): LayerCallback {
	return function layerValue(): unknown {
		return value;
	};
}

function ruleCallbacksOf(bodies: ReadonlyMap<string, unknown>): Record<string, LayerCallback> {
	return Object.fromEntries([...bodies].map(([name, body]) => [name, returning(body)]));
}

function configOptions(layer: LayerConfig): Record<string, unknown> {
	return {
		...(layer.name === undefined ? {} : { name: layer.name }),
		...(layer.edits === undefined ? {} : { edits: layer.edits }),
		...(layer.factoryInline === undefined ? {} : { factoryInline: layer.factoryInline })
	};
}

function listOptions(lists: LayerLists): Record<string, unknown> {
	return {
		...(lists.reserved === undefined
			? {}
			: { reserved: Object.fromEntries(Object.entries(lists.reserved).map(([set, words]) => [set, returning(words)])) }),
		...(lists.extras === undefined ? {} : { extras: returning(lists.extras) }),
		...(lists.word === undefined ? {} : { word: returning(lists.word) }),
		conflicts: returning(lists.conflicts),
		inline: returning(lists.inline),
		supertypes: returning(lists.supertypes),
		...(lists.precedences === undefined ? {} : { precedences: returning(lists.precedences) })
	};
}

function fillLayerOptions(options: Record<string, unknown>, output: LayerOutput): void {
	options.name ??= output.name;
	Object.assign(options, listOptions(output.lists));
	Object.defineProperty(options, '__wireContext__', { value: output.wire, enumerable: false, configurable: true });
}

function layerResult(ctx: LayerCtx, bodies: ReadonlyMap<string, unknown>, lists: LayerLists): GrammarResult {
	const grammar = nativeRuleFn<(base: GrammarResult, options: Readonly<Record<string, unknown>>) => GrammarResult>('grammar');
	return grammar(ctx.base, {
		...configOptions(ctx.config),
		name: ctx.name,
		externals: returning(lists.externals),
		rules: ruleCallbacksOf(bodies),
		...listOptions(lists)
	});
}

function externalRolesOf(ctx: LayerCtx, roles: ReadonlyMap<string, ExternalRole>): ReadonlyMap<string, ExternalRole> {
	return new Map([...(ctx.inherited?.records.externalRoles ?? []), ...roles]);
}

function enrichFixpoint(result: GrammarResult, ctx: LayerCtx, effects: readonly Effect[], externalRoles: ReadonlyMap<string, ExternalRole>): LayerFixpoint {
	const before = baseRulesOf<unknown>(result) ?? {};
	const displayFamilies = displayFamiliesOf(effects, shownDisplaysOf(before as Record<string, AnyRule>));
	const checked = enrich(withEnrichSidecarsOf(result, ctx.base, ctx.wire.liftCopies), { displayFamilies, externalRoles }) as unknown as GrammarResult;
	const after = baseRulesOf<unknown>(checked) ?? {};
	const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])]
		.filter((name) => JSON.stringify(before[name]) !== JSON.stringify(after[name]))
		.sort();
	const shapeDiagnostics = enrichShapeDiagnostics(ctx.name, enrichShapesOf(checked));
	if (changed.length === 0) return { checked, diagnostics: shapeDiagnostics };
	const addedFields = changed.flatMap((rule) => fieldsAddedTo(before[rule], after[rule]).map((field) => ({ rule, field })));
	return {
		checked,
		diagnostics: [
			...shapeDiagnostics,
			{
				scope: 'grammar',
				code: 'layer-not-enrich-fixpoint',
				severity: 'fail',
				canProceed: false,
				grammar: ctx.name,
				message: `enrich changes ${changed.join(', ')} in layer '${ctx.name}', so the layer is not enrich's fixpoint`,
				proposal: fixpointProposal(changed, addedFields),
				details: { layer: ctx.name, depth: ctx.depth, rules: changed, addedFields }
			}
		]
	};
}

interface EnrichAddedField {
	readonly rule: string;
	readonly field: string;
}

function fieldNamesOf(rule: unknown): string[] {
	if (!isRecord(rule)) return [];
	return new RuleWalker<Rule<'evaluate'>>().fold(rule as unknown as Rule<'evaluate'>, [] as string[], (names, node) => (node.type === FIELD ? [...names, node.name] : names));
}

function fieldsAddedTo(before: unknown, after: unknown): string[] {
	const had = fieldNamesOf(before);
	return fieldNamesOf(after).filter((name) => {
		const at = had.indexOf(name);
		if (at >= 0) had.splice(at, 1);
		return at < 0;
	});
}

function fixpointProposal(changed: readonly string[], addedFields: readonly EnrichAddedField[]): string {
	const fields = [...new Set(addedFields.map(({ rule }) => rule))].map(
		(rule) => `${addedFields.filter((added) => added.rule === rule).map(({ field }) => `field('${field}', …)`).join(', ')} to '${rule}'`
	);
	const adds = fields.length === 0 ? '' : ` Enrich adds ${fields.join('; ')}.`;
	return `Write what enrich changes in ${changed.join(', ')} into the layer's entries.${adds}`;
}

interface IntakeCtx {
	readonly config: LayerConfig;
	readonly name: string;
	readonly inherited: LayerRecord | undefined;
	readonly declared: EvaluatedConfig;
	readonly refined: ReadonlyMap<string, RefinedToken>;
}

interface RefinedToken {
	readonly body: Rule<'evaluate'>;
	readonly cause: RuleCauseDeclaration;
}

function refinedTokens(source: GrammarResult, rules: LayerConfig['rules']): ReadonlyMap<string, RefinedToken> {
	const upstream = baseRulesOf<Rule<'evaluate'>>(source) ?? {};
	const $ = layerSymbols();
	const refined = new Map<string, RefinedToken>();
	for (const [name, fn] of Object.entries(rules ?? {})) {
		const body = upstream[name];
		const cause = ruleCauseOf(fn);
		if (body !== undefined && isTokenWrapperType(body.type) && cause?.kind === 'reauthored') refined.set(name, { body: ruleOf(fn($, body), name), cause });
	}
	return refined;
}

function withRefinedTokens(source: GrammarResult, refined: ReadonlyMap<string, RefinedToken>): GrammarResult {
	if (refined.size === 0) return source;
	const rules = { ...baseRulesOf<Rule<'evaluate'>>(source), ...Object.fromEntries([...refined].map(([name, { body }]) => [name, body])) };
	return { ...source, grammar: { ...source.grammar, rules } } as GrammarResult;
}

function enrichedTokenRules(refined: ReadonlyMap<string, RefinedToken>): Readonly<Record<string, (_$: unknown, previous?: unknown) => unknown>> {
	return Object.fromEntries([...refined].map(([name, { cause }]) => [name, withRuleCause((_$: unknown, previous?: unknown) => previous, cause)]));
}

function enrichedIntake(source: GrammarResult, { config, declared }: Pick<IntakeCtx, 'config' | 'declared'>): GrammarResult {
	return enrich(source, {
		groupBodies: declared.patterns.map((pattern) => pattern.body),
		extras: config.extras,
		fieldSites: authoredFieldSites(config.edits),
		variantSites: authoredVariantSites(config.edits)
	}) as unknown as GrammarResult;
}

function enrichedUpstreamOf(source: GrammarResult, completed: GrammarResult, ctx: IntakeCtx): GrammarResult {
	if (ctx.inherited !== undefined) return ctx.inherited.enrichedUpstream;
	if (ctx.refined.size === 0) return completed;
	const edits = Object.fromEntries(Object.entries(ctx.config.edits ?? {}).filter(([name]) => !ctx.refined.has(name)));
	return enrichedIntake(source, { ...ctx, config: { ...ctx.config, edits } });
}

function renamedUpstream(snapshot: GrammarResult, inherited: LayerRecord | undefined): EnrichedUpstream {
	const ruleBodies = baseRulesOf<RuntimeRule>(snapshot) ?? {};
	const names = new Map(Object.keys(ruleBodies).map((name) => [name, name]));
	for (const effect of inherited?.effects ?? []) {
		if (effect.kind !== 'rename') continue;
		for (const [rule, name] of names) if (name === effect.to) names.delete(rule);
		for (const [rule, name] of names) if (name === effect.from) names.set(rule, effect.to);
	}
	return { ruleBodies, mints: getEnrichMints(snapshot), names };
}

function intake(source: GrammarResult, ctx: IntakeCtx): GrammarResult {
	const { config, inherited } = ctx;
	if (inherited === undefined) return enrichedIntake(withRefinedTokens(source, ctx.refined), ctx);
	if (config.resolutions !== undefined)
		throw new Error(`wire(): '${ctx.name}' gives resolutions, which belong to the first layer; its layer applies its section of the first layer's file`);
	return inherited.fixpoint().checked;
}

function wireConfigOf(config: LayerConfig, ctx: Pick<IntakeCtx, 'name' | 'inherited' | 'refined'>): WireConfig<any> {
	if (ctx.inherited !== undefined) return { ...config, name: ctx.name } as WireConfig<any>;
	const { extras: _intakeExtras, ...wired } = config;
	const rules = ctx.refined.size === 0 ? wired.rules : { ...wired.rules, ...enrichedTokenRules(ctx.refined) };
	return { ...wired, ...(rules === undefined ? {} : { rules }), name: ctx.name } as WireConfig<any>;
}

export function runLayerPass(base: PendingBase<unknown>, config: LayerConfig): LayerOutput {
	const handle = handleOf(base.grammar.externals);
	if (handle?.pending !== base) throw new Error(`runLayerPass(): the base is not a pending base enrich() made`);
	const { result, roles } = withRoleScope(() => evaluatedLayer(base, handle.source, config));
	return completeLayer(result.evaluated, result.ctx, roles);
}

function evaluatedLayer(base: PendingBase<unknown>, source: GrammarResult, config: LayerConfig): { readonly evaluated: Omit<LayerLists, 'conflicts'>; readonly ctx: LayerCtx } {
	const inherited = layerRecordOf(source);
	const name = config.name ?? source.grammar.name;
	const diagnostics = [...(inherited?.diagnostics ?? []), ...unknownConfigKeys(name, config)];
	const declared = evaluatedConfig(config);
	const refined = inherited === undefined ? refinedTokens(source, config.rules) : new Map<string, RefinedToken>();
	const intakeCtx: IntakeCtx = { config, name, inherited, declared, refined };
	const completed = intake(source, intakeCtx);
	completePendingBase(base, completed);
	const enrichedUpstream = enrichedUpstreamOf(source, completed, intakeCtx);
	const depth = (inherited?.depth ?? 0) + 1;
	const layer: WireLayer = { name, depth, diagnostics, narrows: [], leads: [], renames: [], merges: [], enrichedUpstream: renamedUpstream(enrichedUpstream, inherited) };
	const wired = wireImpl(wireConfigOf(config, { name, inherited, refined }), completed, source, layer, declared);
	const wire = wired.__wireContext__!;
	const anyName = layerSymbols();
	const externals = wired.externals!.call(anyName, anyName, completed.grammar.externals as unknown[]);
	const bodies = wire.evaluatedBodies!;
	const baseRules = baseRulesOf<Rule<'evaluate'>>(completed) ?? {};
	const rules: Record<string, Rule<'evaluate'>> = { ...baseRules };
	for (const [ruleName, body] of bodies) rules[ruleName] = ruleOf(body, ruleName);
	const symbols = layerSymbols(new Set([...Object.keys(rules), ...symbolNamesOf(externals)]));
	const evaluated = evaluatedLists(wired, { base: completed, symbols, externals });
	const view = layerView(name, rules, evaluated, completed);
	const ctx: LayerCtx = {
		...verbCtxOf(view, { effects: [...resolvedEffects(view, wire)], diagnostics }, rules),
		rules,
		created: [...bodies.keys()].filter((ruleName) => !(ruleName in baseRules)),
		config,
		depth,
		inherited,
		upstream: inherited?.upstream ?? (source.grammar as unknown as GrammarJson),
		base: completed,
		resolutions: inherited?.resolutions ?? config.resolutions ?? EMPTY_CONFLICT_RESOLUTIONS,
		conflictsAuthored: (inherited?.derivationRecords.conflictsAuthored ?? false) || config.conflicts !== undefined,
		wire,
		protectedNames: protectedWireRuleNames(wire),
		symbols,
		stageBases: inherited?.stageBases ?? (departsFromBase(wire, config) ? { name, raw: source, enriched: enrichedUpstream, inherited } : undefined),
		enrichedUpstream
	};
	enlistWholeCopies(ctx.lists, wire.copies.values());
	applyNarrows(layer.narrows, ctx);
	applyLeads(layer.leads, ctx);
	refuseChangedBaseCopyMints(wire, ctx.rules);
	if (layer.merges.length > 0) applyMerges(layer.merges, ctx, { ...inherited?.projections.splitFrom, ...splitFromOf(ctx.effects) });
	if (layer.renames.length > 0) applyRenames(layer.renames, ctx, { depth, factoryInline: factoryInlineNames(source, config) });
	return { evaluated, ctx };
}

function factoryInlineNames(source: GrammarResult, config: LayerConfig): ReadonlySet<string> {
	return new Set([...symbolNamesOf((source.grammar as { readonly factoryInline?: unknown }).factoryInline), ...factoryInlineNamesOf(config)]);
}

function departsFromBase(wire: WireContext, config: LayerConfig): boolean {
	return wire.authoredRuleNames.size > 0 || wire.reservedCauses.size > 0 || wire.undeclaredReserved.size > 0 || Object.keys(config.edits ?? {}).length > 0;
}

function layerView(name: string, rules: Record<string, Rule<'evaluate'>>, evaluated: Omit<LayerLists, 'conflicts'>, base: GrammarResult): GrammarRecord {
	return {
		name,
		rules,
		externals: evaluated.externals,
		extras: evaluated.extras ?? base.grammar.extras,
		supertypes: evaluated.supertypes,
		inline: evaluated.inline,
		word: evaluated.word === undefined ? base.grammar.word : symbolNamesOf([evaluated.word]).values().next().value
	};
}

function resolvedEffects(view: GrammarRecord, wire: WireContext): readonly Effect[] {
	const own = wire.bindingEffects.map((effect) => (effect.kind === 'alias' ? scopedAlias(effect, wire.copies) : effect));
	return effectsForOwners(view, [...own, ...wire.copies.values()]) as readonly Effect[];
}

interface ListsCtx {
	readonly base: GrammarResult;
	readonly symbols: Record<string, unknown>;
	readonly externals: unknown;
}

function evaluatedLists(wired: WiredOpts, ctx: ListsCtx): Omit<LayerLists, 'conflicts'> {
	const $ = ctx.symbols;
	const base = ctx.base.grammar as Readonly<Record<string, unknown>>;
	const reserved = base.reserved as Readonly<Record<string, unknown>> | undefined;
	return {
		externals: ctx.externals,
		...(wired.reserved === undefined
			? {}
			: { reserved: Object.fromEntries(Object.entries(wired.reserved).map(([set, words]) => [set, words.call($, $, reserved?.[set] as unknown[])])) }),
		...(wired.extras === undefined ? {} : { extras: wired.extras.call($, $, base.extras as unknown[]) }),
		...(wired.word === undefined ? {} : { word: wired.word.call($, $) }),
		inline: wired.inline?.call($, $, namedSymbols(base.inline)) ?? [],
		supertypes: wired.supertypes?.call($, $, namedSymbols(base.supertypes)) ?? [],
		...(wired.precedences === undefined ? {} : { precedences: wired.precedences.call($, $, base.precedences as unknown[][]) })
	};
}

function resolutionSections(resolutions: ConflictResolutionsInput): readonly ResolutionSectionInput[] {
	return [resolutions, resolutions.bound];
}

function layerConflicts(ctx: LayerCtx): readonly (readonly unknown[])[] {
	const section = resolutionSections(ctx.resolutions)[ctx.depth - 1];
	const own = (section?.resolutions ?? []).map((record) => namedSymbols(record.resolution.symbols));
	if (ctx.depth === 1) return own;
	const withdrawn = section?.withdrawn ?? [];
	const given = ((ctx.base.grammar.conflicts as readonly (readonly unknown[])[] | undefined) ?? [])
		.map((set) => namedSymbols(set))
		.filter((set) => !withdrawn.some((held) => sameConflictSet(held, [...symbolNamesOf(set)])));
	return [...given, ...own];
}

function completeLayer(evaluated: Omit<LayerLists, 'conflicts'>, ctx: LayerCtx, roles: ReadonlyMap<string, ExternalRole>): LayerOutput {
	const { rules, wire, depth } = ctx;
	const renamed = renamedLists({ ...evaluated, conflicts: layerConflicts(ctx), supertypes: ctx.lists.supertypes, inline: ctx.lists.inline }, LAYER_LIST_RENAMES, ctx.effects);
	const view = { grammar: { ...ctx.grammar, rules, supertypes: renamed.supertypes, inline: renamed.inline } };
	const unaliased = dropFlattenedParentAliases(view.grammar, { __wireContext__: wire });
	const given: ReachableGrammar = view.grammar;
	const reachable = reachableRuleNames(
		{ ...given, extras: renamed.extras ?? given.extras, externals: renamed.externals ?? given.externals, word: renamed.word ?? given.word },
		{ protectedNames: ctx.protectedNames }
	);
	const provenanceHere = withoutDeadSources(provenanceOf(ctx.effects, rules), rules, reachable);
	const projections: Provenance =
		ctx.inherited === undefined
			? { splitFrom: provenanceHere.splitFrom, ...(provenanceHere.clones === undefined ? {} : { clones: provenanceHere.clones }), bindingEffects: [] }
			: withoutDeadSources(appendProvenance(ctx.inherited.projections, provenanceHere), rules, reachable);
	const externalRoles = externalRolesOf(ctx, roles);
	stampWiredVariants(view, ctx.base, wire.automaticVariants, new Set(wire.elementSupertypes.keys()), sentinelNamesOf(externalRoles), copyBaseOf(projections.splitFrom));
	const dead = deadEnrichMints(view.grammar, getEnrichMints(ctx.base), reachable);
	const blank = nativeRuleFn<() => Rule<'evaluate'>>('blank');
	const erased = blankedEmptyChoices(rules, dead);
	for (const name of dead) rules[name] = withEmptyChoices(blank(), erased.get(name) ?? []);
	const deadMints = new Set([...[...(ctx.inherited?.deadMints ?? [])].filter((name) => !reachable.has(name)), ...dead]);
	const liftNames = new Map<string, LiftName>([...(ctx.inherited?.liftNames ?? []), ...wire.liftNames]);
	const sections = resolutionSections(ctx.resolutions);
	const supertypes = withoutDeadNames(renamed.supertypes, dead) as readonly unknown[];
	const baseRules = baseRulesOf(ctx.base) ?? {};
	const start = Object.keys(rules)[0];
	const renames = renameMapOf(ctx.effects);
	const vacated = vacatedNames(ctx.effects);
	const bodies = new Map<string, unknown>();
	for (const [name, body] of wire.evaluatedBodies!) bodies.set(name, name === start || dead.has(name) || vacated.has(name) || isRecord(body) ? rules[name] : body);
	for (const name of [...ctx.created, ...unaliased]) if (!bodies.has(name)) bodies.set(name, rules[name]);
	const lists: LayerLists = {
		...renamed,
		inline: withoutDeadNames(renamed.inline, dead) as readonly unknown[],
		supertypes
	};
	const effects = [...(ctx.inherited?.effects ?? []), ...ctx.effects];
	const result = layerResult(ctx, bodies, lists);
	let fixpointResult: LayerFixpoint | undefined;
	const fixpoint = (): LayerFixpoint => (fixpointResult ??= enrichFixpoint(result, ctx, effects, externalRoles));
	const generated = ctx.config.generated === true;
	if (!generated) ctx.diagnostics.push(...fixpoint().diagnostics);
	const own = ownRecordsOf(wire, { supertypes: [...symbolNamesOf(supertypes)], roles, unmatchedGroups: unmatchedGroupPatterns(rules, baseRules, wire, effects) });
	const record: LayerRecord = {
		depth,
		upstream: ctx.upstream,
		firstLayerBase: ctx.inherited?.firstLayerBase ?? ctx.base,
		generated,
		fixpoint,
		resolutions: ctx.resolutions,
		deadMints,
		textTokens: [...getEnrichTextTokens(ctx.base).keys()].filter((name) => !deadMints.has(name)).map((name) => renames.get(name) ?? name),
		liftNames,
		effects,
		records: mergedRecords(ctx.inherited === undefined ? undefined : rewriteInherited(ctx.inherited.records, { effects: ctx.effects, rules }), own),
		synthesized: [...(ctx.inherited?.synthesized ?? []), ...synthesizedOf(new Set([...Object.keys(baseRules), ...bodies.keys()]).size, own)],
		automaticVariants: wire.automaticVariants,
		stageBases: ctx.stageBases,
		enrichedUpstream: ctx.enrichedUpstream,
		projections,
		derivationRecords: derivationRecordsOf(rules, {
			upstream: ctx.upstream,
			liftNames,
			conflicts: {
				resolutions: sections[0]!.resolutions,
				boundResolutions: sections.slice(1, depth).flatMap((section) => section.resolutions),
				conflictsAuthored: ctx.conflictsAuthored
			}
		}),
		diagnostics: ctx.diagnostics
	};
	if (start !== undefined) bodies.set(start, withLayerRecord(rules[start]!, record));
	return { name: ctx.name, bodies, lists, record, wire };
}

function withoutDeadSources(provenance: Provenance, rules: Readonly<Record<string, unknown>>, reachable: ReadonlySet<string>): Provenance {
	const splitFrom = Object.fromEntries(Object.entries(provenance.splitFrom).filter(([copy, source]) => !reachable.has(copy) || !Object.hasOwn(rules, source) || reachable.has(source)));
	const { clones, ...rest } = provenance;
	const live = clones?.filter((copy) => Object.hasOwn(splitFrom, copy)) ?? [];
	return { ...rest, splitFrom, ...(live.length === 0 ? {} : { clones: live }) };
}

function blankedEmptyChoices(rules: Readonly<Record<string, unknown>>, dead: ReadonlySet<string>): ReadonlyMap<string, readonly string[]> {
	const erased = new Map(
		[...dead].flatMap((name) => {
			const records = emptyChoicesWithin(rules[name]);
			return records.length === 0 ? [] : [[name, records] as const];
		})
	);
	if (erased.size === 0) return erased;
	const held = new Set<string>();
	const visit = (body: unknown): void => {
		for (const name of symbolNames(body))
			if (dead.has(name) && !held.has(name)) {
				held.add(name);
				visit(rules[name]);
			}
	};
	for (const [name, body] of Object.entries(rules)) if (!dead.has(name)) visit(body);
	return new Map([...erased].filter(([name]) => held.has(name)));
}

export interface OwnRecordFacts {
	readonly supertypes: readonly string[];
	readonly roles: ReadonlyMap<string, ExternalRole>;
	readonly unmatchedGroups: readonly string[];
}

export function ownRecordsOf(wire: WireContext, facts: OwnRecordFacts): LayerRecords {
	const undeclaredRules = [...wire.undeclaredRules].sort();
	const undeclaredReserved = [...wire.undeclaredReserved].sort();
	const patchSites = [...wire.patchSites]
		.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
		.map(([key, site]) => {
			const renames = wire.renamedFields.get(key)?.map((rename) => rename.from);
			const lifts = wire.liftClaims.get(key);
			return { ...site, ...(renames === undefined ? {} : { renames }), ...(lifts === undefined ? {} : { lifts: [...lifts].sort() }) };
		});
	return {
		options: nonEmpty(wire.options),
		layout: wire.layout,
		renderAs: normalizedBodies(wire.renderAs),
		spellings: spellingFieldsOf(wire.renderAs),
		visibleAs: nonEmpty(wire.visibleAs),
		renderAsProblems: wire.renderAsProblems?.length ? wire.renderAsProblems : undefined,
		externalAliases: wire.externalAliases.size === 0 ? undefined : [...wire.externalAliases.values()],
		upstreamAliasSites: wire.upstreamAliasSites.length === 0 ? undefined : wire.upstreamAliasSites,
		reparseHosts: wire.reparseHosts,
		refineForms: wire.refineForms.size === 0 ? undefined : new Map(wire.refineForms),
		refineDefaults: wire.refineDefaults.size === 0 ? undefined : new Map(wire.refineDefaults),
		ruleCauses: wire.ruleCauses.size === 0 ? undefined : Object.fromEntries(wire.ruleCauses),
		undeclaredRules: undeclaredRules.length === 0 ? undefined : undeclaredRules,
		reservedCauses: wire.reservedCauses.size === 0 ? undefined : Object.fromEntries(wire.reservedCauses),
		undeclaredReserved: undeclaredReserved.length === 0 ? undefined : undeclaredReserved,
		patchSites: patchSites.length === 0 ? undefined : patchSites,
		externalRoles: facts.roles.size === 0 ? undefined : new Map(facts.roles),
		expectDiagnostics: definedEntries(wire.expectDiagnostics),
		expectTestFailures: definedEntries(wire.expectTestFailures),
		protectedRuleNames: [...protectedWireRuleNames(wire), ...facts.supertypes],
		whitespaceCollisions: wire.whitespaceCollisions?.length ? wire.whitespaceCollisions : undefined,
		bodyPatternZeroMatches: facts.unmatchedGroups.length === 0 ? undefined : facts.unmatchedGroups
	};
}

function nonEmpty<T extends object>(value: T | undefined): T | undefined {
	return value === undefined || Object.keys(value).length === 0 ? undefined : value;
}

function definedEntries<V>(entries: Partial<Record<string, V>> | undefined): Record<string, V> | undefined {
	return nonEmpty(Object.fromEntries(Object.entries(entries ?? {}).filter((entry): entry is [string, V] => entry[1] !== undefined)));
}

function normalizedBodies(bodies: Readonly<Record<string, unknown>> | undefined): Record<string, Rule<'evaluate'>> | undefined {
	return nonEmpty(Object.fromEntries(Object.entries(bodies ?? {}).map(([name, body]) => [name, withFollowing(ruleOf(body, name), name)])));
}

function withFollowing(rule: Rule<'evaluate'>, name: string): Rule<'evaluate'> {
	if (isTokenWrapperType(rule.type)) {
		const token = rule as TokenRule<'evaluate'>;
		return { ...token, content: withFollowing(token.content, name) };
	}
	if (rule.type !== PATTERN || !looksAround(rule.value)) return rule;
	const followed = followedText(rule.value);
	if (followed === undefined) throw new Error(`renderAs: '${name}' is written /${rule.value}/; what stands beside a token can only be said by one (?=…) at the end of a fixed text`);
	return { type: STRING, value: followed.text, followedBy: followed.followedBy };
}
