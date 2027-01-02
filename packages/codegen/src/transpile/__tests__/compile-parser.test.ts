import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { dirname, join, posix, win32 } from 'node:path';
import { tmpdir } from 'node:os';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { buildParserWasm, buildUpstreamWasm, builtParserWasm, builtUpstreamWasm, copyRelativeScannerIncludes, ensureParserWasm, generatedFromCurrentGrammar, parserSourceKey, recordGeneratedParser, readUpstreamRecord, upstreamKeyOf, withUpstreamGrammar, writeUpstreamRecord } from '../compile-parser.ts';
import { runTreeSitterCli, treeSitterToolchain } from '../tree-sitter-cli.ts';
import { stubScannerSource, transpileOverrides } from '../transpile-overrides.ts';
import { grammarPackage, semmetreeDirOf } from '../../grammars.ts';
import { sha256 } from '../../util/content-hash.ts';
import { languageAt, treeParser } from '../../engine-loader.ts';

let changeDuringBuild: (() => void) | undefined;
vi.mock('../tree-sitter-cli.ts', async (original) => {
	const cli = await original<typeof import('../tree-sitter-cli.ts')>();
	return {
		...cli,
		runTreeSitterCli: (...args: Parameters<typeof cli.runTreeSitterCli>) => {
			cli.runTreeSitterCli(...args);
			if (args[0][0] === 'build') changeDuringBuild?.();
		}
	};
});

const realPythonDir = join(__dirname, '../../../../', 'python');
const realPythonSemmetree = join(realPythonDir, '.smtree');

let tmpRoot: string;
let pythonDir: string;

beforeAll(() => {
	tmpRoot = mkdtempSync(join(tmpdir(), 'semmetree-compile-parser-'));
	pythonDir = join(tmpRoot, 'python');
	cpSync(realPythonSemmetree, join(pythonDir, '.smtree'), { recursive: true });
	rmSync(join(pythonDir, '.smtree', 'parser.wasm'));
});

afterAll(() => {
	rmSync(tmpRoot, { recursive: true, force: true });
});

function copyOfPython(name: string): { readonly dir: string; readonly semmetree: string } {
	const dir = join(tmpRoot, name);
	cpSync(semmetreeDirOf({ dir: pythonDir }), semmetreeDirOf({ dir }), { recursive: true });
	return { dir, semmetree: semmetreeDirOf({ dir }) };
}

it('loads in Node with its types only stripped, as the built tools import it', () => {
	const load = `await import(${JSON.stringify(pathToFileURL(join(__dirname, '../compile-parser.ts')).href)})`;
	expect(() => execFileSync('node', ['--input-type=module', '-e', load], { stdio: 'pipe', env: { ...process.env, NODE_OPTIONS: '' } })).not.toThrow();
});

