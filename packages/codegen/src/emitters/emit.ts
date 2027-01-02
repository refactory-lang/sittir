import type { OptionsConfig } from '../dsl/wire/options-block.ts';
import { assertReparseHostKeys, type ReparseHostsConfig } from '@semmetree/model/reparse-hosts';
import { isBuilderlessPunctuationLeaf } from '../compiler/model/node-map.ts';
import type { AssembledAlias, AssembledEnum, AssembledKeyword, AssembledList, AssembledPattern, AssembledPunctuation, AuthoredCompound, SlotBearingCompound } from '../compiler/model/node-map.ts';
import { DiagnosticSink, EmitHaltedError } from '../types/diagnostics.ts';
import { resolveRenderRules, whitespaceTextOf } from '../compiler/model/render-rules.ts';
import type { Rule as EvaluatedRule } from '@semmetree/model/rule';
import type { NodeMap } from '../compiler/types.ts';
import { collectGeneratedKindEntries, type GeneratedIdTables } from '../dsl/symbol-table.ts';
import type { EmittedTemplates } from './templates.ts';
import type { RenderModuleDraft } from './render-module.ts';
import type { GrammarName } from '@semmetree/model/grammars';

import { FactoryEmitter } from './factories.ts';
import { FromEmitter, type CoerceEmitDraft } from './from.ts';
import { WrapEmitter } from './wrap.ts';
import { emitTypesModules } from './types.ts';
import { constsEmitInput } from './consts.ts';
import type { ConstsEmitInput, OptionsEmitInput } from './inputs/consts-options.ts';
import type { KindsEmitInput } from './inputs/kinds.ts';
import type { UtilsEmitInput } from './inputs/utils.ts';
import type { TypesEmitInput } from './inputs/types.ts';
import { addressTablesFor, optionsEmitInput } from './options.ts';
import { collectSitePreferences, type SitePreference } from '../compiler/model/site-preferences.ts';
import { isEmitInput } from './is.ts';
import type { IsEmitInput } from './inputs/guards.ts';
import { nodeTestsEmitInput } from './test.ts';
import type { NodeTestsEmitInput } from './inputs/tests.ts';
import { TemplateEmitter, stampStaticSpacing } from './templates.ts';
import { utilsEmitInput } from './client-utils.ts';
import { slotsModule } from './slots-module.ts';
import { collectKindEntries, type KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import { grammarRenderInputs, RenderModuleEmitter } from './render-module.ts';
import { collectingEmitDiagnostics, emitShapeFailures, type EmitCollector } from '../compiler/diagnostics/emit-diagnostics.ts';
import { isGrammar } from '../grammars.ts';
import { classifyTemplateEmission, classifyWrapEmission, reportSkippedParserSymbol } from './shared.ts';
import { classifyFactoryEmission, classifyFromEmission } from '../compiler/model/shared.ts';
import { builderNamespaceFiles, type OverlayModulePath } from './overlays/builder-namespace.ts';
import { collectPolymorphWires } from '../compiler/model/polymorphs.ts';
import { joinsOutsideLists, unreachedJoinSeams } from '../compiler/model/join-seams/index.ts';
import type { JoinFacts } from '@semmetree/model/join-seams';

export interface EmitAllConfig {
	grammar: string;
	nodeMap: NodeMap;
	generatedIdTables: GeneratedIdTables;
	inlineKinds?: readonly string[];
	synthesizedKinds?: ReadonlySet<string>;
	strict?: boolean;
	triviaKinds?: string[];
	rootKind?: string;
	emitRenderModule?: boolean;
	expectTestFailures?: Readonly<Record<string, string>>;
	reparseHosts?: ReparseHostsConfig;
	options?: OptionsConfig;
	layout?: unknown;
	renderAs?: Readonly<Record<string, EvaluatedRule<'evaluate'>>>;
	joins: JoinFacts;
	diagnostics?: DiagnosticSink;
	allowDiagnostics?: ReadonlySet<string>;
}

export interface EmitAllResult {
	factories: string;
	objectViews: string;
	recordBuilders: string;
	recordViews: string;
	recordRead: string;
	objectRead: string;
	factoriesSetters: string;
	factoriesData: string;
	factoriesWith: string;
	factoriesDrafts: string;
	factoriesDispatch: string;
	factoriesCounts: string;
	overlayModules: Readonly<Record<OverlayModulePath, TypesEmitInput>>;
	from: CoerceEmitDraft;
	types: TypesEmitInput;
	typesInternal: TypesEmitInput;
	kinds: KindsEmitInput;
	consts: ConstsEmitInput;
	options: OptionsEmitInput;
	is: IsEmitInput;
	tests: NodeTestsEmitInput;
	templates: EmittedTemplates;
	utils: UtilsEmitInput;
	slots: string;
	renderModule?: RenderModuleDraft;
	rootTreeTypeName?: string;
	kindEntries: readonly KindEnumEntry[];
	sitePreferences: readonly SitePreference[];
}

type RenderModuleEmission = { tag: 'emit'; validGrammar: GrammarName } | { tag: 'skip' };

function classifyRenderModuleEmission(grammar: string, emitRenderModule: boolean | undefined): RenderModuleEmission {
	if (emitRenderModule !== true || !isGrammar(grammar)) return { tag: 'skip' };
	return { tag: 'emit', validGrammar: grammar };
}

export function emitAll(config: EmitAllConfig): EmitAllResult {
	return collectingEmitDiagnostics(config.grammar, (collector) => emitStages(config, collector));
}

function emitStages(config: EmitAllConfig, collector: EmitCollector): EmitAllResult {
	const {
		grammar,
		nodeMap,
		generatedIdTables,
		inlineKinds,
		synthesizedKinds,
		strict,
		triviaKinds,
		rootKind,
		emitRenderModule,
		expectTestFailures,
		reparseHosts,
		options: optionsBlock,
		layout,
		renderAs,
		joins,
		diagnostics
	} = config;
	assertReparseHostKeys(grammar, reparseHosts, new Set([...nodeMap.nodes.keys(), ...collectGeneratedKindEntries(generatedIdTables).flatMap((entry) => (entry.parseName === undefined ? [entry.kind] : [entry.kind, entry.parseName]))]));
	const renderModuleEmission = classifyRenderModuleEmission(grammar, emitRenderModule);
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const resolvedRules = resolveRenderRules(
		{ nodeMap, kindEntries, options: optionsBlock, whitespaceText: whitespaceTextOf(renderAs, nodeMap), tight: joins.tight, tightAfter: joins.tightAfter },
		(spaced) => stampStaticSpacing(nodeMap, grammar, spaced, kindEntries, joins)
	);

	const renderRules = resolvedRules.seamed;
	collector.guard(() => {
		const unreached = unreachedJoinSeams(joins, renderRules.rules, [...nodeMap.nodes.values()].flatMap((node) => ('slots' in node ? node.slots : [])));
		if (unreached.length === 0) return;
		const sink = new DiagnosticSink();
		for (const seam of unreached) sink.fail({ code: 'join-seam-unreached', message: `${grammar}: join seam ${seam} is armed, and no rule or slot holds its position` });
		throw new EmitHaltedError(sink.all());
	});
	collector.guard(() => {
		const refused = [...(nodeMap.slotChoiceTextFailures?.values() ?? [])].flat();
		if (refused.length > 0 && config.allowDiagnostics?.has('slot-choice-text-lost') !== true) throw emitShapeFailures(refused);
	});
	const sitePreferences = collectSitePreferences({ nodeMap, kindEntries, renderRules, options: optionsBlock });

	const { tight } = joins;
	const factoryEmitter = new FactoryEmitter({
		grammar,
		nodeMap,
		tight,
		strict,
		generatedIdTables,
		inlineKinds,
		synthesizedKinds,
		triviaKinds,
		commentSides: joins.commentSides
	});

	const fromEmitter = new FromEmitter({
		grammar,
		nodeMap,
		tight,
		generatedIdTables
	});

	const wrapEmitter = new WrapEmitter({
		grammar,
		nodeMap,
		tight,
		generatedIdTables,
		inlineKinds,
		synthesizedKinds,
		rootKind,
		settersOf: (kind) => factoryEmitter.settersOf(kind)
	});

	const addressTables = addressTablesFor(nodeMap, kindEntries, sitePreferences, optionsBlock);
	const renderJoins = joinsOutsideLists(joins, renderRules.noExtrasLists);
	const templateEmitter = new TemplateEmitter({ grammar, nodeMap, renderRules, kindEntries, joins: renderJoins, diagnostics });

	const renderModuleEmitterInst =
		renderModuleEmission.tag === 'emit'
			? new RenderModuleEmitter({
					grammar: renderModuleEmission.validGrammar,
					nodeMap,
					generatedIdTables,
					...grammarRenderInputs(renderModuleEmission.validGrammar, {
						renderRules,
						options: optionsBlock,
			layout,
						renderAs,
						sites: sitePreferences,
						addresses: addressTables,
						joins: renderJoins
					})
				})
			: undefined;

	dispatchNodeMapByTaxonomy(
		{ factoryEmitter, fromEmitter, wrapEmitter, templateEmitter, renderModuleEmitterInst },
		{ nodeMap, kindEntries, inlineKinds, synthesizedKinds },
		collector
	);

	const factories = collector.guard(() => factoryEmitter.finalize());
	const objectViews = collector.guard(() => factoryEmitter.finalizeViews());
	const recordBuilders = collector.guard(() => factoryEmitter.finalizeRecords());
	const factoriesSetters = collector.guard(() => factoryEmitter.finalizeSetters());
	const factoriesData = collector.guard(() => factoryEmitter.finalizeData());
	const factoriesWith = collector.guard(() => factoryEmitter.finalizeWith());
	const factoriesDrafts = collector.guard(() => factoryEmitter.finalizeDrafts());
	const factoriesDispatch = factories === undefined ? undefined : collector.guard(() => factoryEmitter.finalizeDispatch(factories));
	const from = collector.guard(() => fromEmitter.finalize());
	const factoriesCounts = collector.guard(() => factoryEmitter.finalizeCounts(fromEmitter.counted));
	const recordViews = collector.guard(() => wrapEmitter.finalize());
	const recordRead = collector.guard(() => wrapEmitter.finalizeRead());
	const objectRead = collector.guard(() => wrapEmitter.finalizeObjectRead());
	const templates = collector.guard(() => templateEmitter.finalize());
	const renderModule = templates === undefined ? undefined : collector.guard(() => renderModuleEmitterInst?.finalize(templates));

	const wires = collector.guard(() => collectPolymorphWires(nodeMap));
	const namespaceFiles = wires === undefined ? undefined : collector.guard(() => builderNamespaceFiles({ nodeMap, tight, wires }));
	const typeModules =
		wires === undefined || namespaceFiles === undefined
			? undefined
			: collector.guard(() =>
					emitTypesModules({
						grammar,
						nodeMap,
						tight,
						generatedIdTables,
						sites: sitePreferences,
						addresses: addressTables,
						triviaKinds,
						wires,
						entryRows: namespaceFiles.entryRows
					})
				);
	const consts = collector.guard(() => constsEmitInput({ grammar, nodeMap, tight }));
	const options = collector.guard(() => optionsEmitInput({ nodeMap, kindEntries, renderRules, options: optionsBlock, layout, sites: sitePreferences, addresses: addressTables }));
	const is = collector.guard(() => isEmitInput({ grammar, nodeMap, generatedIdTables }));
	const tests = templates === undefined ? undefined : collector.guard(() => nodeTestsEmitInput({ grammar, nodeMap, generatedIdTables, expectTestFailures, renderBodies: templates.bodies }));
	const utils = collector.guard(() => utilsEmitInput({ grammar, nodeMap, kindEntries, tight, triviaKinds, structure: factoryEmitter.structure }));
	const slots = utils === undefined ? undefined : collector.guard(() => slotsModule(utils.querySlots, kindEntries));

	collector.assertClear();
	if (
		factories === undefined ||
		objectViews === undefined ||
		recordBuilders === undefined ||
		factoriesSetters === undefined ||
		factoriesData === undefined ||
		factoriesWith === undefined ||
		factoriesDrafts === undefined ||
		factoriesDispatch === undefined ||
		from === undefined ||
		factoriesCounts === undefined ||
		recordViews === undefined ||
		recordRead === undefined ||
		objectRead === undefined ||
		templates === undefined ||
		namespaceFiles === undefined ||
		typeModules === undefined ||
		consts === undefined ||
		options === undefined ||
		is === undefined ||
		tests === undefined ||
		utils === undefined ||
		slots === undefined
	) {
		throw new Error('an emission stage produced nothing though no diagnostic was collected');
	}
	const { types, internal: typesInternal, kinds } = typeModules;

	return {
		factories,
		objectViews,
		recordBuilders,
		recordViews,
		recordRead,
		objectRead,
		factoriesSetters,
		factoriesData,
		factoriesWith,
		factoriesDrafts,
		factoriesDispatch,
		factoriesCounts,
		overlayModules: namespaceFiles.modules,
		from,
		types,
		typesInternal,
		kinds,
		consts,
		options,
		is,
		tests,
		templates,
		utils,
		slots,
		renderModule,
		rootTreeTypeName: wrapEmitter.rootTreeTypeName,
		kindEntries,
		sitePreferences
	};
}

export interface NodeDispatchEmitters {
	readonly factoryEmitter: FactoryEmitter;
	readonly fromEmitter: FromEmitter;
	readonly wrapEmitter: WrapEmitter;
	readonly templateEmitter: TemplateEmitter;
	readonly renderModuleEmitterInst: RenderModuleEmitter | undefined;
}

export interface NodeDispatchContext {
	readonly nodeMap: NodeMap;
	readonly kindEntries: ReturnType<typeof collectKindEntries>;
	readonly inlineKinds: readonly string[] | undefined;
	readonly synthesizedKinds: ReadonlySet<string> | undefined;
}

export function dispatchNodeMapByTaxonomy(emitters: NodeDispatchEmitters, ctx: NodeDispatchContext, collector: EmitCollector): void {
	const { factoryEmitter, fromEmitter, wrapEmitter, templateEmitter, renderModuleEmitterInst } = emitters;
	const { nodeMap, kindEntries, inlineKinds, synthesizedKinds } = ctx;

	for (const [kind, node] of nodeMap.nodes) {
		collector.guard(() => {
			const each = (emits: boolean, call: () => void): void => {
				if (emits) collector.guard(call);
			};
			const factoryEmission = classifyFactoryEmission(kind, node, {
				nodeMap,
				kindEntries,
				inlineKinds,
				synthesizedKinds
			});
			if (
				factoryEmission === 'skip-inline-kind' ||
				factoryEmission === 'skip-synthesized-kind' ||
				factoryEmission === 'skip-missing-parser-symbol'
			) {
				reportSkippedParserSymbol(kind, 'factory', factoryEmission);
			}

			const fromEmission = classifyFromEmission(kind, node, {
				nodeMap,
				kindEntries
			});
			const wrapEmission = classifyWrapEmission(kind, node, {
				kindEntries,
				inlineKinds,
				synthesizedKinds
			});
			if (
				wrapEmission === 'skip-inline-kind' ||
				wrapEmission === 'skip-synthesized-kind' ||
				wrapEmission === 'skip-missing-parser-symbol'
			) {
				reportSkippedParserSymbol(kind, 'wrap', wrapEmission);
			}
			const templateEmission = classifyTemplateEmission(node);

			switch (node.modelType) {
				case 'alias':
					switch (node.storageNode.modelType) {
						case 'supertype':
							break;
						case 'pattern':
						case 'enum': {
							const leaf = node as AssembledAlias<AssembledPattern | AssembledEnum>;
							each(factoryEmission === 'emit', () => factoryEmitter.emitLeaf(leaf));
							each(fromEmission === 'emit', () => fromEmitter.emitLeaf(leaf));
							each(templateEmission === 'emit', () => templateEmitter.emitLeaf(leaf));
							each(true, () => renderModuleEmitterInst?.emitLeaf?.(leaf));
							break;
						}
						case 'keyword':
						case 'punctuation': {
							if (isBuilderlessPunctuationLeaf(node)) break;
							const leaf = node as AssembledAlias<AssembledKeyword | AssembledPunctuation>;
							each(factoryEmission === 'emit', () => factoryEmitter.emitLeaf(leaf));
							each(fromEmission === 'emit', () => fromEmitter.emitLeaf(leaf));
							each(templateEmission === 'emit', () => templateEmitter.emitLeaf(leaf));
							each(true, () => renderModuleEmitterInst?.emitLeaf?.(leaf));
							break;
						}
						case 'list': {
							const list = node as AssembledAlias<AssembledList>;
							each(factoryEmission === 'emit', () => factoryEmitter.emitSeparatedList(list));
							each(fromEmission === 'emit', () => fromEmitter.emitSeparatedList(list));
							each(wrapEmission === 'emit', () => wrapEmitter.emitSeparatedList(list));
							each(templateEmission === 'emit', () => templateEmitter.emitBranch(list));
							each(true, () => renderModuleEmitterInst?.emitBranch?.(list));
							break;
						}
						default: {
							const branch = node as AssembledAlias<SlotBearingCompound>;
							each(fromEmission === 'emit', () => fromEmitter.emitBranch(branch as AssembledAlias<AuthoredCompound>));
							each(factoryEmission === 'emit', () => factoryEmitter.emitBranch(branch as AssembledAlias<AuthoredCompound>));
							each(wrapEmission === 'emit', () => wrapEmitter.emitBranch(branch as AssembledAlias<AuthoredCompound>));
							each(templateEmission === 'emit', () => templateEmitter.emitBranch(branch));
							each(true, () => renderModuleEmitterInst?.emitBranch?.(branch));
						}
					}
					break;
				case 'pattern':
				case 'enum':
					each(factoryEmission === 'emit', () => factoryEmitter.emitLeaf(node));
					each(fromEmission === 'emit', () => fromEmitter.emitLeaf(node));
					each(templateEmission === 'emit', () => templateEmitter.emitLeaf(node));
					each(true, () => renderModuleEmitterInst?.emitLeaf?.(node));
					break;
				case 'keyword':
				case 'punctuation':
					if (isBuilderlessPunctuationLeaf(node)) break;
					each(factoryEmission === 'emit', () => factoryEmitter.emitLeaf(node));
					each(fromEmission === 'emit', () => fromEmitter.emitLeaf(node));
					each(templateEmission === 'emit', () => templateEmitter.emitLeaf(node));
					each(true, () => renderModuleEmitterInst?.emitLeaf?.(node));
					break;
				case 'envelope':
				case 'branch':
				case 'lexedPattern':
				case 'polymorph':
				case 'supertypeEnvelope':
					each(fromEmission === 'emit', () => fromEmitter.emitBranch(node));
					each(factoryEmission === 'emit', () => factoryEmitter.emitBranch(node));
					each(wrapEmission === 'emit', () => wrapEmitter.emitBranch(node));
					each(templateEmission === 'emit', () => templateEmitter.emitBranch(node));
					each(true, () => renderModuleEmitterInst?.emitBranch?.(node));
					break;
				case 'list':
					each(factoryEmission === 'emit', () => factoryEmitter.emitSeparatedList(node));
					each(fromEmission === 'emit', () => fromEmitter.emitSeparatedList(node));
					each(wrapEmission === 'emit', () => wrapEmitter.emitSeparatedList(node));
					each(templateEmission === 'emit', () => templateEmitter.emitBranch(node));
					each(true, () => renderModuleEmitterInst?.emitBranch?.(node));
					break;
			}
		});
	}
}
