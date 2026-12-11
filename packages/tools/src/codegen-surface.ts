/**
 * codegen-surface — the single coupling point between `@sittir/tools` and
 * `@sittir/codegen`'s internals.
 *
 * Tools (the discover/inspect diagnostics, and the validators relocated in R9)
 * need to invoke codegen phases/loaders and reference codegen's types — WITHOUT
 * codegen exposing those internals as public API and WITHOUT a static
 * `codegen → tools` package cycle. This module gives both, with codegen
 * unchanged:
 *
 *   - Runtime: `invoke(module, method, ...args)` dynamically imports the codegen
 *     module and calls the export. A dynamic `import()` is the allowed
 *     `tools → codegen` direction resolved lazily, so it creates no static
 *     package edge.
 *   - Types: the `CodegenSurface` map is built from `typeof import('…')` queries,
 *     which give `invoke` the REAL codegen signatures (args checked, return
 *     inferred); the `import('…').T` aliases below surface codegen's REAL shapes.
 *     Both forms are fully runtime-erased, so they add no runtime dependency.
 *
 * The brittleness is the set of internal relative paths — `import()` requires
 * string literals, so the paths live in two lockstep places (the `MODULES`
 * runtime map and the `CodegenSurface` type). Both are CENTRALIZED here, so a
 * codegen file move is a one-file fix rather than a scattered break.
 *
 * Supersedes the hand-cast `loadCodegen` in `discover/pipeline.ts` and the
 * duplicated `loadCodegenModules` helpers in `inspect/`.
 */

// ---------------------------------------------------------------------------
// Runtime module map — the ONLY place tools spells out codegen file paths.
// Relative paths (not `@sittir/codegen/...` subpaths) so no package export is
// required. Keep in lockstep with the `CodegenSurface` literals below.
// ---------------------------------------------------------------------------
import { fileURLToPath } from 'node:url';

