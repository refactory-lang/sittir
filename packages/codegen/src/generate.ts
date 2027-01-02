import { existsSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { computeNodeSCC } from './compiler/scc.ts';
import { tracePhaseRules, traceAssembleNodes } from './trace.ts';
import { compileGrammar, assertCompilation, withOwnModel, type Compilation, type CompileGrammarConfig } from './compiler/compile.ts';
import { readsGrammarBindings } from './dsl/evaluate-package.ts';
import { assertPackageBindingsFresh } from './bindings/module.ts';

import { nativeCrateInput } from './emitters/native-crate.ts';
import { renderModuleSrcDir } from './emitters/render-module-paths.ts';
import { kindIdsEmitInput } from './emitters/kind-id-rust.ts';
import { fieldIdsEmitInput } from './emitters/field-id-rust.ts';
import { configEmitInput } from './emitters/config.ts';
import { grammarPackage, isStableGrammar, nativeCrateDir, parserNameOf, REPO_ROOT, type GrammarPackage } from './grammars.ts';
import { emitEnrichedShapeSource } from './grammar-shapes/emit-grammar-shape.ts';
import { descriptorEmitInput, indexEmitInput } from './emitters/index-file.ts';
import { buildNodeModel, printNodeModel } from './emitters/node-model.ts';
import { accessorClassDiagnostics } from './compiler/model/accessor-classes.ts';
import { leadEffectsOf } from './dsl/verbs/effects.ts';
import { bindingsPathIn, claimsRoot, VOCABULARY_DIR } from './bindings/facts.ts';
import { readBindings } from './bindings/read.ts';
import { docOpeningsOf } from './bindings/doc-openings.ts';
import { readVocabulary } from './bindings/vocabulary.ts';
import { grammarInput } from './bindings/input.ts';
import { stampClaims } from './bindings/stamp-claims.ts';
import { vocabularyDiagnostics } from './bindings/derive.ts';
import { uncapturedKindsText, undeclaredSlotText, unreadClaimText, unreadSlotText, unwrittenModifierText } from './bindings/routes.ts';
import { emitPortable } from './emitters/overlays/portable/index.ts';
import type { PortableTables } from './emitters/projection-input.ts';
import type { EmitInputs, EmitModule } from './emitters/inputs/index.ts';
import type { TypesEmitInput } from './emitters/inputs/types.ts';
import type { OverlayModulePath } from './emitters/overlays/builder-namespace.ts';
import { emitGenerated, emitMessage } from './emit-generated.ts';
import type { PortableMapOutput } from './emitters/overlays/portable/portable-map.ts';
import { apiEmitInput, renderEngineEmitInput, spelledTriviaBuilders } from './emitters/engine.ts';
import { rootKindIds } from './emitters/wrap.ts';
import { backendEmitInput } from './emitters/grammar-runtime.ts';
import { emitAll } from './emitters/emit.ts';
import { foldPlaceDiagnostics } from './emitters/types.ts';
import { completeRenderModule, type RenderModuleBundle } from './emitters/render-module.ts';
import { loadPackageIdTables } from './compiler/generated-metadata.ts';
import { assertGrammarJsonInlineIntegrity } from './compiler/inline-sets.ts';
import { DiagnosticSink, PICK_DIAGNOSTIC_CODES, type CompilerDiagnostic } from './types/diagnostics.ts';
import { OPTION_SLOTS_FILE, optionSlotsEmitInput } from './emitters/option-slots.ts';
import { nameRefusedWords, refusedWordsOf } from '@semmetree/model/portable-table';
import type { GrammarDiagnostic } from '@semmetree/model/diagnostics';
import { REFUSED_WORDS_FILE } from '@semmetree/model/grammars';
import { assertGatePasses, expectationsInEitherSpelling, FLOORED_PORTABLE_CODES, formatCompilerDiagnostics, formatNamingEvents, fromStaleJoinSeams, GrammarDiagnosticError, REFUSED_PORTABLE_CODES, staleExpectEntries } from './compiler/diagnostics/grammar-diagnostics.ts';
import { addUnnamedChoiceListener } from './compiler/collect-slots.ts';

import type { NodeMap, RawGrammar } from './compiler/types.ts';
import type { EmittedTemplates } from './emitters/templates.ts';
import type { DroppedTokens } from './compiler/diagnostics/grammar-diagnostics.ts';
import type { GeneratedIdTables } from './dsl/symbol-table.ts';
import type { SlotGroupingDiagnostic } from './compiler/diagnostics/slot-grouping.ts';
import { lineTerminated, triviaKinds } from './compiler/model/trivia.ts';
import { JOIN_SEAMS_FILE, printJoinSeams, readJoinSeams, settleJoinSeams } from './compiler/model/join-seams/file.ts';
import { deriveJoinSeams, joinFactsOf, joinSeamInputOf, joinStampOf } from './compiler/model/join-seams/index.ts';
import { defaultTriviaForm } from './compiler/model/spelled-trivia.ts';
import { surfaceCompilation } from './emitters/surface/diagnostics.ts';

export interface GeneratedFiles {
	types: string;
	typesInternal: string;
	kinds: string;
	portableMap: PortableMapOutput | undefined;
	descriptor: string;
	renderEngine: string;
	api: string;
	backend: string;
	templates: EmittedTemplates;
	factories: string;
	objectViews: string;
	recordBuilders: string;
	recordViews: string;
	recordRead: string;
	objectRead: string;
	factoriesSetters: string;
	factoriesCounts: string;
	factoriesData: string;
	factoriesWith: string;
	factoriesDrafts: string;
	factoriesDispatch: string;
	builderNamespaceFiles: Readonly<Record<string, string>>;
	utils: string;
	from: string;
	comments: string | undefined;
	consts: string;
	options: string;
	index: string;
	tests: string;
	config: string;
	nodeModel: string;
	portableNodeModel: string | undefined;
	enrichedShape: string | undefined;
	portable: string | undefined;
	portableTables: PortableTables | undefined;
	portableBuild: string | undefined;
	refusedWords: string | undefined;
	optionSlots: string | undefined;
	emitDiagnostics: readonly GrammarDiagnostic[];
	is: string;
	kindIds: string;
	fieldIds: string;
	renderMod: string;
	buildRs: string;
	libRs: string;
	nodeMap: NodeMap;
	generatedIdTables: GeneratedIdTables;
	renderModule?: RenderModuleBundle;
	slotGroupingDiagnostics: readonly SlotGroupingDiagnostic[];
	droppedTokens: readonly DroppedTokens[];
	derivedJoinSeams: string | undefined;
}

export interface GenerateConfig {
	grammar: string;
	outputDir: string;
	strict?: boolean;
	emitRenderModule?: boolean;
	compilation?: Compilation;
	allowDiagnostics?: ReadonlySet<string>;
	rederiveJoinSeams?: boolean;
}

export async function generate(cfg: GenerateConfig): Promise<GeneratedFiles> {
	const unnamedChoiceSlotDiagnostics = new DiagnosticSink();
	const removeUnnamedChoiceListener = addUnnamedChoiceListener((kind) => {
		unnamedChoiceSlotDiagnostics.info({
			code: 'unnamed-choice-slot',
			message: `Unnamed choice slot in kind '${kind ?? '(unknown)'}'`,
			canProceed: true
		});
	});

	try {
		const given = cfg.compilation ?? (await compileFromPackage(grammarPackage(cfg.grammar), cfg));
		const compilation = given.nodeMap.claimed === true ? withOwnModel(given) : given;
		const pkg = compilation.package;
		const { generatedIdTables } = compilation;
		const { raw, linked, normalized, nodeMap } = compilation;
		tracePhaseRules('evaluate', raw.rules);
		tracePhaseRules('link', linked.rules);
		tracePhaseRules('normalize', normalized.rules);
		traceAssembleNodes('assemble', nodeMap.nodes);

		assertGrammarJsonInlineIntegrity(pkg);
		const inlineKinds = new Set(raw.inline);

		assertCompilation(compilation);
		const surfaced = surfaceCompilation(compilation, cfg.allowDiagnostics);
		if (surfaced.blocked.length > 0) throw new GrammarDiagnosticError(surfaced.blocked, surfaced.compilation.grammarDiagnostics);

		const compilerWarnings = compilation.diagnostics
			.all()
			.filter(
				(d): d is CompilerDiagnostic => d.severity === 'warning' && (d as { scope?: unknown }).scope === 'compiler'
			);
		if (compilerWarnings.length > 0) {
			process.stderr.write(formatCompilerDiagnostics(compilerWarnings) + '\n');
		}
		if (nodeMap.namingEvents.length > 0) {
			process.stdout.write(formatNamingEvents(nodeMap.namingEvents) + '\n');
		}

		const rootKind = normalized.root!;
		const triviaKindNames = [...triviaKinds(nodeMap)];

		const evaluateSynthesizedKinds = collectEvaluateSynthesizedKinds(raw);

		nodeMap.scc = computeNodeSCC(nodeMap);

		const joinInput = joinSeamInputOf(nodeMap, compilation.evaluated, generatedIdTables, cfg.grammar);
		const settled = settleJoinSeams(
			readJoinSeams(joinInput.parser.semmetreeDir),
			joinStampOf(joinInput),
			cfg.rederiveJoinSeams === true,
			() => deriveJoinSeams(joinInput)
		);
		if ('stale' in settled) {
			const stale = fromStaleJoinSeams(cfg.grammar, relative(REPO_ROOT, join(joinInput.parser.semmetreeDir, JOIN_SEAMS_FILE)), settled.stale);
			throw new GrammarDiagnosticError([stale], [stale]);
		}
		const joins = joinFactsOf(settled.file, joinInput);
		for (const unmapped of joins.unmapped) {
			compilation.diagnostics.fail({ code: 'join-seam-unmapped', message: `${cfg.grammar}: join seam ${unmapped}` });
		}

		const bindingsFile = bindingsPathIn(pkg.dir);
		const claims = existsSync(bindingsFile) ? (await readBindings(readFileSync(bindingsFile, 'utf8'))).claims : [];
		const nodeModelData = buildNodeModel(nodeMap, generatedIdTables);
		const nodeModel = printNodeModel(nodeModelData);
		const vocabulary = await readVocabulary(VOCABULARY_DIR);
		const routesInput = await grammarInput(cfg.grammar, raw, nodeModelData, bindingsFile, vocabulary);
		const vocabularyRecords = routesInput === undefined ? [] : vocabularyDiagnostics(routesInput);
		assertGatePasses(vocabularyRecords, undefined, cfg.allowDiagnostics);
		if (routesInput !== undefined) stampClaims(nodeMap, routesInput);

		const emitted = emitAll({
			grammar: cfg.grammar,
			...(cfg.allowDiagnostics === undefined ? {} : { allowDiagnostics: cfg.allowDiagnostics }),
			nodeMap,
			generatedIdTables,
			inlineKinds: [...inlineKinds],
			synthesizedKinds: evaluateSynthesizedKinds,
			strict: cfg.strict,
			triviaKinds: triviaKindNames,
			rootKind,
			emitRenderModule: cfg.emitRenderModule,
			expectTestFailures: raw.expectTestFailures,
			reparseHosts: raw.reparseHosts,
			options: raw.options,
			layout: raw.layout,
			renderAs: raw.renderAs,
			joins,
			docComments: docOpeningsOf(claims, nodeMap, (kind) => lineTerminated(nodeMap, kind) === true),
			diagnostics: compilation.diagnostics
		});

		assertCompilation(compilation);

		const misplaced = foldPlaceDiagnostics(nodeMap, cfg.grammar, emitted.kindEntries);
		if (misplaced.length > 0) throw new GrammarDiagnosticError(misplaced, misplaced);
		const portable = routesInput === undefined || !claimsRoot(routesInput.bindings) ? undefined : emitPortable(routesInput, nodeMap, emitted.kindEntries, emitted.templates.bodies, emitted.sitePreferences);
		const portableModule =
			portable === undefined
				? undefined
				: await emitGenerated(cfg.grammar, { module: 'src/portable/build.ts', input: portable.emit });
		const refusedWords = nameRefusedWords([...emitted.from.words, ...(emitted.from.comments?.words ?? [])], portable === undefined ? [] : refusedWordsOf(portable.emit.table).flatMap((list) => list ?? []));
		const moduleText = async <M extends EmitModule>(module: M, path: string, input: EmitInputs[M]): Promise<string> =>
			(await emitGenerated(cfg.grammar, { module, input })).text;
		const [descriptor, index, config, tests] = await Promise.all([
			moduleText('src/descriptor.ts', 'descriptor.ts', descriptorEmitInput({ grammar: cfg.grammar, nodeMap, portable: portable !== undefined })),
			moduleText('src/index.ts', 'index.ts', indexEmitInput()),
			moduleText('vitest.config.ts', join('..', 'vitest.config.ts'), configEmitInput({ grammar: cfg.grammar, stable: isStableGrammar(cfg.grammar) })),
			moduleText('tests/nodes.test.ts', join('..', 'tests', 'nodes.test.ts'), emitted.tests)
		]);
		const emitDiagnostics = (portableModule?.diagnostics ?? []).map(
			(diagnostic): GrammarDiagnostic => ({ scope: 'grammar', grammar: cfg.grammar, code: diagnostic.code, severity: 'warning', canProceed: true, message: emitMessage(diagnostic) })
		);
		const portableDiagnostics = (portable?.pickDiagnostics ?? []).map(
			({ code, path, kinds, holder, slot, arms, slots, text, line }): GrammarDiagnostic => ({
				scope: 'grammar',
				grammar: cfg.grammar,
				code,
				severity: REFUSED_PORTABLE_CODES.has(code) || FLOORED_PORTABLE_CODES.has(code) ? 'error' : code === 'portable-narrowing-intersected' ? 'info' : 'warning',
				canProceed: !REFUSED_PORTABLE_CODES.has(code) && !FLOORED_PORTABLE_CODES.has(code),
				...(holder === undefined ? {} : { ownerKind: holder }),
				...(slot === undefined ? {} : { slotName: slot }),
				message:
					code === 'portable-form-product'
						? `${path}: ${kinds[0]}'s required form slots make ${arms} sibling arms`
						: code === 'portable-value-undecided'
							? `${path}: a ${slot} value builds as any of ${kinds.join(', ')}, and the grammar declares no default arm among them`
							: code === 'portable-owner-undecided'
								? `${path}: ${kinds[0]} takes ${(slots ?? []).join(', ')} through two forms with the same slots and kinds; nothing in the input tells them apart`
								: code === 'portable-token-ambiguous'
									? `${holder}'s slot ${slot}: ${kinds.join(', ')} share the text "${text}", so the text alone does not pick one`
								: code === 'portable-claim-unplaced'
									? `${path}: the claim on ${kinds[0]} names no kind the grammar's model has, so nothing reads as ${path} through it`
								: code === 'portable-claim-unread'
									? `${path}: ${unreadClaimText({ kind: kinds[0]!, holder: holder!, line: line! })}`
								: code === 'portable-kind-uncaptured'
									? `${path}: ${uncapturedKindsText({ names: slots!, holder: holder!, slot: slot!, kinds, line: line! })}`
								: code === 'portable-modifier-unwritten'
									? `${path}: ${unwrittenModifierText({ kind: kinds[0]!, modifier: slot!, line: line! })}`
								: code === 'portable-slot-undeclared'
									? `${path}: ${undeclaredSlotText({ kind: kinds[0]!, slot: slot!, line: line! })}`
								: code === 'portable-slot-unread'
									? `${path}: ${unreadSlotText({ kind: kinds[0]!, slot: slot!, line: line! })}`
								: code === 'portable-kind-unclaimed'
									? `${path}.${slot}: ${kinds[0]} is seated here${(slots ?? []).length > 1 ? ` and at ${(slots ?? []).length - 1} other routes` : ''}, and no claim or container reads it, so a read of it carries the node`
								: code === 'portable-kind-armless'
									? `${path}: ${kinds[0]} reads as a vocabulary path, but no arm builds it${(slots ?? []).length === 0 ? '' : ` (nothing fills ${(slots ?? []).join(', ')})`}, so every read carries it`
								: code === 'portable-integer-partial'
									? `${path}: ${kinds[0]}'s pattern admits integer text the portable read does not parse, so a read of it can carry the node`
								: code === 'portable-value-unshaped'
									? `${path}: its $value is a number, but ${kinds[0]} has no number shape, so no read or build of it carries one`
								: code === 'portable-narrowing-intersected'
									? `${path}.${slot}: each of its kinds holds ${kinds[0]} under a different narrowing, so ${kinds.length === 1 ? 'no node of it fits every one, and it goes in as a structure only' : `it takes only what every one admits: ${kinds.slice(1).join(' | ')}`}`
								: code === 'portable-presence-unflagged'
									? `${holder}'s slot ${slot} is a presence slot that a route seats as a slot; only a modifier builds a presence slot, so claim it as a modifier`
								: code === 'portable-wrapper-seats-differ'
									? `${path}.${slot}: a built ${kinds[0]} has no one place, since its seats leave two chains once it is dropped, or an arm admits it though it can hold a kind the arm refuses`
								: code === 'portable-preset-stepless'
									? `${path}: the claim on ${kinds[0]} tests its own ${text === undefined ? 'kind' : `text "${text}"`}, so its preset takes no step and no read or build can apply it; test a slot ${kinds[0]} holds, or claim the kind as one path`
								: `${path}: nothing picks among ${kinds.join(', ')}${holder === undefined ? ', and no holder slot admits them' : ` in ${holder}'s slot ${slot}`}`
			})
		);
		const stalePortableExpectations = staleExpectEntries(compilation.evaluated, portableDiagnostics, (code) => (PICK_DIAGNOSTIC_CODES as readonly string[]).includes(code));
		assertGatePasses([...portableDiagnostics, ...stalePortableExpectations], expectationsInEitherSpelling(compilation.evaluated), cfg.allowDiagnostics);

		const rootTypeName = nodeMap.nodes.get(rootKind)?.typeName;
		if (rootTypeName === undefined) {
			throw new Error(
				`generate: root kind '${rootKind}' has no NodeMap entry — cannot type the engine root`
			);
		}
		const rootTreeTypeName = emitted.rootTreeTypeName;
		if (rootTreeTypeName === undefined) {
			throw new Error(
				`generate: wrap emitter named no root surface for '${rootKind}' — cannot type engine.parse()`
			);
		}

		const [renderEngine, api, backend, consts, options, kinds, types, typesInternal, is, utils] = await Promise.all([
			moduleText('src/render-engine.ts', 'render-engine.ts', renderEngineEmitInput({ grammar: cfg.grammar, rootTypeName, rootTreeTypeName })),
			moduleText(
				'src/api.ts',
				'api.ts',
				apiEmitInput({
					grammar: cfg.grammar,
					rootTypeName,
					rootTreeTypeName,
					rootKinds: rootKindIds(nodeMap),
					commentCoercer: defaultTriviaForm(nodeMap)?.coercer,
					spelledTrivia: spelledTriviaBuilders(nodeMap),
					portable: portable !== undefined
				})
			),
			moduleText('src/backend.ts', 'backend.ts', backendEmitInput({ grammar: cfg.grammar })),
			moduleText('src/consts.ts', 'consts.ts', emitted.consts),
			moduleText('src/options.ts', 'options.ts', emitted.options),
			moduleText('src/kinds.ts', 'kinds.ts', emitted.kinds),
			moduleText('src/types.ts', 'types.ts', emitted.types),
			moduleText('src/types-internal.ts', 'types-internal.ts', emitted.typesInternal),
			moduleText('src/is.ts', 'is.ts', emitted.is),
			moduleText('src/utils.ts', 'utils.ts', emitted.utils)
		]);
		const overlayModules = await Promise.all(
			(Object.entries(emitted.overlayModules) as [OverlayModulePath, TypesEmitInput][]).map(async ([path, input]) => [path, await moduleText(`src/${path}`, path, input)] as const)
		);

		const draft = emitted.renderModule;
		const renderModule =
			draft === undefined
				? undefined
				: { emit: await completeRenderModule(draft.grammar, draft.emit, moduleText) };
		const optionSlots = optionSlotsEmitInput(nodeMap, emitted.kindEntries);
		const nativeCrate = nativeCrateInput(cfg.grammar, parserNameOf(grammarPackage(cfg.grammar)));
		const result: GeneratedFiles = {
			renderEngine,
			api,
			backend,
			types,
			typesInternal,
			kinds,
			descriptor,
			templates: emitted.templates,
			factories: emitted.factories,
			objectViews: emitted.objectViews,
			recordBuilders: emitted.recordBuilders,
			recordViews: emitted.recordViews,
			recordRead: emitted.recordRead,
			objectRead: emitted.objectRead,
			factoriesSetters: emitted.factoriesSetters,
			factoriesCounts: emitted.factoriesCounts,
			factoriesData: emitted.factoriesData,
			factoriesWith: emitted.factoriesWith,
			factoriesDrafts: emitted.factoriesDrafts,
			factoriesDispatch: emitted.factoriesDispatch,
			builderNamespaceFiles: Object.fromEntries(overlayModules),
			utils,
			from: await moduleText('src/factories/coerce.ts', 'factories/coerce.ts', { items: emitted.from.items, words: refusedWords.named.slice(0, emitted.from.words.length) }),
			comments: emitted.from.comments === undefined ? undefined : await moduleText('src/factories/comments.ts', 'factories/comments.ts', { items: emitted.from.comments.items, words: refusedWords.named.slice(emitted.from.words.length) }),
			consts,
			options,
			index,
			tests,
			config,
			nodeModel,
			portableNodeModel: portable?.nodeModel,
			enrichedShape: compilation.evaluated.firstLayerBase === undefined ? undefined : await emitEnrichedShapeSource(pkg, compilation.evaluated.firstLayerBase),
			portable: portable?.surface,
			portableTables: portable === undefined ? undefined : { read: portable.read, build: portable.emit.table },
			portableBuild: portableModule?.text,
			refusedWords: refusedWords.lists.length === 0 ? undefined : await moduleText('src/refused-words.ts', REFUSED_WORDS_FILE, { lists: refusedWords.lists }),
			optionSlots: optionSlots === undefined ? undefined : await moduleText('src/factories/option-slots.ts', OPTION_SLOTS_FILE, optionSlots),
			portableMap: portable?.map,
			emitDiagnostics: [...accessorClassDiagnostics(nodeMap, cfg.grammar, leadEffectsOf(raw.bindingEffects)), ...vocabularyRecords, ...portableDiagnostics, ...stalePortableExpectations, ...emitDiagnostics],
			is,
			kindIds: await moduleText('src/render/kind_ids.rs', join(renderModuleSrcDir(cfg.grammar), 'kind_ids.rs'), kindIdsEmitInput({ grammar: cfg.grammar, nodeMap, tight: joins.tight, generatedIdTables })),
			fieldIds: await moduleText('src/render/field_ids.rs', join(renderModuleSrcDir(cfg.grammar), 'field_ids.rs'), fieldIdsEmitInput(cfg.grammar, generatedIdTables)),
			buildRs: await moduleText('build.rs', join(nativeCrateDir(cfg.grammar), 'build.rs'), nativeCrate),
			libRs: await moduleText('src/lib.rs', join(nativeCrateDir(cfg.grammar), 'src/lib.rs'), nativeCrate),
			renderMod: await moduleText('src/render/mod.rs', join(renderModuleSrcDir(cfg.grammar), 'mod.rs'), { grammar: cfg.grammar }),
			nodeMap,
			generatedIdTables,
			renderModule,
			slotGroupingDiagnostics: compilation.slotGroupingDiagnostics,
			droppedTokens: emitted.templates.droppedTokens,
			derivedJoinSeams: settled.derived ? printJoinSeams(settled.file) : undefined
		};
		return result;
	} finally {
		removeUnnamedChoiceListener();
	}
}

function collectEvaluateSynthesizedKinds(raw: RawGrammar): ReadonlySet<string> {
	return new Set([...raw.evaluateSynthesized].filter((kind) => raw.ruleCatalog.rootsByKind.has(kind)));
}

export async function compileForGeneration(cfg: CompileGrammarConfig): Promise<Compilation> {
	if (readsGrammarBindings(cfg.package, cfg.evaluation)) await assertPackageBindingsFresh(cfg.package);
	return compileGrammar(cfg);
}

async function compileFromPackage(pkg: GrammarPackage, cfg: GenerateConfig): Promise<Compilation> {
	return compileForGeneration({
		package: pkg,
		generatedIdTables: await loadPackageIdTables(pkg),
		allowDiagnostics: cfg.allowDiagnostics
	});
}
