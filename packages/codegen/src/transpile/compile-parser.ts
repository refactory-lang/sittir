import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, copyFileSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, relative, resolve, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ensureWasmToolchain, runTreeSitterCli, treeSitterToolchain } from './tree-sitter-cli.ts';
import { type GrammarPackage, REPO_ROOT, UPSTREAM_GENERATION_CONFLICTS, semmetreeDirOf, upstreamScannerDirOf, upstreamWasmOf } from '../grammars.ts';
import { transpileOverrides } from './transpile-overrides.ts';
import { BASE_ENTRY, upstreamPackage, type GrammarName } from '@semmetree/model/grammars';
import { sha256 } from '../util/content-hash.ts';
import { filesUnder, namedFrom, type PathFlavor } from '../util/files.ts';
import { writeFileAtomic } from '../util/write-file-atomic.ts';
import { parserSourceFiles, quotedIncludesOf } from './parser-sources.ts';
import { fromStaleParser, GrammarDiagnosticError } from '../compiler/diagnostics/grammar-diagnostics.ts';
import { pruneOrphanedPlaceholderRules } from './prune-grammar-json.ts';

const UPSTREAM_RECORD = 'upstream.json';
const PARSER_RECORD = 'parser.json';
const PARSER_WASM = 'parser.wasm';

export interface UpstreamRecord {
	readonly key: string;
	readonly toolchain: readonly string[];
	readonly wasm: string;
}

function readRecord<R>(path: string): Partial<R> | undefined {
	if (!existsSync(path)) return undefined;
	try {
		return JSON.parse(readFileSync(path, 'utf8')) as Partial<R>;
	} catch (e) {
		if (e instanceof SyntaxError) return undefined;
		throw e;
	}
}

const writeRecord = <R>(path: string, record: Partial<R>): void => writeFileAtomic(path, `${JSON.stringify(record, null, '\t')}\n`);

export function readUpstreamRecord(semmetreeDir: string): Partial<UpstreamRecord> | undefined {
	return readRecord<UpstreamRecord>(join(semmetreeDir, UPSTREAM_RECORD));
}

export function writeUpstreamRecord(semmetreeDir: string, record: UpstreamRecord): void {
	writeRecord<UpstreamRecord>(join(semmetreeDir, UPSTREAM_RECORD), record);
}

export function buildParserWasm(grammarDir: string): string {
	const semmetreeDir = semmetreeDirOf({ dir: grammarDir });
	const wasmPath = join(semmetreeDir, PARSER_WASM);
	syncExternalScanner(grammarDir, semmetreeDir);
	const source = parserSourceKey(semmetreeDir);
	const generated = generatedParserKey(semmetreeDir);
	if (generated === null || readParserRecord(semmetreeDir).generated !== generated) {
		const stale = fromStaleParser(basename(grammarDir), relative(REPO_ROOT, wasmPath), 'parser.c was not generated from the grammar.json beside it');
		throw new GrammarDiagnosticError([stale], [stale]);
	}
	runTreeSitterCli(['build', '--wasm', '-o', PARSER_WASM], semmetreeDir, 'pipe');
	writeParserRecord(semmetreeDir, { generated, source, wasm: sha256(readFileSync(wasmPath)) });
	return wasmPath;
}

interface ParserRecordFile extends ParserRecord {
	readonly generated: string;
}

function readParserRecord(semmetreeDir: string): Partial<ParserRecordFile> {
	return readRecord<ParserRecordFile>(join(semmetreeDir, PARSER_RECORD)) ?? {};
}

function writeParserRecord(semmetreeDir: string, record: Partial<ParserRecordFile>): void {
	writeRecord<ParserRecordFile>(join(semmetreeDir, PARSER_RECORD), record);
}

function generatedParserKey(semmetreeDir: string): string | null {
	const files = ['grammar.json', 'parser.c'].map((file) => join(semmetreeDir, 'src', file));
	return files.every((file) => existsSync(file)) ? sha256(files.map((file) => sha256(readFileSync(file))).join('\0')) : null;
}

export function recordGeneratedParser(semmetreeDir: string): void {
	const generated = generatedParserKey(semmetreeDir);
	if (generated === null) throw new Error(`recordGeneratedParser: ${semmetreeDir} holds no generated parser`);
	const { source, wasm, generated: recorded } = readParserRecord(semmetreeDir);
	if (recorded !== generated) writeParserRecord(semmetreeDir, { generated, source, wasm });
}