const MODULES = {
	evaluate: '../../codegen/src/dsl/evaluate.ts',
	evaluatePackage: '../../codegen/src/dsl/evaluate-package.ts',
	grammars: '../../codegen/src/grammars.ts',
	link: '../../codegen/src/compiler/link.ts',
	normalize: '../../codegen/src/compiler/normalize.ts',
	assemble: '../../codegen/src/compiler/assemble.ts',
	resolveGrammar: '../../codegen/src/dsl/resolve-grammar.ts',
	grammarDiagnostics: '../../codegen/src/compiler/diagnostics/grammar-diagnostics.ts',
	stage: '../../codegen/src/compiler/stage.ts',
	ruleCatalog: '../../codegen/src/compiler/rule-catalog.ts',
	compile: '../../codegen/src/compiler/compile.ts',
	surfaceDiagnostics: '../../codegen/src/emitters/surface/diagnostics.ts',
	patchSites: '../../codegen/src/compiler/diagnostics/patch-sites.ts',
	opaqueFacts: '../../codegen/src/compiler/opaque-facts.ts',
	surface: '../../codegen/src/compiler/model/surface.ts',
	nodeTypesLoader: '../../codegen/src/validate/node-types-loader.ts',
	nativeBinaryFreshness: '../../codegen/src/scripts/native-binary-freshness.ts',
	renderModulePaths: '../../codegen/src/emitters/render-module-paths.ts',
	engineLoader: '../../codegen/src/engine-loader.ts',
	modelNodeMap: '../../codegen/src/compiler/model/node-map.ts',
	emittersShared: '../../codegen/src/emitters/shared.ts',
	modelShared: '../../codegen/src/compiler/model/shared.ts',
	emittersRefine: '../../codegen/src/emitters/refine-emit.ts',
	generatedManifest: '../../codegen/src/scripts/generated-manifest.ts',
	moduleClosure: '../../codegen/src/scripts/module-closure.ts',
	workspaceCheck: '../../codegen/src/scripts/workspace-check.ts',
	treeSitterCli: '../../codegen/src/transpile/tree-sitter-cli.ts',
	indexSnapshot: '../../codegen/src/scripts/index-snapshot.ts',
	variantChildren: '../../codegen/src/compiler/model/variant-children.ts',
	generate: '../../codegen/src/generate.ts',
	generatedMetadata: '../../codegen/src/compiler/generated-metadata.ts',
	symbolTable: '../../codegen/src/dsl/symbol-table.ts',
	spacing: '../../codegen/src/dsl/primitives/spacing.ts',
	preferencePath: '../../codegen/src/dsl/primitives/preference-path.ts',
	optionsBlock: '../../codegen/src/dsl/wire/options-block.ts',
	kindDiscriminant: '../../codegen/src/emitters/kind-discriminant.ts',
	modelKindDiscriminant: '../../codegen/src/compiler/model/kind-discriminant.ts',
	annotations: '../../codegen/src/dsl/annotations.ts',
	rulePatterns: '../../codegen/src/dsl/rule-patterns.ts',
	types: '../../codegen/src/emitters/types.ts',
	templates: '../../codegen/src/emitters/templates.ts',
	joinSeams: '../../codegen/src/compiler/model/join-seams/index.ts',
	from: '../../codegen/src/emitters/from.ts',
	sitePreferences: '../../codegen/src/compiler/model/site-preferences.ts',
	bind: '../../codegen/src/dsl/bind.ts',
	nodeModel: '../../codegen/src/emitters/node-model.ts',
	sourceParser: '../../codegen/src/transpile/source-parser.ts',
	evaluateForDerivation: '../../codegen/src/transpile/evaluate-for-derivation.ts',
	nodeModelRead: '../../codegen/src/emitters/node-model-read.ts',
	recordLines: '../../codegen/src/util/record-lines.ts',
	wrap: '../../codegen/src/emitters/wrap.ts',
	contentHash: '../../codegen/src/util/content-hash.ts',
	writeFileAtomic: '../../codegen/src/util/write-file-atomic.ts',
	vocabularyPaths: '../../codegen/src/bindings/vocabulary-paths.ts',
	runtimeShapes: '../../codegen/src/types/runtime-shapes.ts',
	wrapperChain: '../../codegen/src/compiler/model/wrapper-chain.ts'
} as const;

