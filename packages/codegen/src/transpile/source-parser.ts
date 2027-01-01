import { cpSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { type GrammarPackage, semmetreeDirOf } from '../grammars.ts';
import { buildParserWasm, copyRelativeScannerIncludes, recordGeneratedParser } from './compile-parser.ts';
import { withScratchEntry } from './scratch-entry.ts';
import { runTreeSitterCliCapturing } from './tree-sitter-cli.ts';

export function buildSourceParser(pkg: GrammarPackage): Uint8Array {
	return withScratchEntry(pkg, 'semmetree', (parserDir) => {
		cpSync(join(semmetreeDirOf(pkg), 'src'), join(parserDir, 'src'), { recursive: true });
		const scanner = join(semmetreeDirOf(pkg), 'src/scanner.c');
		if (existsSync(scanner)) copyRelativeScannerIncludes(scanner, join(parserDir, 'src/scanner.c'));
		const generated = runTreeSitterCliCapturing(['generate'], parserDir);
		if (generated.status !== 0) throw new Error(`source parser generation failed for ${pkg.name}: ${generated.stderr}`);
		recordGeneratedParser(parserDir);
		return readFileSync(buildParserWasm(dirname(parserDir)));
	});
}