describe('generatedFromCurrentGrammar', () => {
	const probeOf = (folder: string) => {
		const pkg = grammarPackage('probe', join(tmpRoot, folder));
		const upstream = join(pkg.dir, 'node_modules', 'tree-sitter-probe');
		mkdirSync(join(upstream, 'src'), { recursive: true });
		writeFileSync(join(upstream, 'package.json'), '{"name":"tree-sitter-probe","version":"0.0.0"}');
		writeFileSync(join(upstream, 'tree-sitter.json'), '{"grammars":[{"name":"probe","file-types":["probe"]}]}');
		writeFileSync(join(upstream, 'src', 'scanner.c'), '// as built\n');
		const write = (layer: 'grammar.smtree.ts' | 'grammar.bindings.ts', field: string): void =>
			writeFileSync(join(pkg.dir, layer), `export default grammar({ name: 'probe', rules: { source: ($: any) => field('${field}', $.word), word: () => /[a-z]+/ } } as never);\n`);
		const build = (): void => {
			transpileOverrides({ package: pkg });
			runTreeSitterCli(['generate'], semmetreeDirOf(pkg), 'pipe');
			recordGeneratedParser(semmetreeDirOf(pkg));
		};
		write('grammar.smtree.ts', 'extern_modifier');
		return { pkg, upstream, write, build };
	};

	it('is so once the parser is generated, until the grammar names a field anew', () => {
		const { pkg, write, build } = probeOf('renamed-field');
		expect(generatedFromCurrentGrammar(pkg)).toBe(false);
		build();
		expect(generatedFromCurrentGrammar(pkg)).toBe(true);
		write('grammar.smtree.ts', 'extern');
		expect(generatedFromCurrentGrammar(pkg)).toBe(false);
		build();
		expect(generatedFromCurrentGrammar(pkg)).toBe(true);
	}, 60_000);

	it("is not so once the package gains its first bindings layer, which the committed entry doesn't name", () => {
		const { pkg, write, build } = probeOf('first-bindings');
		build();
		write('grammar.bindings.ts', 'extern');
		expect(generatedFromCurrentGrammar(pkg)).toBe(false);
		build();
		expect(generatedFromCurrentGrammar(pkg)).toBe(true);
	}, 60_000);

	it('is not so once the scanner the parser is built with changes, the grammar left as it is', () => {
		const { pkg, upstream, build } = probeOf('changed-scanner');
		build();
		writeFileSync(join(upstream, 'src', 'scanner.c'), '// changed\n');
		expect(generatedFromCurrentGrammar(pkg)).toBe(false);
	}, 60_000);
});

describe('buildParserWasm', () => {
	it("puts the header a transpiled scanner includes in place, in a new package whose upstream holds several grammars", () => {
		const pkg = grammarPackage('probe', join(tmpRoot, 'new-dialect', 'probe'));
		const upstream = join(pkg.dir, 'node_modules', 'tree-sitter-probe');
		const at = (path: string, text: string): void => {
			mkdirSync(dirname(join(upstream, path)), { recursive: true });
			writeFileSync(join(upstream, path), text);
		};
		at('package.json', '{"name":"tree-sitter-probe","version":"0.0.0"}');
		at('tree-sitter.json', '{"grammars":[{"name":"probe","file-types":["probe"]}]}');
		at('probe/src/scanner.c', `#include "../../common/scanner.h"\n${stubScannerSource('probe')}`);
		at('common/scanner.h', 'enum { PROBE };\n');
		writeFileSync(join(pkg.dir, 'grammar.smtree.ts'), `export default grammar({ name: 'probe', externals: ($: any) => [$.mark], rules: { source: ($: any) => $.word, word: () => /[a-z]+/ } } as never);\n`);
		transpileOverrides({ package: pkg });
		runTreeSitterCli(['generate'], semmetreeDirOf(pkg), 'pipe');
		recordGeneratedParser(semmetreeDirOf(pkg));
		expect(existsSync(buildParserWasm(pkg.dir))).toBe(true);
		expect(readFileSync(join(pkg.dir, 'common', 'scanner.h'), 'utf8')).toBe('enum { PROBE };\n');
		expect(() => transpileOverrides({ package: pkg })).not.toThrow();
		at('common/scanner.h', 'enum { CHANGED };\n');
		expect(() => transpileOverrides({ package: pkg })).toThrow(/names no version of tree-sitter-probe/);
	}, 120_000);
});

