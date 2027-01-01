import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertBunFloor } from '@semmetree/codegen';
import {
	ENGINE_REFUSAL,
	addonFileName,
	hostPlatform,
	nativeBinaryHome,
	platformPackageName,
	platformSuffix
} from '@semmetree/common/engine';
import { NATIVE_LOADER, nativeBinaryName, nativePlatformPackage } from '@semmetree/model/grammars';
import { linkedCopies, readManifest } from '../native-pack.ts';

export interface CompileOptions {
	readonly entry: string;
	readonly outfile: string;
	readonly aot?: boolean;
}

export interface CompiledExecutable {
	readonly path: string;
	readonly warnings: readonly string[];
}

interface LoadedModule {
	readonly contents: string;
	readonly loader: 'js' | 'ts';
}

interface ModuleFilter {
	readonly filter: RegExp;
	readonly namespace?: string;
}

interface PluginBuilder {
	onLoad(modules: ModuleFilter, load: (module: { readonly path: string }) => LoadedModule | undefined): void;
	onResolve(
		modules: ModuleFilter,
		resolve: (module: { readonly path: string }) => { readonly path: string; readonly namespace: string }
	): void;
}

export interface BundlerPlugin {
	readonly name: string;
	setup(builder: PluginBuilder): void;
}

export interface BundlerMessage {
	readonly message: string;
	readonly position?: { readonly file: string; readonly line: number; readonly column: number } | null;
}

export interface Bundler {
	build(config: {
		readonly entrypoints: readonly string[];
		readonly plugins: readonly BundlerPlugin[];
		readonly target: 'bun';
		readonly format: 'esm';
		readonly bytecode: boolean;
		readonly compile: {
			readonly outfile: string;
			readonly aot: boolean;
			readonly autoloadDotenv: false;
			readonly autoloadBunfig: false;
		};
	}): Promise<{
		readonly outputs: readonly { readonly path: string }[];
		readonly logs: readonly BundlerMessage[];
	}>;
}

interface HostBun extends Bundler {
	readonly version: string;
}

const NATIVE_MODULES = 'semmetree-native';
const BACKEND_MODULE = /[\\/](?:dist|src)[\\/]backend\.[jt]s$/;
const LOADER_IMPORT = "from 'node:module'";
const GRAMMAR_PACKAGES = '@semmetree/';
const DIGEST_LENGTH = 16;
const NO_GRAMMAR =
	'the executable holds no grammar, so it cannot parse or build: import each one by its literal name, from its own package';

const RUNTIME = fileURLToPath(new URL(`./unpacked-addon${extname(fileURLToPath(import.meta.url))}`, import.meta.url));

export function nativeFiles(packageDir: string, suffix: string = platformSuffix(hostPlatform())): string[] {
	const packageName = readManifest<{ readonly name: string }>(packageDir).name;
	const grammar = packageName.slice(GRAMMAR_PACKAGES.length);
	const spec = {
		packageName,
		binaryName: nativeBinaryName(grammar),
		platformPackage: nativePlatformPackage(grammar),
		dir: join(packageDir, 'native')
	};
	const addon = addonFileName(spec.binaryName, suffix);
	const home = nativeBinaryHome(spec, suffix);
	if (home === undefined)
		throw new Error(
			`${packageName} has no ${addon} in ${spec.dir} or an installed ${platformPackageName(spec.platformPackage, suffix)}`
		);
	return [addon, ...linkedCopies(join(home.dir, addon), suffix)].map((file) => join(home.dir, file));
}

function digestOf(files: readonly string[]): string {
	const digest = createHash('sha256');
	for (const file of files) digest.update(readFileSync(file));
	return digest.digest('hex').slice(0, DIGEST_LENGTH);
}

export function nativeModule(files: readonly string[], digest: string = digestOf(files)): string {
	const text = (value: unknown): string => JSON.stringify(value);
	const names = files.map((file) => file.slice(dirname(file).length + 1));
	return [
		`import { loadEmbedded } from ${text(RUNTIME)};`,
		...files.map((file, index) => `import file${index} from ${text(file)} with { type: 'file' };`),
		`const files = [${files.map((file, index) => `{ name: ${text(names[index])}, size: ${statSync(file).size}, embedded: file${index} }`).join(', ')}];`,
		`export const createRequire = () => () => loadEmbedded({ digest: ${text(digest)}, addon: ${text(names[0])}, files, refusal: ${text(ENGINE_REFUSAL)} });`
	].join('\n');
}