// ---------------------------------------------------------------------------
// Typed surface — `typeof import()` queries give `invoke` the REAL codegen
// signatures. Runtime-erased. The import() path literals MUST match `MODULES`.
// ---------------------------------------------------------------------------
export interface CodegenSurface {
	evaluate: typeof import('../../codegen/src/dsl/evaluate.ts');
	evaluatePackage: typeof import('../../codegen/src/dsl/evaluate-package.ts');
	grammars: typeof import('../../codegen/src/grammars.ts');
	link: typeof import('../../codegen/src/compiler/link.ts');
	normalize: typeof import('../../codegen/src/compiler/normalize.ts');
	assemble: typeof import('../../codegen/src/compiler/assemble.ts');
	resolveGrammar: typeof import('../../codegen/src/dsl/resolve-grammar.ts');
	grammarDiagnostics: typeof import('../../codegen/src/compiler/diagnostics/grammar-diagnostics.ts');
	stage: typeof import('../../codegen/src/compiler/stage.ts');
	ruleCatalog: typeof import('../../codegen/src/compiler/rule-catalog.ts');
	compile: typeof import('../../codegen/src/compiler/compile.ts');
	surfaceDiagnostics: typeof import('../../codegen/src/emitters/surface/diagnostics.ts');
	patchSites: typeof import('../../codegen/src/compiler/diagnostics/patch-sites.ts');
	opaqueFacts: typeof import('../../codegen/src/compiler/opaque-facts.ts');
	surface: typeof import('../../codegen/src/compiler/model/surface.ts');
	nodeTypesLoader: typeof import('../../codegen/src/validate/node-types-loader.ts');
	nativeBinaryFreshness: typeof import('../../codegen/src/scripts/native-binary-freshness.ts');
	renderModulePaths: typeof import('../../codegen/src/emitters/render-module-paths.ts');
	engineLoader: typeof import('../../codegen/src/engine-loader.ts');
	modelNodeMap: typeof import('../../codegen/src/compiler/model/node-map.ts');
	emittersShared: typeof import('../../codegen/src/emitters/shared.ts');
	modelShared: typeof import('../../codegen/src/compiler/model/shared.ts');
	emittersRefine: typeof import('../../codegen/src/emitters/refine-emit.ts');
	generatedManifest: typeof import('../../codegen/src/scripts/generated-manifest.ts');
	moduleClosure: typeof import('../../codegen/src/scripts/module-closure.ts');
	workspaceCheck: typeof import('../../codegen/src/scripts/workspace-check.ts');
	treeSitterCli: typeof import('../../codegen/src/transpile/tree-sitter-cli.ts');
	indexSnapshot: typeof import('../../codegen/src/scripts/index-snapshot.ts');
	variantChildren: typeof import('../../codegen/src/compiler/model/variant-children.ts');
	generate: typeof import('../../codegen/src/generate.ts');
	generatedMetadata: typeof import('../../codegen/src/compiler/generated-metadata.ts');
	symbolTable: typeof import('../../codegen/src/dsl/symbol-table.ts');
	spacing: typeof import('../../codegen/src/dsl/primitives/spacing.ts');
	preferencePath: typeof import('../../codegen/src/dsl/primitives/preference-path.ts');
	optionsBlock: typeof import('../../codegen/src/dsl/wire/options-block.ts');
	kindDiscriminant: typeof import('../../codegen/src/emitters/kind-discriminant.ts');
	modelKindDiscriminant: typeof import('../../codegen/src/compiler/model/kind-discriminant.ts');
	annotations: typeof import('../../codegen/src/dsl/annotations.ts');
	rulePatterns: typeof import('../../codegen/src/dsl/rule-patterns.ts');
	types: typeof import('../../codegen/src/emitters/types.ts');
	templates: typeof import('../../codegen/src/emitters/templates.ts');
	joinSeams: typeof import('../../codegen/src/compiler/model/join-seams/index.ts');
	from: typeof import('../../codegen/src/emitters/from.ts');
	sitePreferences: typeof import('../../codegen/src/compiler/model/site-preferences.ts');
	bind: typeof import('../../codegen/src/dsl/bind.ts');
	runtimeShapes: typeof import('../../codegen/src/types/runtime-shapes.ts');
	wrapperChain: typeof import('../../codegen/src/compiler/model/wrapper-chain.ts');
	nodeModel: typeof import('../../codegen/src/emitters/node-model.ts');
	sourceParser: typeof import('../../codegen/src/transpile/source-parser.ts');
	evaluateForDerivation: typeof import('../../codegen/src/transpile/evaluate-for-derivation.ts');
	nodeModelRead: typeof import('../../codegen/src/emitters/node-model-read.ts');
	recordLines: typeof import('../../codegen/src/util/record-lines.ts');
	wrap: typeof import('../../codegen/src/emitters/wrap.ts');
	contentHash: typeof import('../../codegen/src/util/content-hash.ts');
	writeFileAtomic: typeof import('../../codegen/src/util/write-file-atomic.ts');
	vocabularyPaths: typeof import('../../codegen/src/bindings/vocabulary-paths.ts');
}

type AnyFn = (...args: never[]) => unknown;
/** Keys of `T` whose value is callable — so `invoke`'s `method` only offers functions. */
type FunctionKeys<T> = { [K in keyof T]-?: NonNullable<T[K]> extends AnyFn ? K : never }[keyof T];

/**
 * Invoke a codegen phase/method by name. Fully typed: `module` and `method`
 * autocomplete, `args` are checked against — and the result is inferred from —
 * the real codegen signature (`Awaited` since the import resolves lazily). The
 * dynamic `import()` keeps this the allowed `tools → codegen` direction with no
 * static package edge.
 */