describe('a parser.c that was not generated from the grammar.json beside it', () => {
	const renamed = (semmetree: string): void => {
		const path = join(semmetree, 'src', 'grammar.json');
		writeFileSync(path, readFileSync(path, 'utf8').replace('"name": "return_type"', '"name": "returns"'));
	};

	it('is not compiled, and the record of the last build stays', () => {
		const { dir, semmetree } = copyOfPython('interrupted');
		const record = readFileSync(join(semmetree, 'parser.json'), 'utf8');
		renamed(semmetree);
		expect(() => buildParserWasm(dir)).toThrow(/stale-parser.*parser\.c was not generated from the grammar\.json beside it/);
		expect(readFileSync(join(semmetree, 'parser.json'), 'utf8')).toBe(record);
	});

	it('is not recorded as current when grammar.json changes while the wasm is built', () => {
		const { dir, semmetree } = copyOfPython('changed-meanwhile');
		changeDuringBuild = () => renamed(semmetree);
		try {
			buildParserWasm(dir);
		} finally {
			changeDuringBuild = undefined;
		}
		expect(builtParserWasm(dir)).toMatchObject({ fresh: false, reason: 'it was built from other sources than it reads now' });
	}, 120_000);

	it.each(['parser.json', 'upstream.json'])('stops no full generate when %s is no JSON, as after a merge conflict', (record) => {
		const { dir, semmetree } = copyOfPython(`conflicted-${record}`);
		writeFileSync(join(semmetree, 'parser.wasm'), '');
		writeFileSync(join(semmetree, record), '<<<<<<< HEAD\n{\n');
		expect(record === 'parser.json' ? builtParserWasm(dir) : builtUpstreamWasm(dir)).toMatchObject({ fresh: false, reason: `no ${record} records what it was built from` });
		if (record === 'parser.json') {
			expect(() => buildParserWasm(dir)).toThrow(/stale-parser/);
			recordGeneratedParser(semmetree);
			expect(JSON.parse(readFileSync(join(semmetree, record), 'utf8'))).toEqual({ generated: expect.any(String) });
		}
	});

	it('is not compiled where nothing records what it was generated from', () => {
		const { dir, semmetree } = copyOfPython('no-record');
		rmSync(join(semmetree, 'parser.json'));
		expect(() => buildParserWasm(dir)).toThrow(/stale-parser/);
	});

	it('is not left in place, though grammar.json is of the current grammar', () => {
		const pkg = grammarPackage('probe', join(tmpRoot, 'interrupted-probe'));
		const upstream = join(pkg.dir, 'node_modules', 'tree-sitter-probe');
		mkdirSync(join(upstream, 'src'), { recursive: true });
		writeFileSync(join(upstream, 'package.json'), '{"name":"tree-sitter-probe","version":"0.0.0"}');
		writeFileSync(join(upstream, 'tree-sitter.json'), '{"grammars":[{"name":"probe","file-types":["probe"]}]}');
		const write = (field: string): void =>
			writeFileSync(join(pkg.dir, 'grammar.smtree.ts'), `export default grammar({ name: 'probe', rules: { source: ($: any) => field('${field}', $.word), word: () => /[a-z]+/ } } as never);\n`);
		write('before');
		transpileOverrides({ package: pkg });
		runTreeSitterCli(['generate'], semmetreeDirOf(pkg), 'pipe');
		recordGeneratedParser(semmetreeDirOf(pkg));
		expect(generatedFromCurrentGrammar(pkg)).toBe(true);
		write('after');
		runTreeSitterCli(['generate', '--no-parser'], semmetreeDirOf(pkg), 'pipe');
		expect(generatedFromCurrentGrammar(pkg)).toBe(false);
	}, 60_000);
});

