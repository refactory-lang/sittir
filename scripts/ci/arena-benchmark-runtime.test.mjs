import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { pack, restore } from './arena-benchmark-runtime.mjs';

test('runtime bundles preserve relative paths and reject a changed runtime or corrupted archive before extraction', () => {
	const directory = mkdtempSync(join(tmpdir(), 'arena-bundle-test-'));
	try {
		const root = join(directory, 'source');
		const output = join(directory, 'bundles');
		const destination = join(directory, 'restored');
		const stamp = { commit: 'revision', platform: 'linux', arch: 'x64', node: 'pinned', rust: 'pinned' };
		mkdirSync(join(root, 'packages/regex/native'), { recursive: true });
		mkdirSync(join(root, 'node_modules/.cache/semmetree/native-build'), { recursive: true });
		writeFileSync(join(root, 'packages/regex/native/addon.node'), 'binary');
		writeFileSync(join(root, 'node_modules/.cache/semmetree/native-build/stamp.json'), 'stamp');
		pack({
			root,
			directory: output,
			label: 'native-regex',
			paths: ['packages/regex/native', 'node_modules/.cache/semmetree/native-build'],
			stamp
		});
		restore({ root: destination, directory: output, required: ['native-regex'], stamp });
		assert.equal(readFileSync(join(destination, 'packages/regex/native/addon.node'), 'utf8'), 'binary');
		assert.equal(
			readFileSync(join(destination, 'node_modules/.cache/semmetree/native-build/stamp.json'), 'utf8'),
			'stamp'
		);
		assert.throws(
			() => restore({ root: destination, directory: output, required: ['typescript'], stamp }),
			/missing runtime bundle/
		);
		for (const field of ['commit', 'platform', 'arch', 'node', 'rust'])
			assert.throws(
				() => restore({ root: destination, directory: output, stamp: { ...stamp, [field]: 'changed' } }),
				/runtime identity/
			);
		writeFileSync(join(output, 'native-regex.tar.gz'), 'corrupted');
		assert.throws(() => restore({ root: destination, directory: output, stamp }), /checksum/);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
});

test('restored outputs carry the time they were restored, so they are not older than the checkout that receives them', () => {
	const directory = mkdtempSync(join(tmpdir(), 'arena-bundle-test-'));
	try {
		const root = join(directory, 'source');
		const output = join(directory, 'bundles');
		const destination = join(directory, 'restored');
		const stamp = { commit: 'revision', platform: 'linux', arch: 'x64', node: 'pinned', rust: 'pinned' };
		mkdirSync(join(root, 'packages/types/build'), { recursive: true });
		writeFileSync(join(root, 'packages/types/build/index.d.ts'), 'export {};');
		const built = new Date('2020-01-01T00:00:00Z');
		utimesSync(join(root, 'packages/types/build/index.d.ts'), built, built);
		pack({ root, directory: output, label: 'typescript', paths: ['packages/types/build'], stamp });
		const checkout = Date.now();
		restore({ root: destination, directory: output, required: ['typescript'], stamp });
		assert(statSync(join(destination, 'packages/types/build/index.d.ts')).mtimeMs >= checkout - 1000);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
});

test('every restored output carries one restore time, so no package looks older than a dependency restored after it', () => {
	const directory = mkdtempSync(join(tmpdir(), 'arena-bundle-test-'));
	try {
		const root = join(directory, 'source');
		const output = join(directory, 'bundles');
		const destination = join(directory, 'restored');
		const stamp = { label: 'compiled' };
		const packages = Array.from({ length: 24 }, (_, at) => `packages/p${String(at).padStart(2, '0')}`);
		for (const path of packages) {
			mkdirSync(join(root, path, 'dist'), { recursive: true });
			writeFileSync(join(root, path, 'dist/index.d.ts'), 'export {};');
			writeFileSync(join(root, path, 'tsconfig.build.tsbuildinfo'), '{}');
		}
		pack({ root, directory: output, label: 'compiled', paths: packages, stamp });
		restore({ root: destination, directory: output, required: ['compiled'], stamp });
		const times = new Set(
			packages.flatMap((path) => ['dist', 'dist/index.d.ts', 'tsconfig.build.tsbuildinfo'].map((file) => statSync(join(destination, path, file)).mtimeMs))
		);
		assert.equal(times.size, 1);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
});

test('a bundle restores however long its file list is', () => {
	const directory = mkdtempSync(join(tmpdir(), 'arena-bundle-test-'));
	try {
		const root = join(directory, 'source');
		const output = join(directory, 'bundles');
		const destination = join(directory, 'restored');
		const stamp = { commit: 'revision' };
		const name = (i) => `${'n'.repeat(230)}${i}`;
		mkdirSync(join(root, 'dist'), { recursive: true });
		for (let i = 0; i < 5000; i++) writeFileSync(join(root, 'dist', name(i)), '');
		pack({ root, directory: output, label: 'compiled', paths: ['dist'], stamp });
		restore({ root: destination, directory: output, required: ['compiled'], stamp });
		assert.equal(statSync(join(destination, 'dist', name(4999))).isFile(), true);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
});
