import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join, dirname, relative, resolve } from 'node:path';
import { formatSource } from './format-source.ts';

import { validateRenderableFromNodeMap, formatRenderableReport } from './validate/renderable.ts';

import { compileForGeneration, generate } from './generate.ts';
import { emitGenerated } from './emit-generated.ts';
import { portableModuleInputsOf } from './emitters/projection-input.ts';
import { surfaceCompilation, surfaceDiagnosis } from './emitters/surface/diagnostics.ts';
import { JOIN_SEAMS_FILE } from './compiler/model/join-seams/file.ts';
import type { Compilation } from './compiler/compile.ts';
import { GrammarDiagnosticError, writeDiagnostics, writeGrammarDiagnosticsJson, fromDroppedTokens, fromHelperSlotRead, fromSlotGrouping, fromStaleParser } from './compiler/diagnostics/grammar-diagnostics.ts';
import { blockedRecords, formatGrammarDiagnostics } from '@semmetree/model/grammar-diagnostics';
import type { GrammarDiagnostic } from '@semmetree/model/diagnostics';
import { EmitHaltedError } from './types/diagnostics.ts';
import type { Diagnostic } from '@semmetree/model/diagnostics';
import { drainUnnamedChoiceSlots } from './compiler/collect-slots.ts';
import { transpileOverrides } from './transpile/transpile-overrides.ts';
import { pruneOrphanedPlaceholderRules } from './transpile/prune-grammar-json.ts';
import { generateWithDerivedConflicts } from './transpile/conflict-driver.ts';
import { assertGrammarRuntime } from './transpile/tree-sitter-cli.ts';
import { renderModuleSrcDir } from './emitters/render-module-paths.ts';
import { manifestPath, recordNativeBuild, recordedGeneration, sourceFingerprint, writeManifestForGrammar, type SourceFingerprint } from './scripts/generated-manifest.ts';
import { REPO_ROOT, PORTABLE_FITS_TEST, PORTABLE_SURFACE_FILE, grammarPackage, moduleSpecifier, isGrammar, nativeCrateDir, parserNameOf, semmetreeDirOf, type GrammarPackage } from './grammars.ts';
import { OPTION_SLOTS_FILE } from './emitters/option-slots.ts';
import { GRAMMAR_ENTRY, NODE_MODEL_FILE, PORTABLE_BUILD_FILE, PORTABLE_IS_FILE, PORTABLE_MAP_FILE, PORTABLE_PATHS_FILE, PORTABLE_PROJECT_FILE, PORTABLE_QUERY_FILE, PORTABLE_STRUCTURES_FILE, PORTABLE_READ_TABLE_FILE, PORTABLE_TABLE_FILE, PORTABLE_NODE_MODEL_FILE, REFUSED_WORDS_FILE, nativeCrateRelDir } from '@semmetree/model/grammars';
import { conflictResolutionsPath } from './transpile/conflict-resolutions-file.ts';
import { nativeCrateFiles } from './emitters/native-crate.ts';
import type { NodeMap } from './compiler/types.ts';
import { formatEmitDiff } from './scripts/emit-diff.ts';
import { clearNapiTypedefs } from './scripts/napi-typedefs.ts';
import { WORKSPACE_CHECK, runWorkspaceCheck } from './scripts/workspace-check.ts';
import { asciiJson, assertAsciiSource } from './util/generated-source.ts';
import type { PortableMapOutput } from './emitters/overlays/portable/portable-map.ts';
import { tsrsDiagnostics } from './typecheck.ts';
import { ENRICHED_SHAPE_FILE } from './grammar-shapes/emit-grammar-shape.ts';
import { compareOrdinal } from './util/ordinal.ts';
export interface CodegenOptions {
	grammar: string;
	outputDir: string;
	all?: boolean;
	testsDir?: string;
	compileParser?: boolean;
	transpile?: boolean;
	tsGenerate?: boolean;
	skipTsChain?: boolean;
	buildNative?: boolean;
	nativeDebug?: boolean;
	workspaceCheck?: boolean;
	noEmitDiff?: boolean;
	allowDiagnostics?: string[];
}

