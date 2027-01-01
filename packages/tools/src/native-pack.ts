import { copyFileSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import ts from 'typescript6';
import { REPO_ROOT, grammarPackageDir, nativeBindingDir, nativeCrateDir } from '@semmetree/codegen/grammars';
import { NATIVE_NAPI_CONFIG, nativeBinaryName, type GrammarName } from '@semmetree/model/grammars';
import { addonFileName, engineLibraryName, engineStampOf, hostPlatform, platformSuffix, stdLibrariesLinkedBy } from '@semmetree/common/engine';
import { packageBin, run } from './spawn.ts';

export function moduleSpecifiersOf(text: string): string[] {
	const found: string[] = [];
	const visit = (node: ts.Node): void => {
		if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier !== undefined && ts.isStringLiteral(node.moduleSpecifier)) found.push(node.moduleSpecifier.text);
		if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) found.push(node.argument.literal.text);
		if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] !== undefined && ts.isStringLiteral(node.arguments[0])) found.push(node.arguments[0].text);
		ts.forEachChild(node, visit);
	};
	visit(ts.createSourceFile('module.ts', text, ts.ScriptTarget.Latest, true));
	return found;
}

export function forwardedSubpaths(pkg: string, sourceDir: string): string[] {
	const specifiers = readdirSync(sourceDir, { recursive: true, encoding: 'utf8' })
		.filter((file) => file.endsWith('.ts'))
		.flatMap((file) => moduleSpecifiersOf(readFileSync(join(sourceDir, file), 'utf8')));
	return [...new Set(specifiers.filter((specifier) => specifier.startsWith(`${pkg}/`)).map((specifier) => `.${specifier.slice(pkg.length)}`))].sort();
}

export function unforwardedExportGaps(published: readonly string[], forwarded: readonly string[]): string[] {
	return published.filter((subpath) => !forwarded.includes(subpath)).map((subpath) => `${subpath}: published but forwarded by nothing`);
}

export interface PlatformPackageManifest {
	readonly name: string;
	readonly main: string;
	readonly files?: readonly string[];
}

export const readManifest = <T>(dir: string): T => JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as T;

export const linkedCopies = (image: string, suffix: string): string[] => [engineLibraryName(suffix), ...stdLibrariesLinkedBy(image)];

export function shipLinkedCopies(packageDir: string, source: string): string[] {
	const manifest = readManifest<PlatformPackageManifest>(packageDir);
	const image = join(source, manifest.main);
	const copies = linkedCopies(image, basename(packageDir));
	for (const copy of copies) {
		if (!existsSync(join(source, copy))) throw new Error(`${image} links ${copy}, which ${source} does not hold`);
		copyFileSync(join(source, copy), join(packageDir, copy));
	}
	const files = [...new Set([...(manifest.files ?? []), ...copies])];
	writeFileSync(join(packageDir, 'package.json'), `${JSON.stringify({ ...manifest, files }, null, 2)}\n`);
	return copies;
}

export function pack(client: 'npm' | 'pnpm', dir: string, into: string): string {
	const before = new Set(readdirSync(into));
	run(client, ['pack', '--pack-destination', into], dir);
	const tarball = readdirSync(into).find((file) => !before.has(file));
	if (tarball === undefined) throw new Error(`${client} pack wrote no tarball for ${dir}`);
	return join(into, tarball);
}

export function packWorkspacePackage(dir: string, into: string): string {
	if (!existsSync(join(dir, 'dist'))) throw new Error(`${dir} has no dist; run \`pnpm run build\` first`);
	return pack('pnpm', dir, into);
}

export const NATIVE_PACKAGES_DIR = 'npm';

export interface NapiPackage {
	readonly dir: string;
	readonly config: string;
}

export const inTree = (tree: string, path: string): string => join(tree, relative(REPO_ROOT, path));

export function napiPackageIn(tree: string, grammar: GrammarName): NapiPackage {
	return { dir: inTree(tree, grammarPackageDir(grammar)), config: inTree(tree, join(nativeCrateDir(grammar), NATIVE_NAPI_CONFIG)) };
}

export const grammarNapiPackage = (grammar: GrammarName): NapiPackage => napiPackageIn(REPO_ROOT, grammar);

