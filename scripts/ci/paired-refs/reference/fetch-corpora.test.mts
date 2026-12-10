import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { kept, licenseFile, pinsFor, selected, stride, writeCorpus } from './fetch-corpora.mts';

const PINS = [
	{ name: 'next.js', grammar: 'typescript' },
	{ name: 'tokio', grammar: 'rust' },
	{ name: 'next.js-regex', grammar: 'regex', derivedFrom: 'next.js' }
];

const written = (blobs: readonly (readonly [string, Uint8Array])[]) => {
	const corpus = mkdtempSync(path.join(os.tmpdir(), 'corpus-'));
	try {
		const result = writeCorpus(corpus, blobs);
		const disk = readdirSync(corpus, { recursive: true, encoding: 'utf8' })
			.filter((file) => statSync(path.join(corpus, file)).isFile())
			.map((file) => [file.split(path.sep).join('/'), readFileSync(path.join(corpus, file), 'utf8')]);
		return { ...result, disk };
	} finally {
		rmSync(corpus, { recursive: true, force: true });
	}
};

test('a file is kept by extension, inside the corpus', () => {
	assert.equal(kept('src/a.rs', ['.rs'], []), true);
	assert.equal(kept('node_modules/x/a.rs', ['.rs'], []), false);
	assert.equal(kept('../a.rs', ['.rs'], []), false);
	assert.equal(kept('/a.rs', ['.rs'], []), false);
	assert.equal(kept('a.d.ts', ['.ts'], ['.d.ts']), false);
});

test('the stride is the least under the cap, and keeps a single file over it', () => {
	assert.equal(stride([10, 10, 10, 10], 25), 2);
	assert.equal(stride([10, 10], 25), 1);
	assert.equal(stride([30], 25), 1);
});

test('a grammar fetches its own pin, and a derived one its source', () => {
	const names = (grammar: string | undefined) => pinsFor(PINS, grammar).map((pin) => pin.name);
	assert.deepEqual(names('rust'), ['tokio']);
	assert.deepEqual(names('regex'), ['next.js']);
	assert.deepEqual(names(undefined), ['next.js', 'tokio']);
});

test('a run names pinned grammars, or takes every one', () => {
	assert.deepEqual(selected(PINS, ''), ['typescript', 'rust', 'regex']);
	assert.deepEqual(selected(PINS, ' regex  rust '), ['regex', 'rust']);
	assert.throws(() => selected(PINS, 'rust cobol'), /no corpus is pinned for: cobol/);
});

test('the license is the first of the known names, in any case', () => {
	assert.equal(licenseFile(new Set(['license.md', 'COPYING', 'a.ts'])), 'license.md');
	assert.equal(licenseFile(new Set(['LICENSE.txt', 'LICENSE'])), 'LICENSE');
	assert.equal(licenseFile(new Set(['a.ts'])), null);
});

test('of two paths that differ only in case, the first is kept', () => {
	const { files, skipped, disk } = written([
		['A/x.cs', Buffer.from('one')],
		['a/x.cs', Buffer.from('two')]
	]);
	assert.deepEqual(files, [{ path: 'A/x.cs', bytes: 3, sha256: createHash('sha256').update('one').digest('hex') }]);
	assert.deepEqual(skipped, [{ path: 'a/x.cs', reason: 'case collision with A/x.cs' }]);
	assert.deepEqual(disk, [['A/x.cs', 'one']]);
});

test('a file that is not UTF-8 is skipped', () => {
	const { files, skipped, disk } = written([['bad.py', Uint8Array.of(0xff, 0xfe)]]);
	assert.deepEqual([files, disk], [[], []]);
	assert.deepEqual(skipped, [{ path: 'bad.py', reason: 'not UTF-8' }]);
});