export async function writeFile(path: string, content: string): Promise<void> {
	const finalContent = await formatSource(path, content);
	assertAsciiSource(path, finalContent);
	if (existsSync(path)) {
		try {
			if (readFileSync(path, 'utf8') === finalContent) return;
		} catch {}
	}
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, finalContent, 'utf8');
}

async function writePortableMap(semmetreeDir: string, output: PortableMapOutput | undefined): Promise<void> {
	const map = join(dirname(semmetreeDir), 'src', PORTABLE_MAP_FILE);
	const fits = join(dirname(semmetreeDir), PORTABLE_FITS_TEST);
	if (output === undefined) for (const path of [map, fits]) rmSync(path, { force: true });
	else {
		await writeFile(map, output.source);
		await writeFile(fits, output.fits);
	}
}

export const PORTABLE_BUILD_TSCONFIG = 'tsconfig.portable-build.json';

export async function portableBuildTypeDiagnostics(grammar: string, semmetreeDir: string, buildModule: string): Promise<GrammarDiagnostic[]> {
	const dir = resolve(semmetreeDir);
	const tsconfig = join(dir, PORTABLE_BUILD_TSCONFIG);
	const module = resolve(buildModule);
	await writeFile(tsconfig, `${JSON.stringify({ extends: relative(dir, join(REPO_ROOT, 'tsconfig.json')), compilerOptions: { noEmit: true, types: ['node'] }, include: [relative(dir, module)] }, null, '\t')}\n`);
	return tsrsDiagnostics(tsconfig, REPO_ROOT)
		.filter((d) => d.file === undefined || resolve(REPO_ROOT, d.file) === module)
		.map((d): GrammarDiagnostic => ({ scope: 'grammar', grammar, code: 'portable-emit-type', severity: 'warning', canProceed: true, message: `${d.file === undefined ? '' : `${PORTABLE_BUILD_FILE}:${d.line}: `}${d.code} ${d.message}` }));
}

function transpile(pkg: GrammarPackage): void {
	console.log(`Transpiling ${pkg.name} overrides...`);
	console.log(`  → ${transpileOverrides({ package: pkg }).outputPath}`);
}

export async function runTreeSitterGenerate(pkg: GrammarPackage): Promise<void> {
	assertGrammarRuntime();
	transpile(pkg);
	const semmetreeDir = semmetreeDirOf(pkg);
	console.log(`Running 'tree-sitter generate' in ${semmetreeDir}, deriving conflicts...`);
	await generateWithDerivedConflicts(pkg);
	pruneOrphanedPlaceholderRules(semmetreeDir);
	const { recordGeneratedParser } = await import('./transpile/compile-parser.ts');
	recordGeneratedParser(semmetreeDir);
}

export async function runStandaloneSteps(opts: CodegenOptions): Promise<void> {
	const { grammar } = opts;
	const pkg = grammarPackage(grammar);
	if (opts.tsGenerate) await runTreeSitterGenerate(pkg);
	else if (opts.transpile) transpile(pkg);
	if (opts.compileParser) await compileParsers(grammar, pkg);
}

async function compileParsers(grammar: string, pkg: GrammarPackage): Promise<void> {
	console.log(`Compiling ${grammar} parser to WASM...`);
	const { buildParserWasm, ensureUpstreamWasm } = await import('./transpile/compile-parser.ts');
	console.log(`  → ${buildParserWasm(pkg.dir)}`);
	const upstream = ensureUpstreamWasm(pkg.dir);
	console.log(`  → ${upstream.wasmPath}${upstream.built ? '' : ' (current)'}`);
}

export interface PreflightOutcome {
	readonly allowDiagnostics: ReadonlySet<string>;
	readonly compilation?: Compilation;
}

