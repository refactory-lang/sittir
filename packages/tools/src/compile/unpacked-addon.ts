import { randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export interface EmbeddedFile {
	readonly name: string;
	readonly size: number;
	readonly embedded: string;
}

export interface EmbeddedAddon {
	readonly digest: string;
	readonly addon: string;
	readonly files: readonly EmbeddedFile[];
	readonly refusal: string;
}

const OWNER_ONLY = 0o700;
const WRITABLE_BY_OTHERS = 0o022;

export function unpackDir(
	digest: string,
	root: string = tmpdir(),
	uid: number | undefined = process.getuid?.()
): string {
	return join(root, ['semmetree', uid, digest].filter((part) => part !== undefined).join('-'));
}

export function claimDir(dir: string, uid: number | undefined = process.getuid?.()): void {
	mkdirSync(dirname(dir), { recursive: true });
	try {
		mkdirSync(dir, { mode: OWNER_ONLY });
	} catch (error) {
		if (!existsSync(dir)) throw error;
	}
	const found = lstatSync(dir);
	if (!found.isDirectory()) throw new Error(`${dir} is not a directory`);
	if (uid === undefined) return;
	if (found.uid !== uid) throw new Error(`${dir} belongs to another user`);
	if ((found.mode & WRITABLE_BY_OTHERS) !== 0) throw new Error(`${dir} can be written by other users`);
}

const sizeOf = (path: string): number | undefined => statSync(path, { throwIfNoEntry: false })?.size;

export function unpack({ files }: Pick<EmbeddedAddon, 'files'>, dir: string): void {
	claimDir(dir);
	for (const { name, size, embedded } of files) {
		const path = join(dir, name);
		if (sizeOf(path) === size) continue;
		const partial = `${path}.${randomUUID()}`;
		try {
			writeFileSync(partial, readFileSync(embedded), { mode: OWNER_ONLY });
			renameSync(partial, path);
		} catch (error) {
			rmSync(partial, { force: true });
			if (sizeOf(path) !== size) throw error;
		}
	}
}

export function loadEmbedded(embedded: EmbeddedAddon, dir: string = unpackDir(embedded.digest)): unknown {
	const module = { exports: {} };
	try {
		unpack(embedded, dir);
		process.dlopen(module, join(dir, embedded.addon));
	} catch (error) {
		throw new Error(
			`${embedded.refusal}${embedded.addon} did not load from ${dir}: ${error instanceof Error ? error.message : String(error)}`,
			{ cause: error }
		);
	}
	return module.exports;
}
