// Usage: node fetch-corpora.mts <out-dir> [<grammar>]
//        node fetch-corpora.mts --grammars '<grammar> ...'
// Fetches each repository corpora.json pins (or only the one <grammar>'s corpus
// comes from), at its pinned commit, into a bare repository under <out-dir> and
// writes the corpus out of its objects: every tracked regular file with one of
// the pin's extensions, outside node_modules, that ends in none of the pin's
// excluded suffixes. A corpus over CAP bytes keeps every k-th of those files in
// path order, k the least that brings it under. A file that is not UTF-8, or
// whose path differs only in case from an earlier one, is left out and
// recorded. Nothing is checked out, installed, built or run from a repository;
// a path that is absolute, climbs out of the corpus or is not a regular file is
// never written. Writes <out-dir>/<name>/<path> for each file and
// <out-dir>/<name>.json (the pin, the stride, the license file at the pin,
// every file's path, bytes and sha256, and what was skipped), then removes the
// bare repository. A pin with derivedFrom is derived from another corpus, not
// fetched. --grammars prints the named grammars, or every pinned one when none
// is named, as a GitHub Actions output: grammars=<JSON array>.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const CAP = 25_000_000;
const LICENSES = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'COPYING'];
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

export interface Pin {
	readonly name: string;
	readonly grammar: string;
	readonly url: string;
	readonly commit: string;
	readonly extensions: readonly string[];
	readonly exclude: readonly string[];
	readonly derivedFrom?: string;
}

interface Entry {
	readonly path: string;
	readonly sha: string;
	readonly size: number;
}

export const kept = (file: string, extensions: readonly string[], exclude: readonly string[]): boolean => {
	const parts = file.split('/');
	return (
		extensions.some((suffix) => file.endsWith(suffix)) &&
		!exclude.some((suffix) => file.endsWith(suffix)) &&
		!parts.includes('node_modules') &&
		!parts.includes('..') &&
		!file.startsWith('/')
	);
};

export function stride(sizes: readonly number[], cap: number): number {
	let k = 1;
	while (k < sizes.length && sizes.reduce((total, size, i) => (i % k === 0 ? total + size : total), 0) > cap) k++;
	return k;
}

type Selectable = Pick<Pin, 'name' | 'grammar' | 'derivedFrom'>;

export function pinsFor<P extends Selectable>(pins: readonly P[], grammar: string | undefined): P[] {
	const wanted = pins.filter((pin) => grammar === undefined || pin.grammar === grammar);
	const sources = new Set(wanted.flatMap((pin) => pin.derivedFrom ?? []));
	return pins.filter((pin) => pin.derivedFrom === undefined && (wanted.includes(pin) || sources.has(pin.name)));
}

export function selected(pins: readonly Selectable[], names: string): string[] {
	const pinned = pins.map((pin) => pin.grammar);
	const chosen = names.split(/\s+/).filter(Boolean);
	const unknown = chosen.filter((name) => !pinned.includes(name));
	if (unknown.length) throw new Error(`no corpus is pinned for: ${unknown.join(', ')}`);
	return chosen.length ? chosen : pinned;
}

export const licenseFile = (root: ReadonlySet<string>): string | null =>
	LICENSES.flatMap((wanted) => [...root].sort().filter((name) => name.toLowerCase() === wanted.toLowerCase()))[0] ?? null;

const isUtf8 = (data: Uint8Array): boolean => {
	try {
		utf8.decode(data);
		return true;
	} catch {
		return false;
	}
};

export function writeCorpus(corpus: string, blobs: Iterable<readonly [string, Uint8Array]>) {
	const files: { path: string; bytes: number; sha256: string }[] = [];
	const skipped: { path: string; reason: string }[] = [];
	const written = new Map<string, string>();
	for (const [file, data] of blobs) {
		if (!isUtf8(data)) {
			skipped.push({ path: file, reason: 'not UTF-8' });
			continue;
		}
		const folded = file.toUpperCase().toLowerCase();
		const first = written.get(folded);
		if (first !== undefined) {
			skipped.push({ path: file, reason: `case collision with ${first}` });
			continue;
		}
		written.set(folded, file);
		const target = path.resolve(corpus, ...file.split('/'));
		assert(target.startsWith(path.resolve(corpus) + path.sep), `${file}: outside the corpus`);
		mkdirSync(path.dirname(target), { recursive: true });
		writeFileSync(target, data);
		files.push({ path: file, bytes: data.length, sha256: createHash('sha256').update(data).digest('hex') });
	}
	return { files, skipped };
}