function napi(pkg: NapiPackage, command: string, ...flags: string[]): void {
	run(
		process.execPath,
		[packageBin('@napi-rs/cli', 'napi'), command, '--cwd', pkg.dir, '--config-path', pkg.config, '--npm-dir', NATIVE_PACKAGES_DIR, ...flags],
		pkg.dir
	);
}

export function nativePackageDirs(pkg: NapiPackage): string[] {
	const root = join(pkg.dir, NATIVE_PACKAGES_DIR);
	return readdirSync(root).map((suffix) => join(root, suffix));
}

export function assembleNativePackages(pkg: NapiPackage, artifacts: string, suffixes?: readonly string[]): string[] {
	rmSync(join(pkg.dir, NATIVE_PACKAGES_DIR), { recursive: true, force: true });
	napi(pkg, 'create-npm-dirs');
	const files = readdirSync(artifacts, { encoding: 'utf8', recursive: true });
	const created = nativePackageDirs(pkg);
	const filled = suffixes === undefined ? created : created.filter((dir) => suffixes.includes(basename(dir)));
	for (const dir of filled) {
		const { main } = readManifest<PlatformPackageManifest>(dir);
		const found = files.filter((file) => basename(file) === main);
		if (found.length !== 1) throw new Error(`${artifacts} holds ${found.length} copies of ${main}, not one`);
		const source = dirname(join(artifacts, found[0]!));
		copyFileSync(join(source, main), join(dir, main));
		shipLinkedCopies(dir, source);
	}
	return filled;
}

export function declareNativePackages(pkg: NapiPackage): void {
	napi(pkg, 'pre-publish', '--skip-optional-publish', '--no-gh-release');
}

export function publishNativePackages(pkg: NapiPackage, dryRun: boolean): void {
	if (!dryRun) return napi(pkg, 'pre-publish', '--no-gh-release');
	for (const dir of nativePackageDirs(pkg)) process.stdout.write(run('npm', ['publish', '--dry-run'], dir));
}

export interface PackedBinding {
	readonly binaryName: string;
	readonly loader: string;
	readonly typings: string;
}