export async function runGrammarDiagnosticsPreflight(input: {
	grammar: string;
	allowDiagnostics: ReadonlySet<string>;
	isTTY: boolean;
	injectedDiagnostics?: readonly GrammarDiagnostic[];
	confirm?: (blocked: readonly GrammarDiagnostic[]) => Promise<boolean>;
}): Promise<PreflightOutcome> {
	let allowDiagnostics = input.allowDiagnostics;
	const pkg = grammarPackage(input.grammar);
	for (;;) {
		const gated =
			input.injectedDiagnostics === undefined
				? await gatedCompilation(pkg, allowDiagnostics)
				: {
						records: input.injectedDiagnostics,
						blocked: blockedRecords(input.injectedDiagnostics, undefined, allowDiagnostics)
					};
		const blockedSet = new Set(gated.blocked);
		const nonBlocking = gated.records.filter((d) => !blockedSet.has(d));
		writeDiagnostics(nonBlocking, formatGrammarDiagnostics);
		if (gated.blocked.length === 0) return { allowDiagnostics, compilation: gated.compilation };

		writeDiagnostics(gated.blocked, formatGrammarDiagnostics);
		if (!input.isTTY || !(await (input.confirm ?? confirmProceed)(gated.blocked))) {
			throw new GrammarDiagnosticError(gated.blocked, gated.records);
		}
		allowDiagnostics = new Set([...allowDiagnostics, ...gated.blocked.map((d) => d.code)]);
		if (input.injectedDiagnostics !== undefined) return { allowDiagnostics };
	}
}

interface GatedCompilation {
	readonly records: readonly GrammarDiagnostic[];
	readonly blocked: readonly GrammarDiagnostic[];
	readonly compilation?: Compilation;
}

export function missingTranspileDiagnostics(pkg: GrammarPackage): GrammarDiagnostic[] {
	const path = conflictResolutionsPath(pkg);
	if (existsSync(path)) return [];
	return [
		{
			scope: 'grammar',
			code: 'transpile-missing',
			severity: 'error',
			grammar: pkg.name,
			message: `${path} is missing: ${GRAMMAR_ENTRY} imports it, and only the full chain writes it.`,
			proposal: `Run gen --grammar ${pkg.name} --all once, which transpiles the grammar and runs tree-sitter generate.`,
			canProceed: false,
			details: { path }
		}
	];
}

async function gatedCompilation(pkg: GrammarPackage, allowDiagnostics: ReadonlySet<string>): Promise<GatedCompilation> {
	const missing = blockedRecords(missingTranspileDiagnostics(pkg), undefined, allowDiagnostics);
	if (missing.length > 0) return { records: missing, blocked: missing };
	const gated = await compileForGeneration({
		package: pkg,
		allowDiagnostics,
		evaluation: { checkGeneratedLayers: true }
	}).then(
		(compiled): GatedCompilation => {
			const { compilation, blocked } = surfaceCompilation(compiled, allowDiagnostics);
			return { records: compilation.grammarDiagnostics, blocked, compilation };
		},
		(error: unknown): GatedCompilation => {
			if (error instanceof EmitHaltedError) writeGrammarDiagnosticsJson([...error.records, ...error.blocking], join(semmetreeDirOf(pkg), 'grammar-diagnostics.json'));
			if (!(error instanceof GrammarDiagnosticError)) throw error;
			const { grammarDiagnostics, blocked } = surfaceDiagnosis({ grammarDiagnostics: error.records, blocked: error.diagnostics, assembled: error.assembled }, allowDiagnostics);
			return { records: grammarDiagnostics, blocked };
		}
	);
	writeGrammarDiagnosticsJson(gated.records, join(semmetreeDirOf(pkg), 'grammar-diagnostics.json'));
	return gated;
}

async function confirmProceed(diagnostics: readonly GrammarDiagnostic[]): Promise<boolean> {
	process.stderr.write(`Diagnostics present (${diagnostics.map((d) => d.code).join(', ')}). Proceed? [y/N] `);
	const chunks: Buffer[] = [];
	for await (const chunk of process.stdin) {
		chunks.push(chunk as Buffer);
		break;
	}
	const answer = Buffer.concat(chunks).toString('utf8').trim().toLowerCase();
	return answer === 'y' || answer === 'yes';
}

