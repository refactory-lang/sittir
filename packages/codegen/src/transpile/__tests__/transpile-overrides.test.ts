import { afterAll, beforeAll, describe, it, expect } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { transpileOverrides } from '../transpile-overrides.ts';
import { runTreeSitterCliCapturing } from '../tree-sitter-cli.ts';
import { type GrammarPackage, grammarPackage, layerPath, packageRequire, semmetreeDirOf } from '../../grammars.ts';
import { type GrammarName, upstreamPackage } from '@semmetree/model/grammars';
import { evaluateDsl } from '../../dsl/evaluate.ts';

const copies: string[] = [];

afterAll(() => {
	for (const dir of copies) rmSync(dir, { recursive: true, force: true });
});

function packageCopy(name: GrammarName, generatedLayer: boolean): GrammarPackage {
	const dir = mkdtempSync(join(tmpdir(), `semmetree-${name}-`));
	copies.push(dir);
	writeFileSync(join(dir, 'grammar.smtree.ts'), '');
	if (generatedLayer) writeFileSync(join(dir, 'grammar.bindings.ts'), '');
	const upstream = dirname(packageRequire(grammarPackage(name)).resolve(`${upstreamPackage(name)}/package.json`));
	mkdirSync(join(dir, 'node_modules'), { recursive: true });
	symlinkSync(upstream, join(dir, 'node_modules', upstreamPackage(name)));
	return grammarPackage(name, dir);
}

describe('transpileOverrides', () => {
	const GRAMMAR = 'python';
	let pkg: GrammarPackage;
	let outputDir: string;

	beforeAll(() => {
		pkg = packageCopy(GRAMMAR, true);
		outputDir = semmetreeDirOf(pkg);
	});

	it('writes grammar.js as a re-export of the top layer: the generated layer where the package has one', () => {
		const result = transpileOverrides({ package: pkg });
		expect(result.outputPath).toBe(join(outputDir, 'grammar.js'));
		expect(readFileSync(result.outputPath, 'utf8')).toBe("export { default } from '../grammar.bindings.ts';\n");
	});

	it('writes grammar.js as a re-export of grammar.smtree.ts where the package has no generated layer', () => {
		const scm = packageCopy('scm', false);
		expect(readFileSync(transpileOverrides({ package: scm }).outputPath, 'utf8')).toBe("export { default } from '../grammar.smtree.ts';\n");
	});

	it('writes package.json as an ES module with tree-sitter metadata', () => {
		transpileOverrides({ package: pkg });
		const manifest = JSON.parse(readFileSync(join(outputDir, 'package.json'), 'utf8'));
		expect(manifest.name).toBe(`tree-sitter-${GRAMMAR}`);
		expect(manifest.type).toBe('module');
		expect(manifest['tree-sitter'][0]).toMatchObject({ scope: `source.${GRAMMAR}` });
	});

	it('writes tree-sitter.json with ABI-15 schema', () => {
		transpileOverrides({ package: pkg });
		const cfg = JSON.parse(readFileSync(join(outputDir, 'tree-sitter.json'), 'utf8'));
		expect(cfg.$schema).toMatch(/tree-sitter\.github\.io.*config\.schema\.json/);
		expect(cfg.grammars[0].name).toBe(GRAMMAR);
		expect(cfg.grammars[0].scope).toBe(`source.${GRAMMAR}`);
		expect(cfg.metadata).toBeDefined();
	});

	it('copies the base scanner.c for grammars with external scanners', () => {
		transpileOverrides({ package: pkg });
		expect(existsSync(join(outputDir, 'src', 'scanner.c'))).toBe(true);
	});

	it("brings a scanner.c that is there up to upstream's, in a package of several grammars too", () => {
		const typescript = packageCopy('typescript', false);
		const upstream = dirname(packageRequire(grammarPackage('typescript')).resolve(`${upstreamPackage('typescript')}/package.json`));
		const scanner = join(semmetreeDirOf(typescript), 'src', 'scanner.c');
		mkdirSync(dirname(scanner), { recursive: true });
		writeFileSync(scanner, '// an older wrapper\n');
		transpileOverrides({ package: typescript });
		expect(readFileSync(scanner, 'utf8')).toBe(readFileSync(join(upstream, 'typescript', 'src', 'scanner.c'), 'utf8'));
	});

	it('throws when grammar.smtree.ts does not exist', () => {
		expect(() => transpileOverrides({ package: grammarPackage('nonexistent-grammar-xyz') })).toThrow(
			/no grammar\.smtree\.ts/
		);
	});
});

