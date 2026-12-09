import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildProjects, staleBuilds } from '../built.ts';
import { load, type CodegenSurface } from '../codegen-surface.ts';

export type NodeStorage = 'object' | 'arena';

export type NativeProfile = Parameters<CodegenSurface['nativeBinaryFreshness']['nativeBuildFreshness']>[2];

export interface Version {
	readonly name: string;
	readonly tree: string;
	readonly storage: NodeStorage;
	readonly commit?: string;
}

export interface ReferenceTree {
	readonly tree: string;
	readonly commit: string;
}

export const REFERENCE = 'reference';

export interface BuildPath {
	readonly profile: NativeProfile;
	readonly keptUnstrippedCopy: boolean;
	readonly config: Readonly<Record<string, string>>;
}

export interface TreeFingerprint {
	readonly commit: string;
	readonly sections: Readonly<Record<'runtimeSource' | 'compiledRuntime' | 'nativeAndWasm', { readonly sha256: string; readonly files: number }>>;
	readonly workingTreeDiffSha256: string;
}

export interface GateChecks {
	readonly staleBuilds: (tree: string) => readonly string[];
	readonly freshness: (tree: string, grammar: string, profile: NativeProfile) => { readonly fresh: boolean; readonly reason: string };
	readonly onePath: (trees: readonly { readonly name: string; readonly dir: string }[]) => BuildPath;
}

export const HARNESS_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

export const harnessScript = (path: string): string => resolve(HARNESS_ROOT, path);

export function parseVersion(spec: string, reference?: () => ReferenceTree): Version {
	const at = spec.indexOf('=');
	const [tree, storage = 'object', ...rest] = at > 0 ? spec.slice(at + 1).split('@') : [];
	if (!tree || rest.length || (storage !== 'object' && storage !== 'arena'))
		throw new Error(`a version is name=<tree>[@object|@arena], not ${spec}`);
	const name = spec.slice(0, at);
	if (tree !== REFERENCE) return { name, tree: resolve(tree), storage };
	if (reference === undefined) throw new Error(`${spec}: no resolver for the ${REFERENCE} tree`);
	const found = reference();
	return { name, tree: found.tree, storage, commit: found.commit };
}

export function distinctTrees(versions: readonly Version[]): Version[] {
	const seen = new Set<string>();
	return versions.filter((version) => !seen.has(version.tree) && seen.add(version.tree));
}

export async function defaultGateChecks(): Promise<GateChecks> {
	const native = await load('nativeBinaryFreshness');
	const { holdOnePath } = (await import(pathToFileURL(harnessScript('scripts/ci/paired-refs/build-path.mjs')).href)) as {
		holdOnePath: GateChecks['onePath'];
	};
	return {
		staleBuilds: (tree) => staleBuilds(buildProjects(tree), tree),
		freshness: (tree, grammar, profile) => native.nativeBuildFreshness(tree, grammar, profile),
		onePath: holdOnePath
	};
}

export async function builtProfile(tree: string, grammar: string): Promise<NativeProfile> {
	const stamp = (await load('nativeBinaryFreshness')).nativeBuildStamp(tree, grammar);
	if (stamp === undefined) throw new Error(`${tree}: ${grammar} has no native build stamp`);
	return stamp.profile;
}

export async function gateVersions(
	versions: readonly Version[],
	grammars: readonly string[],
	profile: NativeProfile,
	checks?: GateChecks
): Promise<BuildPath> {
	const check = checks ?? (await defaultGateChecks());
	const trees = distinctTrees(versions);
	for (const version of trees) {
		const stale = check.staleBuilds(version.tree);
		if (stale.length) throw new Error(`${version.name}: stale TypeScript builds: ${stale.join(', ')}`);
		for (const grammar of grammars) {
			const { fresh, reason } = check.freshness(version.tree, grammar, profile);
			if (!fresh) throw new Error(`${version.name}: ${grammar}: ${reason}`);
		}
	}
	return check.onePath(trees.map((version) => ({ name: version.name, dir: version.tree })));
}

export function fingerprint(tree: string, into: string): TreeFingerprint {
	execFileSync(process.execPath, [harnessScript('scripts/ci/arena-benchmark-report.mjs'), 'capture', into], { cwd: tree, stdio: ['ignore', 'ignore', 'pipe'] });
	return JSON.parse(readFileSync(into, 'utf8')) as TreeFingerprint;
}

export function sameFingerprint(before: string, after: string): void {
	execFileSync(process.execPath, [harnessScript('scripts/ci/arena-benchmark-report.mjs'), 'verify', before, after], { stdio: ['ignore', 'ignore', 'pipe'] });
}