export async function runCodegenCli(
	argv: string[],
	env: {
		isTTY?: boolean;
		diagnostics?: readonly GrammarDiagnostic[];
		confirm?: (blocked: readonly GrammarDiagnostic[]) => Promise<boolean>;
	} = {}
): Promise<number> {
	let grammar = '';
	const allowDiagnostics = new Set<string>();
	for (let i = 0; i < argv.length; i++) {
		if ((argv[i] === '--grammar' || argv[i] === '-g') && argv[i + 1]) grammar = argv[++i]!;
		else if (argv[i] === '--allow-diagnostic' && argv[i + 1]) allowDiagnostics.add(argv[++i]!);
	}
	await runGrammarDiagnosticsPreflight({
		grammar,
		allowDiagnostics,
		isTTY: env.isTTY ?? Boolean((process.stdin as NodeJS.ReadStream).isTTY),
		injectedDiagnostics: env.diagnostics,
		confirm: env.confirm
	});
	return 0;
}

async function withInternalCodegenRun<T>(fn: () => Promise<T>): Promise<T> {
	const previous = process.env.SMTREE_INTERNAL_CODEGEN_RUN;
	process.env.SMTREE_INTERNAL_CODEGEN_RUN = '1';
	try {
		return await fn();
	} finally {
		if (previous === undefined) delete process.env.SMTREE_INTERNAL_CODEGEN_RUN;
		else process.env.SMTREE_INTERNAL_CODEGEN_RUN = previous;
	}
}

export async function runCodegen(opts: CodegenOptions): Promise<NodeMap> {
	return withInternalCodegenRun(() => runCodegenInternal(opts));
}

function refuseUnlessAllowed(diagnostics: readonly GrammarDiagnostic[], allowDiagnostics: ReadonlySet<string>): void {
	if (diagnostics.length === 0) return;
	writeDiagnostics(diagnostics, formatGrammarDiagnostics);
	const blocked = diagnostics.filter((d) => !allowDiagnostics.has(d.code));
	if (blocked.length > 0) throw new GrammarDiagnosticError(blocked, diagnostics);
}

