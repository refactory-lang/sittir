import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, copyFileSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ensureWasmToolchain, runTreeSitterCli, treeSitterToolchain } from './tree-sitter-cli.ts';
import { UPSTREAM_GENERATION_CONFLICTS, sittirDirOf, upstreamWasmOf } from '../grammars.ts';
import { BASE_ENTRY, upstreamPackage, type GrammarName } from '@sittir/model/grammars';
import { sha256 } from '../util/content-hash.ts';
import { namedFrom, type PathFlavor } from '../util/files.ts';
import { parserSourceFiles, quotedIncludesOf } from './parser-sources.ts';

const UPSTREAM_RECORD = 'upstream.json';
const PARSER_RECORD = 'parser.json';
const PARSER_WASM = 'parser.wasm';

export interface UpstreamRecord {
	readonly key: string;
	readonly toolchain: readonly string[];
}

export function readUpstreamRecord(sittirDir: string): Partial<UpstreamRecord> | undefined {
	const path = join(sittirDir, UPSTREAM_RECORD);
	return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as Partial<UpstreamRecord>) : undefined;
}

export function writeUpstreamRecord(sittirDir: string, record: UpstreamRecord): void {
	writeFileSync(join(sittirDir, UPSTREAM_RECORD), `${JSON.stringify(record, null, '\t')}\n`);
}

export function buildParserWasm(grammarDir: string): string {
	const sittirDir = sittirDirOf({ dir: grammarDir });
	syncExternalScanner(grammarDir, sittirDir);
	runTreeSitterCli(['build', '--wasm', '-o', PARSER_WASM], sittirDir, 'pipe');
	const wasmPath = join(sittirDir, PARSER_WASM);
	const record: ParserRecord = { source: parserSourceKey(sittirDir), wasm: sha256(readFileSync(wasmPath)) };
	writeFileSync(join(sittirDir, PARSER_RECORD), `${JSON.stringify(record, null, '\t')}\n`);
	return wasmPath;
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

export type ParserWasm = { readonly wasmPath: string } & (
	| { readonly fresh: true; readonly bytes: Uint8Array; readonly record: ParserRecord }
	| { readonly fresh: false; readonly reason: string }
);

export function builtParserWasm(grammarDir: string): ParserWasm {
	const sittirDir = sittirDirOf({ dir: grammarDir });
	const wasmPath = join(sittirDir, PARSER_WASM);
	const recordPath = join(sittirDir, PARSER_RECORD);
	if (!existsSync(wasmPath)) return { wasmPath, fresh: false, reason: 'it does not exist' };
	if (!existsSync(recordPath)) return { wasmPath, fresh: false, reason: `no ${PARSER_RECORD} records what it was built from` };
	const recorded = JSON.parse(readFileSync(recordPath, 'utf8')) as Partial<ParserRecord>;
	const source = parserSourceKey(sittirDir);
	if (recorded.source !== source) return { wasmPath, fresh: false, reason: 'it was built from other sources than it reads now' };
	const bytes = new Uint8Array(readFileSync(wasmPath));
	const wasm = sha256(bytes);
	if (recorded.wasm !== wasm) return { wasmPath, fresh: false, reason: `its bytes are not the ones ${PARSER_RECORD} records` };
	return { wasmPath, fresh: true, bytes, record: { source, wasm } };
}

export function parserSourceKey(sittirDir: string, flavor?: PathFlavor): string {
	const hash = createHash('sha256');
	for (const { name, file } of namedFrom(sittirDir, parserSourceFiles(join(sittirDir, 'src')), flavor)) hash.update(name).update('\0').update(readFileSync(file));
	return hash.digest('hex');
}

export function withUpstreamGrammar<T>(grammarDir: string, use: (dir: string, scannerFiles: readonly string[]) => T): T {
	const work = mkdtempSync(join(tmpdir(), 'sittir-upstream-'));
	try {
		const dir = join(work, 'upstream', 'grammar');
		mkdirSync(dir, { recursive: true });
		writeFileSync(join(dir, 'grammar.js'), upstreamEntryOf(grammarDir));
		for (const file of ['package.json', 'tree-sitter.json']) copyFileSync(join(sittirDirOf({ dir: grammarDir }), file), join(dir, file));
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
	const sittirDir = sittirDirOf({ dir: grammarDir });
	const wasmPath = upstreamWasmOf({ dir: grammarDir });
	const recorded = readUpstreamRecord(sittirDir)?.key;
	ensureWasmToolchain();
	const toolchain = treeSitterToolchain();
	return withUpstreamGrammar(grammarDir, (dir, scannerFiles) => {
		const key = upstreamKeyOf(dir, scannerFiles, toolchain);
		const built = key !== recorded || !existsSync(wasmPath);
		if (built) {
			runTreeSitterCli(['generate'], dir, 'pipe');
			runTreeSitterCli(['build', '--wasm', '-o', wasmPath], dir, 'pipe');
		}
		writeUpstreamRecord(sittirDir, { key, toolchain });
		return { wasmPath, built };
	});
}

function syncExternalScanner(grammarDir: string, targetDir: string): readonly string[] {
	const targetScanner = join(targetDir, 'src', 'scanner.c');
	if (existsSync(targetScanner)) return [];

	const grammarName = grammarDir.split('/').pop() ?? '';
	const candidates = [
		join(grammarDir, 'node_modules', upstreamPackage(grammarName), 'src', 'scanner.c'),
		join(grammarDir, 'node_modules', upstreamPackage(grammarName), grammarName, 'src', 'scanner.c')
	];
	const baseScanner = candidates.find((p) => existsSync(p));
	if (!baseScanner) return [];

	mkdirSync(dirname(targetScanner), { recursive: true });
	copyFileSync(baseScanner, targetScanner);
	return [targetScanner, ...copyRelativeScannerIncludes(baseScanner, targetScanner)];
}

export function copyRelativeScannerIncludes(baseScanner: string, sittirScanner: string, copied: string[] = []): readonly string[] {
	for (const incPath of quotedIncludesOf(readFileSync(baseScanner, 'utf8'))) {
		if (!incPath.includes('/') || incPath.startsWith('tree_sitter/')) continue;
		const baseInc = resolve(dirname(baseScanner), incPath);
		if (!existsSync(baseInc)) continue;
		const sittirInc = resolve(dirname(sittirScanner), incPath);
		if (copied.includes(sittirInc)) continue;
		mkdirSync(dirname(sittirInc), { recursive: true });
		if (!existsSync(sittirInc)) copyFileSync(baseInc, sittirInc);
		copied.push(sittirInc);
		copyRelativeScannerIncludes(baseInc, sittirInc, copied);
	}
	return copied;
}