const git = (repo: string, args: readonly string[], input?: string): Buffer =>
	execFileSync('git', ['-C', repo, '-c', 'core.hooksPath=/dev/null', ...args], { input, maxBuffer: 2 ** 30 });

function* readBlobs(bare: string, entries: readonly Entry[]): Generator<[string, Buffer]> {
	const batch = git(bare, ['cat-file', '--batch'], entries.map(({ sha }) => `${sha}\n`).join(''));
	let at = 0;
	for (const { path: file, sha, size } of entries) {
		const headerEnd = batch.indexOf('\n', at);
		assert.equal(batch.toString('utf8', at, headerEnd), `${sha} blob ${size}`, `${file}: unexpected object`);
		yield [file, batch.subarray(headerEnd + 1, headerEnd + 1 + size)];
		at = headerEnd + 1 + size + 1;
	}
}

function fetchCorpus(pin: Pin, out: string): void {
	const { name, commit } = pin;
	const bare = path.join(out, `${name}.git`);
	const corpus = path.join(out, name);
	rmSync(bare, { recursive: true, force: true });
	rmSync(corpus, { recursive: true, force: true });
	execFileSync('git', ['init', '-q', '--bare', bare]);
	git(bare, ['fetch', '-q', '--depth', '1', '--no-tags', pin.url, commit]);
	const fetched = git(bare, ['rev-parse', 'FETCH_HEAD']).toString().trim();
	assert.equal(fetched, commit, `${name}: fetched ${fetched}, pinned ${commit}`);
	const found: Entry[] = [];
	const root = new Set<string>();
	const tree = git(bare, ['ls-tree', '-r', '-l', '-z', '--full-tree', commit]);
	for (let at = 0; at < tree.length; ) {
		const end = tree.indexOf(0, at);
		const entry = utf8.decode(tree.subarray(at, end));
		at = end + 1;
		const tab = entry.indexOf('\t');
		const [mode, kind, sha, size] = entry.slice(0, tab).split(/ +/) as [string, string, string, string];
		const file = entry.slice(tab + 1);
		if (kind !== 'blob' || (mode !== '100644' && mode !== '100755')) continue;
		if (!file.includes('/')) root.add(file);
		if (kept(file, pin.extensions, pin.exclude)) found.push({ path: file, sha, size: Number(size) });
	}
	found.sort((a, b) => Buffer.compare(Buffer.from(a.path), Buffer.from(b.path)));
	const every = stride(found.map(({ size }) => size), CAP);
	const { files, skipped } = writeCorpus(corpus, readBlobs(bare, found.filter((_, i) => i % every === 0)));
	rmSync(bare, { recursive: true, force: true });
	let rule = `tracked regular ${pin.extensions.join(', ')} files outside node_modules`;
	if (pin.exclude.length) rule += `, except ${pin.exclude.join(', ')} files`;
	if (every > 1) rule += `; every ${every}th in path order, to stay within ${CAP} bytes`;
	const manifest = { ...pin, rule, stride: every, licenseFile: licenseFile(root), files, skipped };
	writeFileSync(path.join(out, `${name}.json`), `${JSON.stringify(manifest, null, 1)}\n`);
	const mib = files.reduce((total, file) => total + file.bytes, 0) / 2 ** 20;
	console.log(`${name} ${commit.slice(0, 12)}: ${files.length} files, ${mib.toFixed(2)} MiB, stride ${every}, ${skipped.length} skipped`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const pins = JSON.parse(readFileSync(new URL('./corpora.json', import.meta.url), 'utf8')) as Pin[];
	const [first, second] = process.argv.slice(2);
	assert(first !== undefined, 'usage: fetch-corpora.mts <out-dir> [<grammar>] | --grammars <names>');
	if (first === '--grammars') console.log(`grammars=${JSON.stringify(selected(pins, second ?? ''))}`);
	else {
		const out = path.resolve(first);
		mkdirSync(out, { recursive: true });
		for (const pin of pinsFor(pins, second)) fetchCorpus(pin, out);
	}
}
