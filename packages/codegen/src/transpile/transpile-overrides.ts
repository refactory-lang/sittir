import { mkdirSync, existsSync, writeFileSync, renameSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, posix } from 'node:path';
import { layerPath, packageRequire, parserNameOf, SCANNER_SOURCES, semmetreeDirOf, topLayerPath, TRACKED_SCANNER_COPIES, upstreamScannerDirOf, type GrammarPackage } from '../grammars.ts';
import { GRAMMAR_ENTRY, grammarTypePrefix, upstreamPackage } from '@semmetree/model/grammars';
import { upstreamFileTypes } from '../compiler/upstream-file-types.ts';
import { ensureConflictResolutions } from './conflict-resolutions-file.ts';

function writeFileIfChanged(path: string, content: string | Uint8Array): void {
	if (existsSync(path)) {
		try {
			const existing = readFileSync(path);
			const next = typeof content === 'string' ? Buffer.from(content) : Buffer.from(content);
			if (existing.equals(next)) return;
		} catch {}
	}
	const staged = `${path}.${process.pid}.tmp`;
	writeFileSync(staged, content);
	renameSync(staged, path);
}

export interface TranspileOptions {
	package: GrammarPackage;
	outputDir?: string;
}

export interface TranspileResult {
	outputPath: string;
}

export function transpileOverrides(opts: TranspileOptions): TranspileResult {
	const grammar = parserNameOf(opts.package);
	const inputPath = layerPath(opts.package, 'semmetree');
	const outputDir = opts.outputDir ?? semmetreeDirOf(opts.package);
	const outputPath = join(outputDir, 'grammar.js');

	if (!existsSync(inputPath)) {
		throw new Error(`transpileOverrides: no ${GRAMMAR_ENTRY} at ${inputPath}`);
	}

	const fileTypes = upstreamFileTypes(opts.package);
	mkdirSync(outputDir, { recursive: true });
	ensureConflictResolutions(opts.package);

	copyExternalScannerSources(opts.package, grammar, outputDir);

	writeFileIfChanged(
		join(outputDir, 'package.json'),
		JSON.stringify(
			{
				name: `tree-sitter-${grammar}`,
				type: 'module',
				'tree-sitter': [
					{
						scope: `source.${grammar}`,
						'file-types': fileTypes
					}
				]
			},
			null,
			2
		) + '\n'
	);

	writeFileIfChanged(
		join(outputDir, 'tree-sitter.json'),
		JSON.stringify(
			{
				$schema: 'https://tree-sitter.github.io/tree-sitter/assets/schemas/config.schema.json',
				grammars: [
					{
						name: grammar,
						camelcase: grammarTypePrefix(grammar),
						scope: `source.${grammar}`,
						path: '.',
						'file-types': fileTypes
					}
				],
				metadata: {
					version: '0.0.1',
					license: 'MIT',
					description: `Semmetree-bundled ${grammar} grammar`,
					authors: [{ name: 'semmetree', email: 'noreply@example.com' }]
				}
			},
			null,
			4
		) + '\n'
	);

	writeFileIfChanged(outputPath, `export { default } from '${posix.join('..', basename(topLayerPath(opts.package)))}';\n`);

	return { outputPath };
}

export function stubScannerSource(grammar: string): string {
	const fn = `tree_sitter_${grammar}_external_scanner`;
	return [
		'#include "tree_sitter/parser.h"',
		'',
		`void *${fn}_create(void) { return NULL; }`,
		`void ${fn}_destroy(void *payload) { (void)payload; }`,
		`unsigned ${fn}_serialize(void *payload, char *buffer) { (void)payload; (void)buffer; return 0; }`,
		`void ${fn}_deserialize(void *payload, const char *buffer, unsigned length) { (void)payload; (void)buffer; (void)length; }`,
		`bool ${fn}_scan(void *payload, TSLexer *lexer, const bool *valid_symbols) { (void)payload; (void)lexer; (void)valid_symbols; return false; }`,
		''
	].join('\n');
}

function checkTrackedScannerCopies(pkg: GrammarPackage, upstreamDir: string): void {
	if (upstreamScannerDirOf(upstreamDir, pkg.name) === undefined) return;
	const upstream = upstreamPackage(pkg.name);
	for (const file of TRACKED_SCANNER_COPIES) {
		const copy = join(pkg.dir, file);
		const original = join(upstreamDir, file);
		if (!existsSync(copy) || (existsSync(original) && readFileSync(copy).equals(readFileSync(original)))) continue;
		const { version } = JSON.parse(readFileSync(join(upstreamDir, 'package.json'), 'utf8')) as { version: string };
		const named = new RegExp(`${upstream} (\\d+\\.\\d+\\.\\d+)`).exec(readFileSync(copy, 'utf8'))?.[1];
		if (named === undefined) throw new Error(`transpileOverrides: ${copy} names no version of ${upstream}; its header must name the version it was copied from`);
		if (named !== version) throw new Error(`transpileOverrides: ${copy} was copied from ${upstream} ${named}, but ${version} is installed; copy the installed scanner and apply its changes again`);
	}
}

function copyExternalScannerSources(pkg: GrammarPackage, parserName: string, outputDir: string): void {
	const grammar = pkg.name;
	let basePkgPath: string;
	try {
		basePkgPath = dirname(packageRequire(pkg).resolve(`${upstreamPackage(grammar)}/package.json`));
	} catch (e) {
		if ((e as NodeJS.ErrnoException).code === 'MODULE_NOT_FOUND') return;
		throw e;
	}
	checkTrackedScannerCopies(pkg, basePkgPath);
	const targetSrc = join(outputDir, 'src');
	const baseSrc = upstreamScannerDirOf(basePkgPath, grammar);
	mkdirSync(targetSrc, { recursive: true });
	if (baseSrc === undefined) {
		const ownScanner = join(pkg.dir, 'scanner.c');
		writeFileIfChanged(join(targetSrc, 'scanner.c'), existsSync(ownScanner) ? readFileSync(ownScanner) : stubScannerSource(parserName));
		return;
	}
	for (const file of readdirSync(baseSrc)) {
		if (SCANNER_SOURCES.includes(file)) {
			const trackedCopy = join(pkg.dir, file);
			const srcFile = existsSync(trackedCopy) ? trackedCopy : join(baseSrc, file);
			const dstFile = join(targetSrc, file);
			if (statSync(srcFile).isFile()) {
				writeFileIfChanged(dstFile, readFileSync(srcFile));
			}
		}
	}
}