async function runCodegenInternal(opts: CodegenOptions, read: SourceFingerprint = sourceFingerprint(opts.grammar)): Promise<NodeMap> {
	const { grammar, outputDir, all, testsDir, noEmitDiff, buildNative, nativeDebug, workspaceCheck } = opts;

	if (!outputDir) {
		throw new Error('Missing required argument: --output. Use --help for usage.');
	}

	const { allowDiagnostics, compilation } = await runGrammarDiagnosticsPreflight({
		grammar,
		allowDiagnostics: new Set(opts.allowDiagnostics ?? []),
		isTTY: Boolean((process.stdin as NodeJS.ReadStream).isTTY)
	});

	const recordEmitDiagnostics = (emitted: readonly Diagnostic[]): void =>
		writeGrammarDiagnosticsJson([...(compilation?.grammarDiagnostics ?? []), ...emitted], join(semmetreeDirOf(grammarPackage(grammar)), 'grammar-diagnostics.json'));

	console.log(`Generating ${grammar} IR...`);
	const result = await generate({
		grammar,
		outputDir,
		emitRenderModule: all,
		compilation,
		allowDiagnostics,
		rederiveJoinSeams: true
	}).catch((error: unknown) => {
		if (error instanceof EmitHaltedError) recordEmitDiagnostics(error.blocking);
		throw error;
	});

	if (result.slotGroupingDiagnostics.length > 0) {
		const mapped = result.slotGroupingDiagnostics.map((d) => fromSlotGrouping(grammar, d));
		writeDiagnostics(mapped, formatGrammarDiagnostics);
	}

	refuseUnlessAllowed(
		result.droppedTokens.map((d) => fromDroppedTokens(grammar, d)),
		allowDiagnostics
	);
	refuseUnlessAllowed(
		(result.renderModule?.emit.helperSlotReads ?? []).map((r) => fromHelperSlotRead(grammar, r)),
		allowDiagnostics
	);

	const outDir = outputDir;
	const semmetreeDir = semmetreeDirOf({ dir: dirname(outDir) });

	await writeFile(join(outDir, 'render-engine.ts'), result.renderEngine);
	await writeFile(join(outDir, 'api.ts'), result.api);
	await writeFile(join(outDir, 'backend.ts'), result.backend);
	rmSync(join(outDir, 'boundary.ts'), { force: true });
	await writeFile(join(outDir, 'types.ts'), result.types);
	await writeFile(join(outDir, 'types-internal.ts'), result.typesInternal);
	await writeFile(join(outDir, 'kinds.ts'), result.kinds);
	const factoriesDir = join(outDir, 'factories');
	rmSync(join(outDir, 'factories.ts'), { force: true });
	rmSync(join(outDir, 'from.ts'), { force: true });
	rmSync(join(factoriesDir, 'build-table.ts'), { force: true });
	rmSync(join(factoriesDir, 'combinators.ts'), { force: true });
	rmSync(join(factoriesDir, 'bundle.ts'), { force: true });
	rmSync(join(factoriesDir, 'index.ts'), { force: true });
	rmSync(join(factoriesDir, 'objects.ts'), { force: true });
	rmSync(join(factoriesDir, 'draft.ts'), { force: true });
	rmSync(join(factoriesDir, 'records.ts'), { force: true });
	rmSync(join(outDir, 'wrap.ts'), { force: true });
	const objectsDir = join(outDir, 'objects');
	const recordsDir = join(outDir, 'records');
	const draftDir = join(outDir, 'draft');
	mkdirSync(objectsDir, { recursive: true });
	mkdirSync(recordsDir, { recursive: true });
	mkdirSync(draftDir, { recursive: true });
	await writeFile(join(factoriesDir, 'raw.ts'), result.factoriesDispatch);
	await writeFile(join(objectsDir, 'build.ts'), result.factories);
	await writeFile(join(objectsDir, 'views.ts'), result.objectViews);
	await writeFile(join(objectsDir, 'read.ts'), result.objectRead);
	await writeFile(join(recordsDir, 'build.ts'), result.recordBuilders);
	await writeFile(join(recordsDir, 'views.ts'), result.recordViews);
	await writeFile(join(recordsDir, 'read.ts'), result.recordRead);
	await writeFile(join(factoriesDir, 'setters.ts'), result.factoriesSetters);
	await writeFile(join(factoriesDir, 'data.ts'), result.factoriesData);
	await writeFile(join(factoriesDir, 'with.ts'), result.factoriesWith);
	await writeFile(join(draftDir, 'build.ts'), result.factoriesDrafts);
	await writeFile(join(factoriesDir, 'coerce.ts'), result.from);
	if (result.comments === undefined) rmSync(join(factoriesDir, 'comments.ts'), { force: true });
	else await writeFile(join(factoriesDir, 'comments.ts'), result.comments);
	await writeFile(join(factoriesDir, 'counts.ts'), result.factoriesCounts);
	for (const [path, text] of Object.entries(result.builderNamespaceFiles)) await writeFile(join(outDir, path), text);
	await writeFile(join(outDir, 'utils.ts'), result.utils);
	await writeFile(join(outDir, 'slots.ts'), result.slots);
	await writeFile(join(outDir, 'consts.ts'), result.consts);
	await writeFile(join(outDir, 'options.ts'), result.options);
	await writeFile(join(outDir, 'is.ts'), result.is);
	await writeFile(join(outDir, 'descriptor.ts'), result.descriptor);
	await writeFile(join(outDir, 'index.ts'), result.index);

	writeFileSync(
		join(semmetreeDir, 'render-bodies.json'),
		JSON.stringify(
			Object.fromEntries([...result.templates.bodies].sort(([a], [b]) => compareOrdinal(a, b))),
			null,
			'\t'
		) + '\n',
		'utf8'
	);

	if (result.derivedJoinSeams !== undefined) writeFileSync(join(semmetreeDir, JOIN_SEAMS_FILE), result.derivedJoinSeams, 'utf8');

	{
		const census = result.templates.seamCensus;
		const total = census.boundaries.length;
		console.log(
			`  seam census: ${total} template boundaries — ` +
				`${census.staticGlued + census.staticSpaced} static ` +
				`(${census.staticGlued} glued, ${census.staticSpaced} spaced), ` +
				`${census.runtimeDerivable} runtime-derivable, ` +
				`${census.runtimeVarying} runtime-varying (residue); ` +
				`origin: ${census.preferenceOrigin} preference, ${census.literalDefaultOrigin} literal-default, ${census.wordDefaultOrigin} word-default, ${census.cascadeOrigin} cascade, ${census.fallbackOrigin} fallback`
		);
		writeFileSync(
			join(semmetreeDir, 'seam-census.json'),
			JSON.stringify(
				{
					total,
					staticGlued: census.staticGlued,
					staticSpaced: census.staticSpaced,
					runtimeDerivable: census.runtimeDerivable,
					runtimeVarying: census.runtimeVarying,
					preferenceOrigin: census.preferenceOrigin,
					literalDefaultOrigin: census.literalDefaultOrigin,
					wordDefaultOrigin: census.wordDefaultOrigin,
					cascadeOrigin: census.cascadeOrigin,
					fallbackOrigin: census.fallbackOrigin,
					boundaries: census.boundaries
				},
				null,
				'\t'
			) + '\n',
			'utf8'
		);
	}

	for (const file of [PORTABLE_PATHS_FILE, PORTABLE_IS_FILE, PORTABLE_STRUCTURES_FILE, PORTABLE_QUERY_FILE, PORTABLE_PROJECT_FILE]) rmSync(join(outDir, file), { force: true });
	await writeFile(join(semmetreeDir, NODE_MODEL_FILE), result.nodeModel);
	if (result.enrichedShape === undefined) rmSync(join(semmetreeDir, ENRICHED_SHAPE_FILE), { force: true });
	else await writeFile(join(semmetreeDir, ENRICHED_SHAPE_FILE), result.enrichedShape);
	if (result.portableNodeModel === undefined) rmSync(join(semmetreeDir, PORTABLE_NODE_MODEL_FILE), { force: true });
	else await writeFile(join(semmetreeDir, PORTABLE_NODE_MODEL_FILE), result.portableNodeModel);
	if (result.portable === undefined) rmSync(join(outDir, PORTABLE_SURFACE_FILE), { force: true });
	else await writeFile(join(outDir, PORTABLE_SURFACE_FILE), result.portable);
	for (const [file, table] of [[PORTABLE_TABLE_FILE, result.portableTables?.build], [PORTABLE_READ_TABLE_FILE, result.portableTables?.read]] as const)
		if (table === undefined) rmSync(join(semmetreeDir, file), { force: true });
		else await writeFile(join(semmetreeDir, file), `${asciiJson(table, '\t')}\n`);
	if (result.portableBuild === undefined) rmSync(join(outDir, PORTABLE_BUILD_FILE), { force: true });
	else await writeFile(join(outDir, PORTABLE_BUILD_FILE), result.portableBuild);
	if (result.refusedWords === undefined) rmSync(join(outDir, REFUSED_WORDS_FILE), { force: true });
	else await writeFile(join(outDir, REFUSED_WORDS_FILE), result.refusedWords);
	if (result.optionSlots === undefined) rmSync(join(outDir, OPTION_SLOTS_FILE), { force: true });
	else await writeFile(join(outDir, OPTION_SLOTS_FILE), result.optionSlots);
	if (result.portableTables !== undefined) {
		const inputs = await portableModuleInputsOf(grammar, outDir, semmetreeDir, result.portableTables, {
			paths: moduleSpecifier(PORTABLE_PROJECT_FILE, PORTABLE_PATHS_FILE),
			is: moduleSpecifier(PORTABLE_QUERY_FILE, PORTABLE_IS_FILE)
		});
		const written = {
			[PORTABLE_PATHS_FILE]: await emitGenerated(grammar, { module: 'src/portable/paths.ts', input: inputs.paths }),
			[PORTABLE_IS_FILE]: await emitGenerated(grammar, { module: 'src/portable/is.ts', input: inputs.is }),
			[PORTABLE_STRUCTURES_FILE]: await emitGenerated(grammar, { module: 'src/portable/structures.ts', input: inputs.structures }),
			[PORTABLE_QUERY_FILE]: await emitGenerated(grammar, { module: 'src/portable/query.ts', input: inputs.query }),
			[PORTABLE_PROJECT_FILE]: await emitGenerated(grammar, { module: 'src/portable/project.ts', input: inputs.project })
		};
		for (const [file, { text, diagnostics }] of Object.entries(written)) {
			if (diagnostics.length > 0) throw new Error(`${grammar}: ${file} is not generated: ${diagnostics.map((diagnostic) => `${diagnostic.code}: ${diagnostic.message}`).join('; ')}`);
			await writeFile(join(outDir, file), text);
		}
	}
	await writePortableMap(semmetreeDir, result.portableMap);
	if (result.portableBuild === undefined) rmSync(join(semmetreeDir, PORTABLE_BUILD_TSCONFIG), { force: true });
	const emitDiagnostics = [...result.emitDiagnostics, ...(result.portableBuild === undefined ? [] : await portableBuildTypeDiagnostics(grammar, semmetreeDir, join(outDir, PORTABLE_BUILD_FILE)))];
	if (emitDiagnostics.length > 0) {
		writeDiagnostics(emitDiagnostics, formatGrammarDiagnostics);
		recordEmitDiagnostics(emitDiagnostics);
	}

	const testsDirResolved = testsDir ?? join(dirname(outDir), 'tests');
	await writeFile(join(testsDirResolved, 'nodes.test.ts'), result.tests);

	await writeFile(join(dirname(outDir), 'vitest.config.ts'), result.config);

	const shouldEmitRustRender = all === true && isGrammar(grammar);

	if (shouldEmitRustRender) {
		const crateDir = nativeCrateDir(grammar);
		const scaffoldCrate = !existsSync(join(crateDir, 'Cargo.toml'));
		for (const file of nativeCrateFiles(grammar, parserNameOf(grammarPackage(grammar)))) await writeFile(join(crateDir, file.path), file.contents);
		await writeFile(join(crateDir, 'build.rs'), result.buildRs);
		await writeFile(join(crateDir, 'src/lib.rs'), result.libRs);
		if (scaffoldCrate) {
			console.log(`  → scaffolded native crate ${nativeCrateRelDir(grammar)}`);
			execSync('pnpm install --prefer-offline', { stdio: 'inherit', cwd: process.cwd() });
		}
		const renderModule = result.renderModule;
		if (!renderModule) {
			throw new Error(`generate() did not return renderModule output for ${grammar}`);
		}
		const emit = renderModule.emit;
		await writeFile(emit.hashRs.path, emit.hashRs.contents);
		await writeFile(emit.hashTs.path, emit.hashTs.contents);
		await writeFile(emit.nodeRs.path, emit.nodeRs.contents);
		await writeFile(emit.optionsRs.path, emit.optionsRs.contents);
		const modRsPath = `${renderModuleSrcDir(grammar)}/mod.rs`;
		if (result.renderMod) await writeFile(modRsPath, result.renderMod);
		if (result.kindIds) {
			const kindIdsPath = `${renderModuleSrcDir(grammar)}/kind_ids.rs`;
			await writeFile(kindIdsPath, result.kindIds);
			console.log(`    ${kindIdsPath}`);
		}
		if (result.fieldIds) {
			const fieldIdsPath = `${renderModuleSrcDir(grammar)}/field_ids.rs`;
			await writeFile(fieldIdsPath, result.fieldIds);
			console.log(`    ${fieldIdsPath}`);
		}
		console.log(`  → Rust render module regenerated for ${grammar}:`);
		console.log(`    ${emit.hashRs.path}`);
		console.log(`    ${emit.hashTs.path}`);
		console.log(`    ${emit.nodeRs.path}`);
		console.log(`    ${emit.optionsRs.path}`);
		console.log(`    ${modRsPath}`);

		if (buildNative !== false) runNativeBuild({ grammar, nativeDebug, workspaceCheck });
	}

	const renderable = validateRenderableFromNodeMap(grammar, result.nodeMap);
	console.log('');
	console.log(formatRenderableReport(renderable));

	const unnamedChoiceKinds = drainUnnamedChoiceSlots();
	if (unnamedChoiceKinds.length > 0) {
		console.warn(
			`\n⚠ ${unnamedChoiceKinds.length} unnamed choice slot(s) in ${grammar} — give each choice an explicit field name in packages/${grammar}/grammar.smtree.ts:\n  ` +
				unnamedChoiceKinds.join('\n  ')
		);
	}
	if (renderable.missing.length > 0) {
		console.warn(
			`\n${renderable.missing.length} un-renderable kind(s) — render() will throw if called on these instances.`
		);
	}

	writeManifestForGrammar(grammar, read);
	console.log(`  → generation recorded in ${manifestPath(grammar)}`);

	if (all && !noEmitDiff) {
		const emitDiff = formatEmitDiff(grammar);
		if (emitDiff) console.log(`\n${emitDiff}`);
	}

	console.log(`
Done! Generated:
  .smtree/render-bodies.json, grammar.ts, types.ts, factories/, utils.ts, from.ts, consts.ts, index.ts
  vitest.config.ts
`);

	return result.nodeMap;
}