const unpacked = (entries: readonly string[]): string[] => entries.map((entry) => entry.replace(/^package\//, ''));
const shippedNative = (binding: PackedBinding): string[] => [binding.loader, binding.typings].map((file) => `native/${file}`);

export function nativePackGaps(entries: readonly string[], binding: PackedBinding): string[] {
	const packed = new Set(unpacked(entries));
	return shippedNative(binding).filter((file) => !packed.has(file));
}

export function unexpectedNativeFiles(entries: readonly string[], binding: PackedBinding): string[] {
	const shipped = new Set(shippedNative(binding));
	return unpacked(entries).filter((file) => file.startsWith('native/') && !shipped.has(file));
}

export interface WorkspaceManifest {
	readonly name: string;
	readonly private?: boolean;
	readonly dependencies?: Readonly<Record<string, string>>;
	readonly peerDependencies?: Readonly<Record<string, string>>;
	readonly optionalDependencies?: Readonly<Record<string, string>>;
}

export function privateDependencyGaps(manifests: readonly WorkspaceManifest[]): string[] {
	const unpublished = new Set(manifests.filter((manifest) => manifest.private === true).map((manifest) => manifest.name));
	return manifests
		.filter((manifest) => manifest.private !== true)
		.flatMap(({ name, dependencies, peerDependencies, optionalDependencies }) =>
			Object.keys({ ...dependencies, ...peerDependencies, ...optionalDependencies })
				.filter((dependency) => unpublished.has(dependency))
				.map((dependency) => `${name}: depends on ${dependency}, which is not published`)
		);
}

export type ExportMap = Readonly<Record<string, Readonly<Record<string, string>>>>;

export function exportGaps(workspace: ExportMap, packed: ExportMap, entries: readonly string[], workspaceOnly: readonly string[]): string[] {
	const held = new Set(entries.map((entry) => entry.replace(/^package\//, './')));
	const dropped = Object.keys(workspace)
		.filter((subpath) => !(subpath in packed) && !workspaceOnly.includes(subpath))
		.map((subpath) => `${subpath}: exported in the workspace but not by the pack`);
	const missing = Object.entries(packed).flatMap(([subpath, conditions]) =>
		Object.entries(conditions)
			.filter(([, target]) => !held.has(target))
			.map(([condition, target]) => `${subpath}: ${condition} points at ${target}, which the pack does not hold`)
	);
	return [...dropped, ...missing];
}

export interface GrammarManifest {
	readonly version: string;
	readonly optionalDependencies?: Readonly<Record<string, string>>;
}

export function optionalDependencyGaps(manifest: GrammarManifest, platformPackages: readonly string[]): string[] {
	const declared = manifest.optionalDependencies ?? {};
	return [
		...platformPackages.flatMap((name) => {
			const version = declared[name];
			if (version === undefined) return [`${name} is not an optional dependency`];
			return version === manifest.version ? [] : [`${name} is at ${version}, not ${manifest.version}`];
		}),
		...Object.keys(declared)
			.filter((name) => !platformPackages.includes(name))
			.map((name) => `${name} is an optional dependency but no platform package`)
	];
}

export const grammarPackageName = (grammar: GrammarName): string => readManifest<{ readonly name: string }>(grammarPackageDir(grammar)).name;

export function changesetFixedGroups(root: string = REPO_ROOT): string[][] {
	return (JSON.parse(readFileSync(join(root, '.changeset', 'config.json'), 'utf8')) as { readonly fixed?: string[][] }).fixed ?? [];
}

export function releaseGroupGaps(fixed: readonly (readonly string[])[], packages: readonly string[]): string[] {
	const held = (group: readonly string[]) => packages.filter((name) => group.includes(name)).length;
	const group = fixed.reduce<readonly string[]>((best, candidate) => (held(candidate) > held(best) ? candidate : best), []);
	return packages
		.filter((name) => !group.includes(name))
		.map((name) => `${name} is not in the fixed changeset group that releases the grammar packages together`);
}

export function platformPackGaps(dir: string, binaryName: string, suffix: string): string[] {
	const node = addonFileName(binaryName, suffix);
	if (!existsSync(join(dir, node))) return [`lacks ${node}`];
	const engine = engineLibraryName(suffix);
	const lacking = linkedCopies(join(dir, node), suffix).filter((copy) => !existsSync(join(dir, copy)));
	if (lacking.length > 0) return lacking.map((copy) => `lacks ${copy}`);
	const [built, copied] = [engineStampOf(join(dir, node)), engineStampOf(join(dir, engine))];
	return built === copied ? [] : [`${node} was built against engine ${built}, but ${engine} is ${copied}`];
}

export function packedBytes(dir: string): number {
	const [report] = JSON.parse(run('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], dir)) as { readonly unpackedSize: number }[];
	if (report === undefined) throw new Error(`npm pack reported nothing for ${dir}`);
	return report.unpackedSize;
}

export interface InstallSize {
	readonly packages: Readonly<Record<string, number>>;
	readonly bytes: number;
}

export function hostAddonStamp(tree: string, grammar: GrammarName, suffix = platformSuffix(hostPlatform())): string {
	return engineStampOf(join(inTree(tree, nativeBindingDir(grammar)), addonFileName(nativeBinaryName(grammar), suffix)));
}

export function hostInstallSize(tree: string, grammar: GrammarName, suffix = platformSuffix(hostPlatform())): InstallSize {
	const pkg = napiPackageIn(tree, grammar);
	const staging = join(pkg.dir, NATIVE_PACKAGES_DIR);
	if (existsSync(staging)) throw new Error(`${staging} already holds packages; sizing the host install would replace them`);
	const packages: Record<string, number> = { [readManifest<{ name: string }>(pkg.dir).name]: packedBytes(pkg.dir) };
	if (existsSync(pkg.config)) {
		try {
			for (const dir of assembleNativePackages(pkg, inTree(tree, nativeBindingDir(grammar)), [suffix])) {
				packages[readManifest<PlatformPackageManifest>(dir).name] = packedBytes(dir);
			}
		} finally {
			rmSync(staging, { recursive: true, force: true });
		}
	}
	return { packages, bytes: Object.values(packages).reduce((sum, bytes) => sum + bytes, 0) };
}