/**
 * Resolve a `MODULES` path to an absolute file URL anchored at THIS module, so
 * the variable-specifier dynamic import resolves identically under tsx
 * (production) and vitest (tests). A bare relative specifier resolves correctly
 * under tsx but mis-resolves under vitest's transform (it drops the package
 * prefix → `/codegen/...`), so anchoring to `import.meta.url` is required.
 */
function moduleUrl(module: keyof typeof MODULES): string {
	return new URL(MODULES[module], import.meta.url).href;
}

/** The absolute paths of every codegen module this surface can load. */
export function codegenModuleFiles(): string[] {
	return (Object.keys(MODULES) as (keyof typeof MODULES)[]).map((module) => fileURLToPath(moduleUrl(module)));
}

export async function invoke<M extends keyof CodegenSurface, F extends FunctionKeys<CodegenSurface[M]> & string>(
	module: M,
	method: F,
	...args: Parameters<Extract<CodegenSurface[M][F], AnyFn>>
): Promise<Awaited<ReturnType<Extract<CodegenSurface[M][F], AnyFn>>>> {
	// Single boundary cast: a variable-specifier dynamic import is untyped, and
	// the public signature above is what enforces correctness at every call site.
	const mod = (await import(moduleUrl(module))) as Record<string, unknown>;
	const fn = mod[method] as (...a: readonly unknown[]) => unknown;
	return fn(...(args as readonly unknown[])) as Awaited<ReturnType<Extract<CodegenSurface[M][F], AnyFn>>>;
}

/**
 * Load a whole codegen module, fully typed. Use when a consumer needs SEVERAL
 * exports from one module — destructure once and call synchronously — where a
 * per-call `invoke` would force gratuitous `await`s (e.g. `opaqueFacts`/`readFacts`
 * called inline throughout `nodeToConfig`). `invoke` is for one-offs; `load` is
 * for "give me this module". Same lazy dynamic import (the allowed `tools→codegen`
 * direction), and the result is the module's REAL type — no cast at the call site.
 */
export async function load<M extends keyof CodegenSurface>(module: M): Promise<CodegenSurface[M]> {
	return (await import(moduleUrl(module))) as CodegenSurface[M];
}

// ---------------------------------------------------------------------------
// Type aliases — codegen's REAL shapes, surfaced for consumers without codegen
// exporting anything. `import().T` is runtime-erased. Stage types are derived
// from the phase signatures so they can never drift from the real pipeline.
// ---------------------------------------------------------------------------
export type NodeMap = import('../../codegen/src/compiler/types.ts').NodeMap;
export type AssembledNode = import('../../codegen/src/compiler/model/node-map.ts').AssembledNode;
export type RenderBody = import('../../codegen/src/emitters/render-body.ts').Body;
export type GeneratedIdTables = import('../../codegen/src/dsl/symbol-table.ts').GeneratedIdTables;
export type GeneratedKindEntry = import('../../codegen/src/dsl/symbol-table.ts').GeneratedKindEntry;
export type ParserLanguage = import('../../codegen/src/engine-loader.ts').ParserLanguage;
export type ParsedTree = import('../../codegen/src/engine-loader.ts').ParsedTree;
export type TreeParser = import('../../codegen/src/engine-loader.ts').TreeParser;
export type RawGrammar = Awaited<ReturnType<CodegenSurface['evaluate']['evaluate']>>;
export type LinkedGrammar = ReturnType<CodegenSurface['link']['link']>;
export type SimplifiedGrammar = ReturnType<CodegenSurface['normalize']['normalizeGrammar']>;
export type AssembledNodeMap = ReturnType<CodegenSurface['assemble']['assemble']>;
export type Compilation = Awaited<ReturnType<CodegenSurface['compile']['compileGrammar']>>;
export type GrammarDiagnostic =
	import('../../codegen/src/compiler/diagnostics/grammar-diagnostics.ts').GrammarDiagnostic;