function runNativeBuild({ grammar, nativeDebug, workspaceCheck }: Pick<CodegenOptions, 'grammar' | 'nativeDebug' | 'workspaceCheck'>): void {
	const nativeCrate = nativeCrateRelDir(grammar);
	const nativeBuildScript = nativeDebug === true ? 'build:debug' : 'build:gate';
	console.log(
		`  → rebuilding grammar-owned N-API binding for ${grammar}` +
			`${nativeBuildScript === 'build:debug' ? ' (debug + incremental)' : ' (gate profile)'}…`
	);
	clearNapiTypedefs(grammar, process.cwd());
	try {
		execSync(`pnpm -C ${nativeCrate} run ${nativeBuildScript}`, {
			stdio: 'inherit',
			cwd: process.cwd()
		});
	} catch (e) {
		console.error(
			`    N-API rebuild failed for ${grammar}. Native baseline collection will use stale templates. ` +
				`Re-run with --no-build-native to suppress this attempt, or fix the cargo build error.`
		);
		throw e;
	}

	if (workspaceCheck !== false) {
		const status = runWorkspaceCheck(process.cwd());
		if (status !== 0) throw new Error(`${WORKSPACE_CHECK.join(' ')} exited with ${status}`);
	}
}

export async function runNativeOnly(opts: CodegenOptions): Promise<void> {
	await withInternalCodegenRun(async () => {
		const generation = recordedGeneration(opts.grammar);
		if (generation === undefined) throw new Error(`No generation of ${opts.grammar} is on record to build the binding from: run gen --all first.`);
		runNativeBuild(opts);
		recordNativeBuild(opts.grammar, generation);
		console.log(`  → generation recorded in ${manifestPath(opts.grammar)}`);
	});
}

