import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';

export const PINNED_TYPES_TSCONFIG = join('packages', 'codegen', 'tsconfig.pinned-types.json');

const EMITTER_PACKAGE = join('packages', 'codegen');

export const MODEL_PACKAGE = '@sittir/model';

export const EMITTER_INPUTS = [join('packages', 'types', 'src', 'portable-build.ts'), join('packages', 'common', 'src', 'multiplicity.ts')];

const MODULE_REFERENCE = /^\s*(?:import\b|export\b[^\n;]*\bfrom\b|\/\/\/\s*<reference\b)/m;

export interface PinnedTypeEscape {
	readonly file: string;
	readonly reason: string;
}

export interface PinnedTypeScope {
	readonly cwd: string;
	readonly checkout: string;
	readonly pinned: string;
}

const RELATIVE_IMPORT = /^Imported via (['"])\.\.?\//;

const LOCAL_REASONS = [/^Matched by include pattern /, RELATIVE_IMPORT];

const MODEL_REASONS = [RELATIVE_IMPORT, new RegExp(`^Imported via (['"])${MODEL_PACKAGE}/`)];

const IMPORTER = /\bfrom file (['"])(.+?)\1/;

const real = (path: string): string => (existsSync(path) ? realpathSync(path) : path);

const within = (dir: string, path: string): boolean => {
	const rel = relative(dir, path);
	return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
};

interface PackageOwner {
	readonly name: string;
	readonly dir: string;
}

function packageOwner(): (file: string) => PackageOwner | undefined {
	const owners = new Map<string, PackageOwner | undefined>();
	const ownerOf = (dir: string): PackageOwner | undefined => {
		if (owners.has(dir)) return owners.get(dir);
		const manifest = join(dir, 'package.json');
		const name = existsSync(manifest) ? (JSON.parse(readFileSync(manifest, 'utf8')) as { readonly name?: string }).name : undefined;
		const owner = name !== undefined ? { name, dir } : dirname(dir) === dir ? undefined : ownerOf(dirname(dir));
		owners.set(dir, owner);
		return owner;
	};
	return (file) => ownerOf(dirname(file));
}

export function pinnedTypeEscapes(explained: string, { cwd, checkout, pinned }: PinnedTypeScope): PinnedTypeEscape[] {
	const [emitter, pin] = [join(real(checkout), EMITTER_PACKAGE), real(pinned)];
	const inputs = new Set(EMITTER_INPUTS.map((input) => join(real(checkout), input)));
	const standsAlone = (file: string): boolean => existsSync(file) && !MODULE_REFERENCE.test(readFileSync(file, 'utf8'));
	const ownerOf = packageOwner();
	const unpinned = (file: string): boolean => (ownerOf(file)?.name.startsWith('@sittir/') ?? false) && !within(pin, file);
	const importedByPin = (reason: string): boolean => {
		const importer = IMPORTER.exec(reason)?.[2];
		return importer !== undefined && within(pin, real(resolve(cwd, importer)));
	};
	const matches = (patterns: readonly RegExp[], reason: string): boolean => patterns.some((pattern) => pattern.test(reason));
	const local = (file: string, reason: string): boolean => {
		if (inputs.has(file) && standsAlone(file) && !importedByPin(reason)) return true;
		const owner = ownerOf(file);
		return (owner?.dir === emitter && matches(LOCAL_REASONS, reason)) || (owner?.name === MODEL_PACKAGE && matches(MODEL_REASONS, reason) && !importedByPin(reason));
	};
	const escapes = new Map<string, PinnedTypeEscape>();
	let file: string | undefined;
	for (const line of explained.split('\n')) {
		if (!/^\s/.test(line)) {
			file = line.trim() === '' ? undefined : real(resolve(cwd, line.trim()));
			continue;
		}
		const reason = line.trim();
		if (file === undefined || escapes.has(file) || reason.startsWith('File ') || !unpinned(file) || local(file, reason)) continue;
		escapes.set(file, { file, reason: inputs.has(file) ? `${reason}; the emitter's input declarations are admitted only while the file imports nothing` : reason });
	}
	return [...escapes.values()];
}

export function explainFiles(config: string, cwd: string): string {
	const { stdout, stderr, error } = spawnSync('pnpm', ['exec', 'tsc', '-p', config, '--noEmit', '--noCheck', '--explainFiles'], { cwd, encoding: 'utf8', maxBuffer: 1 << 28 });
	if (error !== undefined) throw error;
	if (stdout.trim() === '') throw new Error(`tsc listed no files for ${config}: ${stderr}`);
	return stdout;
}