export type PolymorphVariantDescriptor = import('../../codegen/src/polymorph-variant.ts').PolymorphVariantDescriptor;
export type PolymorphVariantMap = import('../../codegen/src/polymorph-variant.ts').PolymorphVariantMap;
export type FactoryShape = import('../../codegen/src/emitters/factory-map.ts').FactoryShape;
export type FactorySlotMeta = import('../../codegen/src/emitters/factory-map.ts').FactorySlotMeta;
export type DelimiterFacetRole = import('../../codegen/src/compiler/model/node-map.ts').DelimiterFacetRole;
export type SerializedNodeModel = import('../../codegen/src/emitters/node-model.ts').SerializedNodeModel;
export type RawNodeEntry = import('../../codegen/src/validate/node-types-loader.ts').RawNodeEntry;
export type OpaqueFacts = import('../../codegen/src/compiler/opaque-facts.ts').OpaqueFacts;
export type SpelledTriviaForm = import('../../codegen/src/compiler/model/spelled-trivia.ts').SpelledTriviaForm;
export type SpelledTriviaTable = import('../../codegen/src/compiler/model/spelled-trivia.ts').SpelledTriviaTable;
export type LlvmTool = import('../../codegen/src/scripts/native-binary-freshness.ts').LlvmTool;

// ---------------------------------------------------------------------------
// Convenience: the canonical evaluate → link → normalize → assemble walk.
// (Generalizes the former `discover/pipeline.ts` `buildNodeMap`.)
// ---------------------------------------------------------------------------

/** Evaluate a grammar package by name, stamped with the package's upstream file types. */
export async function evaluateGrammar(grammar: string, options?: { readonly base?: boolean; readonly unbound?: boolean }): Promise<RawGrammar> {
	return invoke('evaluatePackage', 'evaluatePackage', await invoke('grammars', 'grammarPackage', grammar), options);
}

/** Run evaluate → link → normalize for one grammar, returning its SimplifiedGrammar. */
export async function buildSimplifiedGrammar(grammar: string): Promise<SimplifiedGrammar> {
	const raw = await evaluateGrammar(grammar);
	const generatedIdTables = await invoke('compile', 'evaluationIdTables', await invoke('grammars', 'grammarPackage', grammar), undefined, raw);
	const linked = await invoke('link', 'link', raw, { generatedIdTables });
	return invoke('normalize', 'normalizeGrammar', linked);
}

export async function buildNodeMap(grammar: string): Promise<AssembledNodeMap> {
	return compileNodeMap(grammar);
}

export async function compileNodeMap(grammar: string, options: { readonly unbound?: boolean } = {}): Promise<AssembledNodeMap> {
	return (await compileGrammarOf(grammar, options)).nodeMap;
}

/** Compile one grammar, unbound when asked, with the id tables its evaluation reads, and derive its surface. */
export async function compileGrammarOf(grammar: string, options: { readonly unbound?: boolean } = {}): Promise<Compilation> {
	const compilation = await invoke('compile', 'compileGrammar', {
		package: await invoke('grammars', 'grammarPackage', grammar),
		evaluation: { unbound: options.unbound }
	});
	await invoke('surface', 'deriveSurface', compilation);
	return compilation;
}

export const { storageNodeOf } = await load('modelNodeMap');

const FROM_RENDER_RULE: ReadonlySet<AssembledNode['modelType']> = new Set(['branch', 'envelope', 'polymorph', 'lexedPattern', 'supertypeEnvelope']);

export function assembledRuleOf(compilation: Compilation, node: AssembledNode): Compilation['normalized']['rules'][string] | undefined {
	const storage = storageNodeOf(node);
	if (FROM_RENDER_RULE.has(storage.modelType)) return compilation.nodeMap.normalizedRules[storage.kind];
	const rule = compilation.normalized.rules[storage.kind];
	if (rule !== undefined || (storage.modelType !== 'keyword' && storage.modelType !== 'punctuation')) return rule;
	return { type: 'STRING', value: storage.text };
}