export interface ParserRecord {
	readonly source: string;
	readonly wasm: string;
}

export function ensureParserWasm(grammarDir: string): { readonly wasmPath: string; readonly built: boolean } {
	const parser = builtParserWasm(grammarDir);
	if (parser.fresh) return { wasmPath: parser.wasmPath, built: false };
	return { wasmPath: buildParserWasm(grammarDir), built: true };
}

export type BuiltWasm<R> = { readonly wasmPath: string } & (
	| { readonly fresh: true; readonly bytes: Uint8Array; readonly record: R }
	| { readonly fresh: false; readonly reason: string }
);

export type ParserWasm = BuiltWasm<ParserRecord>;

function recordedWasm<R extends { readonly wasm: string }>(wasmPath: string, recordName: string, current: (recorded: Partial<R>) => R | string): BuiltWasm<R> {
	if (!existsSync(wasmPath)) return { wasmPath, fresh: false, reason: 'it does not exist' };
	const recorded = readRecord<R>(join(dirname(wasmPath), recordName));
	if (recorded === undefined) return { wasmPath, fresh: false, reason: `no ${recordName} records what it was built from` };
	const record = current(recorded);
	if (typeof record === 'string') return { wasmPath, fresh: false, reason: record };
	const bytes = new Uint8Array(readFileSync(wasmPath));
	if (sha256(bytes) !== record.wasm) return { wasmPath, fresh: false, reason: `its bytes are not the ones ${recordName} records` };
	return { wasmPath, fresh: true, bytes, record };
}

export function builtParserWasm(grammarDir: string): ParserWasm {
	const semmetreeDir = semmetreeDirOf({ dir: grammarDir });
	return recordedWasm<ParserRecord>(join(semmetreeDir, PARSER_WASM), PARSER_RECORD, ({ source, wasm = '' }) =>
		source === parserSourceKey(semmetreeDir) ? { source, wasm } : 'it was built from other sources than it reads now'
	);
}

export function builtUpstreamWasm(grammarDir: string): BuiltWasm<UpstreamRecord> {
	return recordedWasm<UpstreamRecord>(upstreamWasmOf({ dir: grammarDir }), UPSTREAM_RECORD, ({ key = '', toolchain = [], wasm = '' }) => ({ key, toolchain, wasm }));
}

export function generatedFromCurrentGrammar(pkg: GrammarPackage): boolean {
	const semmetreeDir = semmetreeDirOf(pkg);
	if (readParserRecord(semmetreeDir).generated !== generatedParserKey(semmetreeDir)) return false;
	const work = mkdtempSync(join(tmpdir(), 'semmetree-grammar-'));
	const isCommitted = (path: string): boolean => {
		const committed = join(semmetreeDir, relative(work, path));
		return existsSync(committed) && readFileSync(path).equals(readFileSync(committed));
	};
	try {
		transpileOverrides({ package: pkg, outputDir: work });
		if (!filesUnder(work).every(isCommitted)) return false;
		const src = join(work, 'src');
		mkdirSync(src, { recursive: true });
		runTreeSitterCli(['generate', '--no-parser', '-o', src], semmetreeDir, 'pipe');
		pruneOrphanedPlaceholderRules(work);
		return isCommitted(join(src, 'grammar.json'));
	} finally {
		rmSync(work, { recursive: true, force: true });
	}
}

export function parserSourceKey(semmetreeDir: string, flavor?: PathFlavor): string {
	const hash = createHash('sha256');
	for (const { name, file } of namedFrom(semmetreeDir, parserSourceFiles(join(semmetreeDir, 'src')), flavor)) hash.update(name).update('\0').update(readFileSync(file));
	return hash.digest('hex');
}

export function withUpstreamGrammar<T>(grammarDir: string, use: (dir: string, scannerFiles: readonly string[]) => T): T {
	const work = mkdtempSync(join(tmpdir(), 'semmetree-upstream-'));
	try {
		const dir = join(work, 'upstream', 'grammar');
		mkdirSync(dir, { recursive: true });
		writeFileSync(join(dir, 'grammar.js'), upstreamEntryOf(grammarDir));
		for (const file of ['package.json', 'tree-sitter.json']) copyFileSync(join(semmetreeDirOf({ dir: grammarDir }), file), join(dir, file));
		return use(dir, syncExternalScanner(grammarDir, dir));
	} finally {
		rmSync(work, { recursive: true, force: true });
	}
}