describe('ensureParserWasm', () => {
	it('builds parser.wasm from the generated sources when it is missing', () => {
		const { wasmPath, built } = ensureParserWasm(pythonDir);
		expect(built).toBe(true);
		expect(wasmPath).toBe(join(pythonDir, '.smtree', 'parser.wasm'));
		expect(statSync(wasmPath).size).toBeGreaterThan(100_000);
	}, 120_000);

	it('builds the upstream parser from the grammar the package exports, the same parser its published wasm is', async () => {
		const built = buildUpstreamWasm(realPythonDir, join(tmpRoot, 'upstream.wasm'));
		const published = createRequire(join(realPythonDir, 'package.json')).resolve('tree-sitter-python/tree-sitter-python.wasm');
		const treeOf = async (wasm: string, source: string): Promise<string> => {
			using parser = treeParser(await languageAt(wasm));
			using tree = parser.parse(source);
			return tree.root.toString();
		};
		for (const source of ['x = 1\n', 'def f(a, /, b, *, c=1, d):\n    return a\n', 'match p:\n    case [x, *_]: pass\n', 'f"{x!r:>{w}}"\n'])
			expect(await treeOf(built, source)).toBe(await treeOf(published, source));
	}, 300_000);

	it("keys the upstream judge on every scanner file it stages, a header the scanner includes among them", () => {
		withUpstreamGrammar(join(realPythonDir, '..', 'typescript'), (dir, scannerFiles) => {
			const header = scannerFiles.find((file) => file.endsWith(join('common', 'scanner.h')));
			expect(header).toBeDefined();
			const before = upstreamKeyOf(dir, scannerFiles);
			appendFileSync(header!, '\n// changed\n');
			expect(upstreamKeyOf(dir, scannerFiles)).not.toBe(before);
		});
	}, 300_000);

	it('does not write an included header over the one already on its path', () => {
		const root = mkdtempSync(join(tmpdir(), 'semmetree-include-'));
		const at = (path: string, content: string): string => {
			const file = join(root, path);
			mkdirSync(join(file, '..'), { recursive: true });
			writeFileSync(file, content);
			return file;
		};
		try {
			const base = at('upstream/typescript/src/scanner.c', '#include "../../common/scanner.h"\n');
			at('upstream/common/scanner.h', 'int upstream;\n');
			const semmetreeScanner = at('package/.smtree/src/scanner.c', '#include "../../common/scanner.h"\n');
			const tracked = at('package/common/scanner.h', 'int tracked;\n');
			copyRelativeScannerIncludes(base, semmetreeScanner);
			expect(readFileSync(tracked, 'utf8')).toBe('int tracked;\n');
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it('keys the upstream judge on the version of each wasm toolchain that builds it', () => {
		const cache = mkdtempSync(join(tmpdir(), 'semmetree-toolchain-'));
		const version = (name: string, value: string): void => {
			mkdirSync(join(cache, 'tree-sitter', name), { recursive: true });
			writeFileSync(join(cache, 'tree-sitter', name, '.version'), value);
		};
		vi.stubEnv('XDG_CACHE_HOME', cache);
		vi.stubEnv('TREE_SITTER_WASI_SDK_PATH', undefined);
		vi.stubEnv('TREE_SITTER_BINARYEN_PATH', undefined);
		try {
			version('wasi-sdk', '34.0');
			version('binaryen', '132');
			withUpstreamGrammar(realPythonDir, (dir, scannerFiles) => {
				const before = upstreamKeyOf(dir, scannerFiles);
				version('binaryen', '133');
				expect(upstreamKeyOf(dir, scannerFiles)).not.toBe(before);
			});
		} finally {
			vi.unstubAllEnvs();
			rmSync(cache, { recursive: true, force: true });
		}
	}, 300_000);

	it('hashes the toolchain list its record names into the key', () => {
		withUpstreamGrammar(realPythonDir, (dir, scannerFiles) => {
			const toolchain = treeSitterToolchain();
			expect(upstreamKeyOf(dir, scannerFiles, toolchain)).toBe(upstreamKeyOf(dir, scannerFiles));
			expect(upstreamKeyOf(dir, scannerFiles, [...toolchain.slice(0, -1), 'binaryen 999'])).not.toBe(upstreamKeyOf(dir, scannerFiles, toolchain));
		});
	}, 300_000);

	it('reads back the upstream record it writes, and nothing where none is', () => {
		const dir = mkdtempSync(join(tmpdir(), 'semmetree-upstream-record-'));
		try {
			expect(readUpstreamRecord(dir)).toBeUndefined();
			writeUpstreamRecord(dir, { key: 'k', toolchain: ['tree-sitter-cli 1', 'wasi-sdk 2', 'binaryen 3'], wasm: 'w' });
			expect(readUpstreamRecord(dir)).toEqual({ key: 'k', toolchain: ['tree-sitter-cli 1', 'wasi-sdk 2', 'binaryen 3'], wasm: 'w' });
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('leaves a fresh parser.wasm untouched', () => {
		const wasmPath = join(pythonDir, '.smtree', 'parser.wasm');
		expect(existsSync(wasmPath)).toBe(true);
		const before = statSync(wasmPath).mtimeMs;
		expect(ensureParserWasm(pythonDir)).toEqual({ wasmPath, built: false });
		expect(statSync(wasmPath).mtimeMs).toBe(before);
	});

	it('rebuilds a parser.wasm built from other sources than it reads now', () => {
		const { dir, semmetree } = copyOfPython('rebuilt');
		appendFileSync(join(semmetree, 'src', 'scanner.c'), '\n');
		expect(builtParserWasm(dir)).toMatchObject({ fresh: false });
		expect(ensureParserWasm(dir)).toEqual({ wasmPath: join(semmetree, 'parser.wasm'), built: true });
		expect(builtParserWasm(dir)).toMatchObject({ fresh: true });
	}, 120_000);
});

describe('parserSourceKey', () => {
	it('keys the sources by the same names whatever separator the OS writes', () => {
		const { dir, semmetree } = copyOfPython('separators');
		mkdirSync(join(dir, 'common'));
		writeFileSync(join(dir, 'common', 'shared.h'), '#define SHARED 1\n');
		appendFileSync(join(semmetree, 'src', 'scanner.c'), '\n#include "../../common/shared.h"\n');
		expect(parserSourceKey(semmetree, win32)).toBe(parserSourceKey(semmetree, posix));
	});
});

describe('builtParserWasm', () => {
	it('reads the parser a build wrote from the sources .smtree/src holds as fresh, and stale once a source changes', () => {
		const { dir, semmetree } = copyOfPython('fresh');
		const wasmPath = join(semmetree, 'parser.wasm');
		const parser = builtParserWasm(dir);
		expect(parser).toMatchObject({ wasmPath, fresh: true, record: { source: parserSourceKey(semmetree), wasm: sha256(readFileSync(wasmPath)) } });
		expect(parser.fresh && Buffer.from(parser.bytes).equals(readFileSync(wasmPath))).toBe(true);
		appendFileSync(join(semmetree, 'src', 'parser.c'), '\n');
		expect(builtParserWasm(dir)).toEqual({ wasmPath, fresh: false, reason: 'it was built from other sources than it reads now' });
	});

	it('reads a parser as stale once a header its scanner includes from outside .smtree/src changes', () => {
		const { dir, semmetree } = copyOfPython('included');
		mkdirSync(join(dir, 'common'));
		writeFileSync(join(dir, 'common', 'shared.h'), '#define SHARED 1\n');
		appendFileSync(join(semmetree, 'src', 'scanner.c'), '\n#include "../../common/shared.h"\n');
		buildParserWasm(dir);
		expect(builtParserWasm(dir)).toMatchObject({ fresh: true });
		appendFileSync(join(dir, 'common', 'shared.h'), '#define MORE 2\n');
		expect(builtParserWasm(dir)).toMatchObject({ fresh: false, reason: 'it was built from other sources than it reads now' });
	}, 120_000);

	it('reads a parser whose bytes are not the ones its build recorded as stale', () => {
		const { dir, semmetree } = copyOfPython('swapped');
		appendFileSync(join(semmetree, 'parser.wasm'), '\0');
		expect(builtParserWasm(dir)).toMatchObject({ fresh: false, reason: 'its bytes are not the ones parser.json records' });
	});

	it('reads a missing parser, and one no record names the sources of, as stale', () => {
		const { dir, semmetree } = copyOfPython('unrecorded');
		rmSync(join(semmetree, 'parser.json'));
		expect(builtParserWasm(dir)).toMatchObject({ fresh: false, reason: 'no parser.json records what it was built from' });
		rmSync(join(semmetree, 'parser.wasm'));
		expect(builtParserWasm(dir)).toMatchObject({ fresh: false, reason: 'it does not exist' });
	});
});