export function embeddedBackend(path: string, nativesOf: (packageDir: string) => string): string | undefined {
	const packageDir = resolve(dirname(path), '..');
	if (!['package.json', join('native', NATIVE_LOADER)].every((file) => existsSync(join(packageDir, file))))
		return undefined;
	if (!readManifest<{ readonly name?: string }>(packageDir).name?.startsWith(GRAMMAR_PACKAGES)) return undefined;
	const parts = readFileSync(path, 'utf8').split(LOADER_IMPORT);
	if (parts.length !== 2)
		throw new Error(
			`${path} imports node:module ${parts.length - 1} times, not once, so its native loader cannot be embedded`
		);
	return parts.join(`from ${JSON.stringify(`${NATIVE_MODULES}:${nativesOf(packageDir)}`)}`);
}

export const embedNative = (natives: Map<string, string>): BundlerPlugin => ({
	name: NATIVE_MODULES,
	setup(builder) {
		const nativesOf = (packageDir: string): string => {
			const files = nativeFiles(packageDir);
			const digest = digestOf(files);
			const name = `${readManifest<{ readonly name: string }>(packageDir).name}-${digest}`;
			natives.set(name, nativeModule(files, digest));
			return name;
		};
		builder.onLoad({ filter: BACKEND_MODULE }, ({ path }) => {
			const contents = embeddedBackend(path, nativesOf);
			return contents === undefined ? undefined : { contents, loader: extname(path) === '.ts' ? 'ts' : 'js' };
		});
		builder.onResolve({ filter: new RegExp(`^${NATIVE_MODULES}:`) }, ({ path }) => ({
			path: path.slice(NATIVE_MODULES.length + 1),
			namespace: NATIVE_MODULES
		}));
		builder.onLoad({ filter: /.*/, namespace: NATIVE_MODULES }, ({ path }) => ({
			contents: natives.get(path)!,
			loader: 'js'
		}));
	}
});

export function hostBundler(host: unknown = globalThis): Bundler {
	const { Bun } = host as { readonly Bun?: HostBun };
	if (Bun === undefined)
		throw new Error('compiling an executable needs Bun, which builds it: this process runs on Node');
	assertBunFloor(Bun.version);
	return Bun;
}

function packageOf(file: string): string | undefined {
	for (let dir = dirname(file); dir !== dirname(dir); dir = dirname(dir))
		if (existsSync(join(dir, 'package.json'))) return readManifest<{ readonly name?: string }>(dir).name;
	return undefined;
}

function warningsOf(logs: readonly BundlerMessage[]): string[] {
	return logs
		.filter(({ position }) => !position || !packageOf(position.file)?.startsWith(GRAMMAR_PACKAGES))
		.map(({ message, position }) =>
			position ? `${position.file}:${position.line}:${position.column}: ${message}` : message
		);
}

const fileAt = (path: string): string => (existsSync(path) ? realpathSync(path) : resolve(path));

const problemsOf = (error: unknown): unknown[] =>
	error instanceof AggregateError && error.errors.length > 0 ? error.errors : [error];

export async function run(
	{ entry, outfile, aot = false }: CompileOptions,
	bundler: Bundler = hostBundler()
): Promise<CompiledExecutable> {
	if (fileAt(entry) === fileAt(outfile))
		throw new Error(`the executable would replace the codemod it is compiled from: ${outfile} is ${entry}`);
	const natives = new Map<string, string>();
	try {
		const { outputs, logs } = await bundler.build({
			entrypoints: [resolve(entry)],
			plugins: [embedNative(natives)],
			target: 'bun',
			format: 'esm',
			bytecode: !aot,
			compile: { outfile: resolve(outfile), aot, autoloadDotenv: false, autoloadBunfig: false }
		});
		const [executable] = outputs;
		if (executable === undefined) throw new Error('Bun reported no file it wrote');
		return { path: executable.path, warnings: [...(natives.size === 0 ? [NO_GRAMMAR] : []), ...warningsOf(logs)] };
	} catch (error) {
		throw new Error(`compiling ${entry} failed:\n${problemsOf(error).map(String).join('\n')}`, { cause: error });
	}
}