describe("a package's tracked copy of an upstream scanner", () => {
	const installed = (name: GrammarName): string =>
		(JSON.parse(readFileSync(packageRequire(grammarPackage(name)).resolve(`${upstreamPackage(name)}/package.json`), 'utf8')) as { version: string }).version;

	const withCopy = (name: GrammarName, file: string, named: string): { pkg: GrammarPackage; copy: string } => {
		const pkg = packageCopy(name, false);
		const copy = `/*\n * ${named}\n */\nint tracked;\n`;
		mkdirSync(dirname(join(pkg.dir, file)), { recursive: true });
		writeFileSync(join(pkg.dir, file), copy);
		return { pkg, copy };
	};

	it("is taken in place of upstream's scanner", () => {
		const { pkg, copy } = withCopy('python', 'scanner.c', `${upstreamPackage('python')} ${installed('python')} src/scanner.c`);
		transpileOverrides({ package: pkg });
		expect(readFileSync(join(semmetreeDirOf(pkg), 'src', 'scanner.c'), 'utf8')).toBe(copy);
	});

	it.each([
		['python', 'scanner.c'],
		['typescript', 'common/scanner.h']
	] as const)("is refused for %s when %s names another version than upstream's", (name, file) => {
		const { pkg } = withCopy(name, file, `${upstreamPackage(name)} 0.0.1 ${file}`);
		expect(() => transpileOverrides({ package: pkg })).toThrow(new RegExp(`0\\.0\\.1.*${installed(name).replaceAll('.', '\\.')}`));
	});

	it('is refused when it names no upstream version', () => {
		const { pkg } = withCopy('python', 'scanner.c', 'a scanner');
		expect(() => transpileOverrides({ package: pkg })).toThrow(/names no version of tree-sitter-python/);
	});
});

describe('a package whose upstream has no scanner', () => {
	it('takes its own scanner, which names no upstream version, and the stub where it has none', () => {
		const pkg = packageCopy('go', false);
		const written = join(semmetreeDirOf(pkg), 'src', 'scanner.c');
		transpileOverrides({ package: pkg });
		expect(readFileSync(written, 'utf8')).toContain('tree_sitter_go_external_scanner_scan');
		writeFileSync(join(pkg.dir, 'scanner.c'), '/* the package\'s own */\n');
		transpileOverrides({ package: pkg });
		expect(readFileSync(written, 'utf8')).toBe("/* the package's own */\n");
	});
});

