import { spawnSync } from 'node:child_process';
import {
	chmodSync,
	copyFileSync,
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	statSync,
	symlinkSync,
	utimesSync,
	writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { assertBunFloor } from '@semmetree/codegen';
import { PACKAGES_DIR, REPO_ROOT, allGrammars, grammarPackageDir, nativeBindingDir } from '@semmetree/codegen/grammars';
import { NATIVE_LOADER } from '@semmetree/model/grammars';
import { ENGINE_REFUSAL, addonFileName, engineLibraryName, hostPlatform, platformSuffix } from '@semmetree/common/engine';
import {
	type Bundler,
	type BundlerMessage,
	embeddedBackend,
	hostBundler,
	nativeFiles,
	nativeModule,
	run
} from '../src/compile/compile.ts';
import { claimDir, loadEmbedded, unpack, unpackDir } from '../src/compile/unpacked-addon.ts';

const SUFFIX = platformSuffix(hostPlatform());
const scratches: string[] = [];

function scratch(): string {
	const dir = realpathSync(mkdtempSync(join(tmpdir(), 'semmetree-compile-test-')));
	scratches.push(dir);
	return dir;
}

function tree(dir: string, files: Readonly<Record<string, string>>): string {
	for (const [name, text] of Object.entries(files)) {
		mkdirSync(dirname(join(dir, name)), { recursive: true });
		writeFileSync(join(dir, name), text);
	}
	return dir;
}

afterAll(() => {
	for (const dir of scratches) rmSync(dir, { recursive: true, force: true });
});

describe('embeddedBackend', () => {
	const unused = (): string => {
		throw new Error('it is not a grammar');
	};

	it.each(allGrammars())("takes %s's native loader from the embedded files", (grammar) => {
		const dir = grammarPackageDir(grammar);
		const text = embeddedBackend(join(dir, 'src', 'backend.ts'), (from) => `the files of ${from}`)!;
		expect(text).toContain(`import { createRequire } from ${JSON.stringify(`semmetree-native:the files of ${dir}`)};`);
		expect(text).not.toContain('node:module');
	});

	it("leaves another package's backend module alone", () => {
		const plain = tree(scratch(), {
			'dist/backend.js': "import { createRequire } from 'node:module';",
			'package.json': '{"name":"other"}'
		});
		const native = tree(scratch(), {
			'dist/backend.js': "import { createRequire } from 'node:module';",
			'package.json': '{"name":"other"}',
			'native/index.cjs': ''
		});
		const nameless = tree(scratch(), {
			'src/backend.ts': '',
			'package.json': '{"private":true}',
			'native/index.cjs': ''
		});
		const loose = tree(scratch(), { 'src/backend.ts': '', 'native/index.cjs': '' });
		expect(embeddedBackend(join(nameless, 'src', 'backend.ts'), unused)).toBeUndefined();
		expect(embeddedBackend(join(loose, 'src', 'backend.ts'), unused)).toBeUndefined();
		expect(embeddedBackend(join(plain, 'dist/backend.js'), unused)).toBeUndefined();
		expect(embeddedBackend(join(native, 'dist/backend.js'), unused)).toBeUndefined();
	});

	it.each([0, 2])('refuses a grammar backend that imports node:module %i times', (times) => {
		const dir = tree(scratch(), {
			'dist/backend.js': "import { createRequire } from 'node:module';\n".repeat(times),
			'package.json': '{"name":"@semmetree/x"}',
			'native/index.cjs': ''
		});
		expect(() => embeddedBackend(join(dir, 'dist/backend.js'), unused)).toThrow(
			`imports node:module ${times} times, not once`
		);
	});
});

const STD = 'libstd-0123456789abcdef.so';
const addon = addonFileName('semmetree-x', SUFFIX);
const binaries = { [addon]: `${STD}\0`, [engineLibraryName(SUFFIX)]: 'engine', [STD]: 'std' };

describe('nativeFiles', () => {
	it('lists the addon a workspace build holds, then the engine and std copies it links', () => {
		const dir = tree(scratch(), { 'package.json': '{"name":"@semmetree/x"}' });
		tree(join(dir, 'native'), binaries);
		expect(nativeFiles(dir)).toEqual([addon, engineLibraryName(SUFFIX), STD].map((file) => join(dir, 'native', file)));
	});

	it('lists those of the installed per-platform package when the package holds none', () => {
		const modules = join(scratch(), 'node_modules');
		const dir = tree(join(modules, '@semmetree/x'), { 'package.json': '{"name":"@semmetree/x"}', 'native/index.cjs': '' });
		const platform = tree(join(modules, `semmetree-x-${SUFFIX}`), {
			...binaries,
			'package.json': `{"name":"semmetree-x-${SUFFIX}"}`
		});
		expect(nativeFiles(dir)).toEqual([addon, engineLibraryName(SUFFIX), STD].map((file) => join(platform, file)));
	});

	it('names the file and the package it looked for when neither holds it', () => {
		const dir = tree(scratch(), { 'package.json': '{"name":"@semmetree/x"}', 'native/index.cjs': '' });
		expect(() => nativeFiles(dir)).toThrow(
			`@semmetree/x has no ${addon} in ${join(dir, 'native')} or an installed semmetree-x-${SUFFIX}`
		);
	});
});

it('keys the unpacked directory by what the files hold', () => {
	const digest = (text: string): string =>
		/digest: "([0-9a-f]{16})"/.exec(nativeModule([join(tree(scratch(), { a: text }), 'a')]))![1]!;
	expect(digest('one')).toBe(digest('one'));
	expect(digest('one')).not.toBe(digest('two'));
});

describe('unpacking', () => {
	const embedded = (text: string): { name: string; size: number; embedded: string } => ({
		name: 'x.node',
		size: text.length,
		embedded: join(tree(scratch(), { x: text }), 'x')
	});

	it('writes each file once, and again only when its size is wrong', () => {
		const dir = join(scratch(), 'out');
		const file = embedded('addon');
		unpack({ files: [file] }, dir);
		expect(readFileSync(join(dir, 'x.node'), 'utf8')).toBe('addon');
		utimesSync(join(dir, 'x.node'), 1, 1);
		unpack({ files: [file] }, dir);
		expect(statSync(join(dir, 'x.node')).mtimeMs).toBe(1000);
		writeFileSync(join(dir, 'x.node'), 'cut');
		unpack({ files: [file] }, dir);
		expect(readFileSync(join(dir, 'x.node'), 'utf8')).toBe('addon');
		expect(readdirSync(dir)).toEqual(['x.node']);
	});

	it('leaves nothing of a file it could not put in place', () => {
		const dir = join(scratch(), 'out');
		tree(dir, { 'x.node/in the way': '' });
		chmodSync(dir, 0o700);
		expect(() => unpack({ files: [embedded('addon')] }, dir)).toThrow();
		expect(readdirSync(dir)).toEqual(['x.node']);
	});

	it.skipIf(process.getuid === undefined)(
		'keeps only its own directory private when the temporary one is missing',
		() => {
			const root = scratch();
			mkdirSync(join(root, 'usual'));
			claimDir(join(root, 'missing', 'tmp', 'ours'));
			const mode = (...path: string[]) => statSync(join(root, ...path)).mode & 0o777;
			expect([mode('missing'), mode('missing', 'tmp')]).toEqual([mode('usual'), mode('usual')]);
			expect(mode('missing', 'tmp', 'ours')).toBe(0o700);
		}
	);

	it('names the directory for the user and the content', () => {
		expect(unpackDir('abc', '/tmp', 7)).toBe(join('/tmp', 'semmetree-7-abc'));
		expect(unpackDir('abc', '/tmp', undefined)).toBe(
			join('/tmp', process.getuid === undefined ? 'semmetree-abc' : `semmetree-${process.getuid()}-abc`)
		);
	});

	it.skipIf(process.getuid === undefined)(
		'refuses a directory another user owns, can write to, or has put a link in place of',
		() => {
			const root = scratch();
			const [open, link] = [join(root, 'open'), join(root, 'link')];
			mkdirSync(open);
			chmodSync(open, 0o777);
			symlinkSync(root, link);
			expect(() => claimDir(open)).toThrow('can be written by other users');
			expect(() => claimDir(link)).toThrow('is not a directory');
			expect(() => claimDir(join(root, 'theirs'), process.getuid!() + 1)).toThrow('belongs to another user');
		}
	);

	it("reports a library that does not load as semmetree's own message, with the loader's reason", () => {
		const dir = join(scratch(), 'out');
		const attempt = () =>
			loadEmbedded({ digest: 'd', addon: 'x.node', files: [embedded('not a library')], refusal: ENGINE_REFUSAL }, dir);
		expect(attempt).toThrow(new RegExp(`^${ENGINE_REFUSAL}x\\.node did not load from ${dir}: .+`));
	});
});

describe('run', () => {
	const grammarBackend = (): string => {
		const dir = tree(scratch(), {
			'package.json': '{"name":"@semmetree/x"}',
			'dist/backend.js': "import { createRequire } from 'node:module';"
		});
		tree(join(dir, 'native'), { 'index.cjs': '', ...binaries });
		return join(dir, 'dist', 'backend.js');
	};
	/** Loads `modules` through the plugins, as a bundler that reached them would. */
	const recording = (
		built: unknown[],
		logs: readonly BundlerMessage[] = [],
		modules: readonly string[] = [grammarBackend()]
	): Bundler => ({
		build: async (config) => {
			built.push(config);
			for (const plugin of config.plugins)
				plugin.setup({
					onLoad: ({ filter, namespace }, load) => {
						if (namespace === undefined) for (const path of modules.filter((module) => filter.test(module))) load({ path });
					},
					onResolve: () => undefined
				});
			return { outputs: [{ path: `${config.compile.outfile}.exe` }], logs };
		}
	});

	it('builds bytecode by default and machine code with aot, reading no .env or bunfig.toml when it runs', async () => {
		const built: unknown[] = [];
		expect(await run({ entry: 'a.ts', outfile: '/out/a' }, recording(built))).toEqual({
			path: '/out/a.exe',
			warnings: []
		});
		await run({ entry: 'a.ts', outfile: '/out/a', aot: true }, recording(built));
		const quiet = { autoloadDotenv: false, autoloadBunfig: false };
		expect(built).toMatchObject([
			{ bytecode: true, compile: { aot: false, ...quiet } },
			{ bytecode: false, compile: { aot: true, ...quiet } }
		]);
	});

	it("passes on what the bundler says about the codemod, and not what it says about semmetree's own packages", async () => {
		const root = tree(scratch(), {
			'package.json': '{"name":"codemod"}',
			'node_modules/@semmetree/x/package.json': '{"name":"@semmetree/x"}'
		});
		const said = (message: string, file: string): BundlerMessage => ({
			message,
			position: { file: join(root, file), line: 3, column: 7 }
		});
		const logs = [
			said('reads a file that is not in the executable', 'src/a.ts'),
			said('is not constant', 'node_modules/@semmetree/x/dist/backend.js'),
			{ message: 'has no place', position: null }
		];
		const { warnings } = await run({ entry: 'a.ts', outfile: '/out/a' }, recording([], logs));
		expect(warnings).toEqual([
			`${join(root, 'src/a.ts')}:3:7: reads a file that is not in the executable`,
			'has no place'
		]);
	});

	it('warns that the executable holds no grammar, as when the codemod carries semmetree already bundled', async () => {
		const logs = [{ message: 'has no place', position: null }];
		const { warnings } = await run({ entry: 'a.ts', outfile: '/out/a' }, recording([], logs, ['/codemod/bundled.mjs']));
		expect(warnings).toEqual([
			'the executable holds no grammar, so it cannot parse or build: import each one by its literal name, from its own package',
			'has no place'
		]);
	});

	it('refuses to write the executable over the codemod, however either is spelled', async () => {
		const root = tree(scratch(), { 'a.ts': 'source' });
		symlinkSync(join(root, 'a.ts'), join(root, 'link'));
		const built: unknown[] = [];
		for (const outfile of ['a.ts', join('.', 'x', '..', 'a.ts'), 'link'])
			await expect(run({ entry: join(root, 'a.ts'), outfile: join(root, outfile) }, recording(built))).rejects.toThrow(
				'the executable would replace the codemod it is compiled from'
			);
		expect(built).toEqual([]);
	});

	it('names every problem the bundler found', async () => {
		const failing: Bundler = {
			build: () => Promise.reject(new AggregateError([new Error('no ./a.ts'), new Error('no ./b.ts')], 'Bundle failed'))
		};
		await expect(run({ entry: 'x.ts', outfile: 'x' }, failing)).rejects.toThrow(
			'compiling x.ts failed:\nError: no ./a.ts\nError: no ./b.ts'
		);
	});

	it('refuses a host that is not Bun, or a Bun that would ignore an option it does not know', () => {
		expect(() => hostBundler({})).toThrow(
			'compiling an executable needs Bun, which builds it: this process runs on Node'
		);
		expect(() => hostBundler({ Bun: { version: '1.4.5' } })).toThrow('semmetree needs bun >=1.5.0, and this is bun 1.4.5');
		expect(hostBundler({ Bun: { version: '1.5.0' } })).toEqual({ version: '1.5.0' });
	});
});

function meetsBunFloor(version: string): boolean {
	try {
		assertBunFloor(version);
		return true;
	} catch {
		return false;
	}
}

const bunVersion = spawnSync('bun', ['--version'], { encoding: 'utf8' }).stdout?.trim();
const compiles = Boolean(bunVersion) && meetsBunFloor(bunVersion);
const built = ['regex', 'scm'].every(
	(grammar) =>
		existsSync(join(nativeBindingDir(grammar), addonFileName(`semmetree-${grammar}`, SUFFIX))) &&
		existsSync(join(grammarPackageDir(grammar), 'dist'))
);

const CODEMOD = `
import regex from '@semmetree/regex';
import scm from '@semmetree/scm';
using r = await regex.createEngine();
using s = await scm.createEngine();
console.log(JSON.stringify([r.parse('a|b').$render(), s.parse('(identifier) @name').$render()]));
`;

describe.skipIf(!compiles || !built)('an executable with two grammars', { timeout: 120_000 }, () => {
	function published(root: string): void {
		const modules = join(root, 'node_modules');
		for (const name of ['common', 'types', 'model', 'regex', 'scm']) {
			const from = join(PACKAGES_DIR, name);
			const to = join(modules, '@semmetree', name);
			const manifest = JSON.parse(readFileSync(join(from, 'package.json'), 'utf8')) as {
				exports?: unknown;
				publishConfig?: { exports?: unknown };
			};
			tree(to, {
				'package.json': JSON.stringify({ ...manifest, exports: manifest.publishConfig?.exports ?? manifest.exports })
			});
			cpSync(join(from, 'dist'), join(to, 'dist'), { recursive: true });
			if (name !== 'regex' && name !== 'scm') continue;
			mkdirSync(join(to, 'native'));
			copyFileSync(join(from, 'native', NATIVE_LOADER), join(to, 'native', NATIVE_LOADER));
			const platform = tree(join(modules, `semmetree-${name}-${SUFFIX}`), {
				'package.json': `{"name":"semmetree-${name}-${SUFFIX}"}`
			});
			for (const file of nativeFiles(from)) copyFileSync(file, join(platform, basename(file)));
		}
	}

	it.each([
		['workspace', 'bytecode'],
		['published', 'bytecode'],
		['published', 'aot']
	] as const)(
		'built from the %s packages as %s, runs with no runtime, package or temporary file of its own beside it',
		(layout, mode) => {
			const root =
				layout === 'published'
					? scratch()
					: realpathSync(mkdtempSync(join(REPO_ROOT, 'packages', 'tools', 'node_modules', '.semmetree-compile-')));
			scratches.push(root);
			if (layout === 'published') published(root);
			const entry = join(tree(root, { 'codemod.mjs': CODEMOD, 'package.json': '{"name":"codemod"}' }), 'codemod.mjs');
			const alone = scratch();
			const outfile = join(alone, 'codemod');
			const compiled = spawnSync(
				'bun',
				['packages/cli/src/cli.ts', 'compile', entry, '--outfile', outfile, ...(mode === 'aot' ? ['--aot'] : [])],
				{ cwd: REPO_ROOT, encoding: 'utf8' }
			);
			expect(compiled).toMatchObject({ status: 0, stdout: `${outfile}\n`, stderr: '' });
			expect(readFileSync(outfile).includes(`semmetree-native:${root}`)).toBe(false);
			expect(readFileSync(outfile).includes(`semmetree-native:${PACKAGES_DIR}`)).toBe(false);
			rmSync(root, { recursive: true, force: true });
			const temporary = join(alone, 'tmp');
			mkdirSync(temporary);
			const ran = spawnSync(outfile, {
				cwd: alone,
				encoding: 'utf8',
				env: { HOME: alone, PATH: '', TMPDIR: temporary }
			});
			expect({ status: ran.status, stdout: ran.stdout.trim() }, ran.stderr).toEqual({
				status: 0,
				stdout: JSON.stringify(['a|b', '(identifier) @name'])
			});
			expect(readdirSync(temporary).filter((name) => !name.startsWith('semmetree-'))).toEqual([]);
		}
	);
});