export async function runFullRegen(opts: CodegenOptions): Promise<NodeMap> {
	return withInternalCodegenRun(() => runFullRegenInternal(opts));
}

async function refuseParserOfAnotherGrammar(grammar: string): Promise<void> {
	const { generatedFromCurrentGrammar } = await import('./transpile/compile-parser.ts');
	const pkg = grammarPackage(grammar);
	if (generatedFromCurrentGrammar(pkg)) return;
	const stale = fromStaleParser(grammar, relative(REPO_ROOT, join(semmetreeDirOf(pkg), 'parser.wasm')), 'the grammar, its bindings, its scanner or its generated sources have changed since it was generated');
	throw new GrammarDiagnosticError([stale], [stale]);
}

async function runFullRegenInternal(opts: CodegenOptions): Promise<NodeMap> {
	const { grammar, skipTsChain, tsGenerate } = opts;
	const read = sourceFingerprint(grammar);

	if (!skipTsChain && !opts.transpile && !tsGenerate) {
		console.log(`Full regenerate for ${grammar}: transpile + tree-sitter generate + compile-parser + semmetree codegen`);
		const pkg = grammarPackage(grammar);
		await runTreeSitterGenerate(pkg);
		await compileParsers(grammar, pkg);
	} else if (!tsGenerate) await refuseParserOfAnotherGrammar(grammar);

	return runCodegenInternal(opts, read);
}