describe('tree-sitter generate runs the grammar entry itself', () => {
	const entryOf = (literal: string): string =>
		`const source = (_$: unknown): string => '${literal}';\nexport default grammar({ name: 'probe', rules: { source_file: source } });\n`;

	it('reflects an edit to the entry with no step between the edit and generate', () => {
		const dir = mkdtempSync(join(tmpdir(), 'semmetree-native-esm-'));
		try {
			const upstream = join(dir, 'node_modules', 'tree-sitter-probe');
			mkdirSync(upstream, { recursive: true });
			writeFileSync(join(upstream, 'package.json'), '{"name":"tree-sitter-probe","version":"0.0.0"}');
			writeFileSync(join(upstream, 'tree-sitter.json'), '{"grammars":[{"name":"probe","file-types":["probe"]}]}');
			const pkg = grammarPackage('probe', dir);
			writeFileSync(layerPath(pkg, 'semmetree'), entryOf('first'));
			transpileOverrides({ package: pkg });
			expect(JSON.parse(readFileSync(join(semmetreeDirOf(pkg), 'tree-sitter.json'), 'utf8')).grammars[0]['file-types']).toEqual(['probe']);
			const generatedRule = (): unknown => {
				const run = runTreeSitterCliCapturing(['generate', '--no-parser'], semmetreeDirOf(pkg));
				expect(run.status, run.stderr).toBe(0);
				return JSON.parse(readFileSync(join(semmetreeDirOf(pkg), 'src', 'grammar.json'), 'utf8')).rules.source_file;
			};
			expect(generatedRule()).toEqual({ type: 'STRING', value: 'first' });
			writeFileSync(layerPath(pkg, 'semmetree'), entryOf('second'));
			expect(generatedRule()).toEqual({ type: 'STRING', value: 'second' });
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	}, 60_000);
});

describe('both grammar runtimes evaluate externals before the rules, and the other name lists and word after them', () => {
	const entry = `let ran = false;
const pick = (after: unknown, before: unknown): unknown => (ran ? after : before);
export default grammar({
	name: 'probe',
	externals: ($: any) => [pick($.ext_after, $.ext_before)],
	extras: ($: any) => [pick($.extra_after, $.extra_before)],
	word: ($: any) => pick($.word_after, $.word_before),
	inline: ($: any) => [pick($._inline_after, $._inline_before)],
	supertypes: ($: any) => [pick($._super_after, $._super_before)],
	conflicts: ($: any) => [[pick($.word_after, $.word_before), $.source_file]],
	precedences: () => [[pick('after', 'before'), 'other']],
	reserved: { global: ($: any) => [pick($.extra_after, $.extra_before)] },
	rules: {
		source_file: ($: any) => {
			ran = true;
			return seq($.word_after, $.word_before, $._inline_after, $._inline_before, $._super_after, $._super_before);
		},
		word_after: () => /[a-z]+/,
		word_before: () => /[A-Z]+/,
		extra_after: () => '#',
		extra_before: () => '%',
		_inline_after: ($: any) => seq('a', $.word_after),
		_inline_before: ($: any) => seq('b', $.word_after),
		_super_after: ($: any) => choice($.word_after, $.word_before),
		_super_before: ($: any) => choice($.word_before, $.word_after)
	}
} as never);
`;
	const names = (list: unknown): string => JSON.stringify(list);

	function expectOrder(g: Record<string, unknown>): void {
		expect(names(g.extras)).toContain('extra_after');
		expect(names(g.word)).toContain('word_after');
		expect(names(g.inline)).toContain('_inline_after');
		expect(names(g.supertypes)).toContain('_super_after');
		expect(names(g.conflicts)).toContain('word_after');
		expect(names(g.precedences)).toContain('after');
		expect(names(g.reserved)).toContain('extra_after');
	}

	it('holds for tree-sitter and for semmetree', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'semmetree-list-order-'));
		try {
			const upstream = join(dir, 'node_modules', 'tree-sitter-probe');
			mkdirSync(upstream, { recursive: true });
			writeFileSync(join(upstream, 'package.json'), '{"name":"tree-sitter-probe","version":"0.0.0"}');
			writeFileSync(join(upstream, 'tree-sitter.json'), '{"grammars":[{"name":"probe","file-types":["probe"]}]}');
			const pkg = grammarPackage('probe', dir);
			writeFileSync(layerPath(pkg, 'semmetree'), entry);
			transpileOverrides({ package: pkg });
			const run = runTreeSitterCliCapturing(['generate', '--no-parser'], semmetreeDirOf(pkg));
			expect(run.status, run.stderr).toBe(0);
			const ts: Record<string, unknown> = JSON.parse(readFileSync(join(semmetreeDirOf(pkg), 'src', 'grammar.json'), 'utf8'));
			const st = (await evaluateDsl(layerPath(pkg, 'semmetree'))) as unknown as Record<string, unknown>;
			expectOrder(ts);
			expectOrder(st);
			expect(names(ts.externals)).toContain('ext_before');
			expect(names(st.externals)).toContain('ext_before');
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	}, 60_000);
});

describe('a grammar whose upstream tree-sitter name differs from its package name', () => {
	it('names the grammar upstream’s in tree-sitter.json, package.json, the stub scanner and parser.c, and the package stays its own', () => {
		const dir = mkdtempSync(join(tmpdir(), 'semmetree-parser-name-'));
		try {
			const upstream = join(dir, 'node_modules', 'tree-sitter-csharp');
			mkdirSync(upstream, { recursive: true });
			writeFileSync(join(upstream, 'package.json'), '{"name":"tree-sitter-c-sharp","version":"0.0.0"}');
			writeFileSync(join(upstream, 'tree-sitter.json'), '{"grammars":[{"name":"c_sharp","file-types":["cs"]}]}');
			const pkg = grammarPackage('csharp', dir);
			writeFileSync(layerPath(pkg, 'semmetree'), "const source = (_$: unknown): string => 'x';\nexport default grammar({ name: 'c_sharp', rules: { source_file: source } });\n");
			transpileOverrides({ package: pkg });
			const out = semmetreeDirOf(pkg);
			expect(pkg.name).toBe('csharp');
			expect(JSON.parse(readFileSync(join(out, 'tree-sitter.json'), 'utf8')).grammars[0]).toMatchObject({ name: 'c_sharp', scope: 'source.c_sharp' });
			expect(JSON.parse(readFileSync(join(out, 'package.json'), 'utf8'))).toMatchObject({ name: 'tree-sitter-c_sharp', 'tree-sitter': [{ scope: 'source.c_sharp' }] });
			const scanner = readFileSync(join(out, 'src', 'scanner.c'), 'utf8');
			expect(scanner).toContain('tree_sitter_c_sharp_external_scanner_create');
			expect(scanner).not.toContain('tree_sitter_csharp');
			const run = runTreeSitterCliCapturing(['generate'], out);
			expect(run.status, run.stderr).toBe(0);
			const parser = readFileSync(join(out, 'src', 'parser.c'), 'utf8');
			expect(parser).toContain('tree_sitter_c_sharp');
			expect(parser).not.toContain('tree_sitter_csharp');
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	}, 120_000);
});
