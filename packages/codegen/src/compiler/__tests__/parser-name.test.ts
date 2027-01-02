import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { grammarPackage, nativeCrateDir, parserNameOf } from '../../grammars.ts';
import { nativeCrateInput } from '../../emitters/native-crate.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';

describe('the tree-sitter grammar name is upstream’s, and the package name is a separate fact', () => {
	it('is the name the upstream grammar declares when the wire layer does not pin one', async () => {
		const raw = await evaluateTempGrammar({ name: 'two_words', extras: '/\\s/', rules: '' }, '');
		expect(raw.name).toBe('two_words');
	}, 60_000);

	it('is read from the generated grammar.json, falling back to the package name before one exists', () => {
		const dir = mkdtempSync(join(tmpdir(), 'semmetree-parser-name-'));
		try {
			expect(parserNameOf({ dir, name: 'csharp' })).toBe('csharp');
			mkdirSync(join(dir, '.smtree', 'src'), { recursive: true });
			writeFileSync(join(dir, '.smtree', 'src', 'grammar.json'), JSON.stringify({ name: 'c_sharp' }));
			expect(parserNameOf({ dir, name: 'csharp' })).toBe('c_sharp');
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	describe('from the upstream package’s tree-sitter.json', () => {
		const root = mkdtempSync(join(tmpdir(), 'semmetree-parser-name-upstream-'));
		afterAll(() => rmSync(root, { recursive: true, force: true }));
		const pkgWith = (name: string, config: string | undefined) => {
			const dir = join(root, name);
			const upstream = join(dir, 'node_modules', `tree-sitter-${name}`);
			mkdirSync(upstream, { recursive: true });
			writeFileSync(join(upstream, 'package.json'), '{"name":"x","version":"0.0.0"}');
			if (config !== undefined) writeFileSync(join(upstream, 'tree-sitter.json'), config);
			return { dir, name };
		};

		it('is the declared name of the only grammar', () => {
			expect(parserNameOf(pkgWith('solo', '{"grammars":[{"name":"c_sharp"}]}'))).toBe('c_sharp');
		});

		it('falls back to the package name only for a package with no upstream tree-sitter.json', () => {
			expect(parserNameOf(pkgWith('bare', undefined))).toBe('bare');
		});

		it('refuses several grammars when none is named for the package, rather than guessing', () => {
			expect(() => parserNameOf(pkgWith('lost', '{"grammars":[{"name":"a"},{"name":"b"}]}'))).toThrow(/declares 2 grammars and none is named "lost"/);
		});

		const withUpstreamGrammar = (pkg: { dir: string; name: string }, path: string, grammarName: string) => {
			const src = join(pkg.dir, 'node_modules', `tree-sitter-${pkg.name}`, path, 'src');
			mkdirSync(src, { recursive: true });
			writeFileSync(join(src, 'grammar.json'), JSON.stringify({ name: grammarName }));
			return pkg;
		};

		it('is the name in the upstream grammar.json when its config spells it differently', () => {
			const pkg = withUpstreamGrammar(pkgWith('spelled', '{"grammars":[{"name":"c-sharp"}]}'), '.', 'c_sharp');
			expect(parserNameOf(pkg)).toBe('c_sharp');
		});

		it('reads the grammar.json at the path of the entry named for the package', () => {
			const config = '{"grammars":[{"name":"other","path":"other"},{"name":"nested","path":"inner"}]}';
			const pkg = withUpstreamGrammar(pkgWith('nested', config), 'inner', 'inner_name');
			expect(parserNameOf(pkg)).toBe('inner_name');
		});

		it('refuses a malformed tree-sitter.json and an entry with no name', () => {
			expect(() => parserNameOf(pkgWith('broken', '{'))).toThrow(SyntaxError);
			expect(() => parserNameOf(pkgWith('nameless', '{"grammars":[{"file-types":["x"]}]}'))).toThrow(/has no name/);
		});
	});

	it('names the native crate’s parser entry point after the grammar, not the package', () => {
		const lib = readFileSync(join(nativeCrateDir('csharp'), 'src/lib.rs'), 'utf8');
		expect(nativeCrateInput('csharp', parserNameOf(grammarPackage('csharp'))).parserName).toBe('c_sharp');
		expect(lib).toContain('fn tree_sitter_c_sharp() -> *const ();');
		expect(lib).toContain('LanguageFn::from_raw(tree_sitter_c_sharp)');
		expect(lib).not.toContain('tree_sitter_csharp');
		expect(readFileSync(join(nativeCrateDir('regex'), 'src/lib.rs'), 'utf8')).toContain('fn tree_sitter_regex()');
	});
});
