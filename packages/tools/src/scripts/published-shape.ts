import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { PACKAGES_DIR, assertGrammar, grammarPackageDir, nativeBindingDir, stableGrammars } from '@semmetree/codegen/grammars';
import { NATIVE_LOADER, NATIVE_TYPINGS, nativeBinaryName, nativePlatformPackage, PORTABLE_MAP_FILE, type GrammarName } from '@semmetree/model/grammars';
import { grammarMapName } from '@semmetree/codegen';
import { hostPlatform, platformPackageName, platformSuffix } from '@semmetree/common/engine';
import {
	NATIVE_PACKAGES_DIR,
	assembleNativePackages,
	changesetFixedGroups,
	exportGaps,
	forwardedSubpaths,
	unforwardedExportGaps,
	grammarNapiPackage,
	grammarPackageName,
	nativePackGaps,
	nativePackageDirs,
	optionalDependencyGaps,
	pack,
	packWorkspacePackage,
	platformPackGaps,
	privateDependencyGaps,
	readManifest,
	releaseGroupGaps,
	unexpectedNativeFiles,
	type ExportMap,
	type GrammarManifest,
	type PlatformPackageManifest,
	type WorkspaceManifest
} from '../native-pack.ts';
import { packageBin, run } from '../spawn.ts';
import { SAMPLE_SOURCE } from '../sample-source.ts';

const SMOKE = `import { createEngine } from '@semmetree/common';
const [name, source] = process.argv.slice(2);
const { default: language } = await import('@semmetree/' + name);
const engine = await createEngine(language);
const rendered = engine.parse(source).$render();
if (rendered !== source) throw new Error(name + ': rendered ' + JSON.stringify(rendered) + ', expected ' + JSON.stringify(source));
console.log('@semmetree/' + name + ': createEngine, parse and render from the installed package');
`;

const LIBRARIES = ['types', 'model', 'common'] as const;
const MODEL_FORWARDS = forwardedSubpaths('@semmetree/model', join(PACKAGES_DIR, 'common', 'src'));
const WORKSPACE_ONLY_EXPORTS: Partial<Record<(typeof LIBRARIES)[number], readonly string[]>> = {
	common: ['./testing'],
	model: Object.keys(readManifest<{ exports: ExportMap }>(join(PACKAGES_DIR, 'model')).exports).filter((subpath) => !MODEL_FORWARDS.includes(subpath))
};

const IMPORT_CHECK = `for (const specifier of process.argv.slice(2)) await import(specifier);
console.log('every exported subpath imports from the installed packages');
`;

const mapCheck = (grammar: GrammarName): string => {
	const map = grammarMapName(grammar);
	return `import type { ${map} } from '@semmetree/${grammar}';
export type ${map}Call = V.Read<${map}, 'expression.call'>;
// @ts-expect-error a call reads as a structure
export const ${grammar}Call: ${map}Call = 0;
`;
};

const TYPES_CHECK = `import type { SlotKey } from '@semmetree/types';
import type * as V from '@semmetree/types/vocabulary';
interface Node { readonly _argument: readonly string[]; readonly __slotNames__?: { readonly _argument: 'arguments' } }
export const plural: SlotKey<Node, 'argument'> = 'arguments';
// @ts-expect-error a slot key is the model's slot name, not the storage name
export const storage: SlotKey<Node, 'argument'> = 'argument';
`;

const TYPES_CHECK_CONFIG = {
	compilerOptions: { target: 'esnext', module: 'nodenext', strict: true, noEmit: true, skipLibCheck: false, types: [] },
	files: ['types.ts']
};

function unpack(tarball: string, into: string): string {
	const dir = mkdtempSync(join(into, 'unpacked-'));
	run('tar', ['-xzf', tarball, '-C', dir], into);
	return join(dir, 'package');
}

const args = process.argv.slice(2);
const release = args.includes('--release');
const named = args.filter((arg) => arg !== '--release');
const grammars = named.length === 0 ? stableGrammars() : named.map(assertGrammar);
const host = platformSuffix(hostPlatform());