function upstreamEntryOf(grammarDir: string): string {
	const base = JSON.stringify(pathToFileURL(join(grammarDir, BASE_ENTRY)).href);
	const conflicts = UPSTREAM_GENERATION_CONFLICTS[grammarDir.split('/').pop() as GrammarName] ?? [];
	if (conflicts.length === 0) return `export { default } from ${base};\n`;
	const pairs = conflicts.map((pair) => `[${pair.map((name) => `$.${name}`).join(', ')}]`).join(', ');
	return `import base from ${base};\nexport default grammar(base, { name: base.grammar.name, rules: {}, conflicts: ($, previous) => previous.concat([${pairs}]) });\n`;
}

export function upstreamKeyOf(dir: string, scannerFiles: readonly string[], toolchain: readonly string[] = treeSitterToolchain()): string {
	runTreeSitterCli(['generate', '--no-parser'], dir, 'pipe');
	const hash = createHash('sha256').update(toolchain.join('\0')).update(readFileSync(join(dir, 'src', 'grammar.json')));
	for (const { name, file } of namedFrom(dir, scannerFiles)) hash.update(name).update(readFileSync(file));
	return hash.digest('hex');
}

export function buildUpstreamWasm(grammarDir: string, out: string): string {
	const wasmPath = resolve(out);
	withUpstreamGrammar(grammarDir, (dir) => {
		runTreeSitterCli(['generate'], dir, 'pipe');
		runTreeSitterCli(['build', '--wasm', '-o', wasmPath], dir, 'pipe');
	});
	return wasmPath;
}

export function ensureUpstreamWasm(grammarDir: string): { readonly wasmPath: string; readonly built: boolean } {
	const semmetreeDir = semmetreeDirOf({ dir: grammarDir });
	const current = builtUpstreamWasm(grammarDir);
	const { wasmPath } = current;
	ensureWasmToolchain();
	const toolchain = treeSitterToolchain();
	return withUpstreamGrammar(grammarDir, (dir, scannerFiles) => {
		const key = upstreamKeyOf(dir, scannerFiles, toolchain);
		const built = !current.fresh || current.record.key !== key;
		if (built) {
			runTreeSitterCli(['generate'], dir, 'pipe');
			runTreeSitterCli(['build', '--wasm', '-o', wasmPath], dir, 'pipe');
		}
		writeUpstreamRecord(semmetreeDir, { key, toolchain, wasm: current.fresh && !built ? current.record.wasm : sha256(readFileSync(wasmPath)) });
		return { wasmPath, built };
	});
}

function syncExternalScanner(grammarDir: string, targetDir: string): readonly string[] {
	const grammarName = grammarDir.split('/').pop() ?? '';
	const scannerDir = upstreamScannerDirOf(join(grammarDir, 'node_modules', upstreamPackage(grammarName)), grammarName);
	if (scannerDir === undefined) return [];
	const baseScanner = join(scannerDir, 'scanner.c');
	if (!existsSync(baseScanner)) return [];

	const targetScanner = join(targetDir, 'src', 'scanner.c');
	const present = existsSync(targetScanner);
	if (!present) {
		mkdirSync(dirname(targetScanner), { recursive: true });
		copyFileSync(baseScanner, targetScanner);
	}
	const includes = copyRelativeScannerIncludes(baseScanner, targetScanner);
	return present ? includes : [targetScanner, ...includes];
}

export function copyRelativeScannerIncludes(baseScanner: string, semmetreeScanner: string, copied: string[] = []): readonly string[] {
	for (const incPath of quotedIncludesOf(readFileSync(baseScanner, 'utf8'))) {
		if (!incPath.includes('/') || incPath.startsWith('tree_sitter/')) continue;
		const baseInc = resolve(dirname(baseScanner), incPath);
		if (!existsSync(baseInc)) continue;
		const semmetreeInc = resolve(dirname(semmetreeScanner), incPath);
		if (copied.includes(semmetreeInc)) continue;
		mkdirSync(dirname(semmetreeInc), { recursive: true });
		if (!existsSync(semmetreeInc)) copyFileSync(baseInc, semmetreeInc);
		copied.push(semmetreeInc);
		copyRelativeScannerIncludes(baseInc, semmetreeInc, copied);
	}
	return copied;
}