const root = mkdtempSync(join(tmpdir(), 'semmetree-published-'));
const assembled: string[] = [];
try {
	const tarballs = join(root, 'tarballs');
	const consumer = join(root, 'consumer');
	mkdirSync(tarballs);
	mkdirSync(consumer);

	const dependencies: Record<string, string> = {};
	const gaps: string[] = releaseGroupGaps(changesetFixedGroups(), stableGrammars().map(grammarPackageName));
	const workspacePackages = readdirSync(PACKAGES_DIR)
		.map((dir) => join(PACKAGES_DIR, dir))
		.filter((dir) => existsSync(join(dir, 'package.json')));
	gaps.push(...privateDependencyGaps(workspacePackages.map((dir) => readManifest<WorkspaceManifest>(dir))));
	const specifiers: string[] = [];
	for (const name of LIBRARIES) {
		const label = `@semmetree/${name}`;
		const dir = join(PACKAGES_DIR, name);
		const tarball = packWorkspacePackage(dir, tarballs);
		const entries = run('tar', ['-tzf', tarball], root).split('\n');
		const packed = readManifest<{ exports: ExportMap }>(unpack(tarball, root)).exports;
		const workspace = readManifest<{ exports: ExportMap }>(dir).exports;
		gaps.push(...exportGaps(workspace, packed, entries, WORKSPACE_ONLY_EXPORTS[name] ?? []).map((gap) => `${label}: ${gap}`));
		if (name === 'model') gaps.push(...unforwardedExportGaps(Object.keys(packed), MODEL_FORWARDS).map((gap) => `${label}: ${gap}`));
		specifiers.push(...Object.keys(packed).map((subpath) => label + subpath.slice(1)));
		dependencies[label] = `file:${tarball}`;
	}
	for (const grammar of grammars) {
		const label = `@semmetree/${grammar}`;
		const tarball = packWorkspacePackage(grammarPackageDir(grammar), tarballs);
		const entries = run('tar', ['-tzf', tarball], root).split('\n');
		const binding = { binaryName: nativeBinaryName(grammar), loader: NATIVE_LOADER, typings: NATIVE_TYPINGS };
		gaps.push(...nativePackGaps(entries, binding).map((file) => `${label}: lacks ${file}`));
		gaps.push(...unexpectedNativeFiles(entries, binding).map((file) => `${label}: holds ${file}, which ships in a platform package`));
		dependencies[label] = `file:${tarball}`;

		const pkg = grammarNapiPackage(grammar);
		if (!release) assembled.push(join(pkg.dir, NATIVE_PACKAGES_DIR));
		const platformDirs = release ? nativePackageDirs(pkg) : assembleNativePackages(pkg, nativeBindingDir(grammar), [host]);
		const platformPackages = platformDirs.map((dir) => readManifest<PlatformPackageManifest>(dir).name);
		if (release) {
			const manifest = readManifest<GrammarManifest>(unpack(tarball, root));
			gaps.push(...optionalDependencyGaps(manifest, platformPackages).map((gap) => `${label}: ${gap}`));
		}
		for (const [index, dir] of platformDirs.entries()) {
			const name = platformPackages[index]!;
			const suffix = basename(dir);
			const looked = platformPackageName(nativePlatformPackage(grammar), suffix);
			if (name !== looked) gaps.push(`${name}: napi names the ${suffix} package ${name}, but a failed load looks for ${looked}`);
			const platformTarball = pack('npm', dir, tarballs);
			gaps.push(...platformPackGaps(unpack(platformTarball, root), binding.binaryName, suffix).map((gap) => `${name}: ${gap}`));
			if (suffix === host) dependencies[name] = `file:${platformTarball}`;
		}
	}
	if (gaps.length > 0) {
		throw new Error(`${release ? 'release' : 'host'} pack check failed:\n  ${gaps.join('\n  ')}`);
	}

	writeFileSync(join(consumer, 'package.json'), JSON.stringify({ name: 'consumer', private: true, type: 'module', dependencies }));
	writeFileSync(join(consumer, 'smoke.mjs'), SMOKE);
	run('npm', ['install', '--no-audit', '--no-fund'], consumer);
	writeFileSync(join(consumer, 'types.ts'), TYPES_CHECK + grammars.filter((grammar) => existsSync(join(grammarPackageDir(grammar), 'src', PORTABLE_MAP_FILE))).map(mapCheck).join(''));
	writeFileSync(join(consumer, 'tsconfig.json'), JSON.stringify(TYPES_CHECK_CONFIG));
	run(process.execPath, [packageBin('tsrs', 'tsrs'), '-p', consumer], consumer);
	console.log('@semmetree/types and the portable maps: type-check from the installed packages, without their devDependencies');
	writeFileSync(join(consumer, 'imports.mjs'), IMPORT_CHECK);
	process.stdout.write(run('node', ['imports.mjs', ...specifiers], consumer));
	for (const grammar of grammars) {
		const source = SAMPLE_SOURCE[grammar];
		if (source === undefined) throw new Error(`no sample source for grammar '${grammar}'`);
		process.stdout.write(run('node', ['smoke.mjs', grammar, source], consumer));
	}
} finally {
	rmSync(root, { recursive: true, force: true });
	for (const dir of assembled) rmSync(dir, { recursive: true, force: true });
}
