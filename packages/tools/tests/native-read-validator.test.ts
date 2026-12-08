import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { afterEach, expect, it, vi } from 'vitest';
import { createEngine } from '@sittir/common';
import type { NativeModuleLike } from '@sittir/common/engine';
import type { TreeHandle } from '@sittir/common/utils';
import { bucketFingerprint, type ValidationStorageRun } from '../src/profile/validation-storage.ts';
import { languageByName } from '../src/languages.ts';

const native = createRequire(import.meta.url)('../../scm/native/index.cjs') as Required<NativeModuleLike>;

afterEach(() => vi.restoreAllMocks());

it('parses a diagnostic tree without reading it, and keeps its root error stamp and cached identity', async () => {
	const read = vi.spyOn(native, 'read');
	const engine = await createEngine(await languageByName('scm'), { nodeStorage: 'object' });
	try {
		const tree = engine.diagnostics.parseTree('(identifier)') as TreeHandle;
		expect(read).not.toHaveBeenCalled();
		const root = tree.read!(0) as { $errors: readonly unknown[] };
		expect(root.$errors).toEqual([]);
		expect(tree.read!(0)).toBe(root);
		expect(read).toHaveBeenCalledTimes(1);
	} finally {
		engine.dispose();
	}
});

it('reads each diagnostic root at its own depth, keeping each tree, error stamp and cached identity', async () => {
	const read = vi.spyOn(native, 'read');
	const engine = await createEngine(await languageByName('scm'), { nodeStorage: 'object' });
	try {
		const first = engine.diagnostics.parseAndRead('(identifier)', { depth: 1 });
		const second = engine.diagnostics.parseAndRead('(identifier) @name', { depth: Infinity });
		const firstTree = first.tree as TreeHandle;
		const secondTree = second.tree as TreeHandle;
		expect(firstTree.id).not.toBe(secondTree.id);
		expect(read).toHaveBeenNthCalledWith(1, firstTree.id, 0, 1);
		expect(read).toHaveBeenNthCalledWith(2, secondTree.id, 0, Infinity);
		expect(first.root.$errors).toEqual([]);
		expect(second.root.$errors).toEqual([]);
		expect(firstTree.read!(0, 1)).toBe(first.root);
		expect(secondTree.read!(0, Infinity)).toBe(second.root);
		expect(read).toHaveBeenCalledTimes(2);
	} finally {
		engine.dispose();
	}
});

const SAMPLER = fileURLToPath(new URL('../dist/profile/validation-storage-worker.js', import.meta.url));

const sampled = (grammar: string, storage: 'object' | 'arena'): ValidationStorageRun =>
	JSON.parse(
		execFileSync(process.execPath, ['--expose-gc', SAMPLER, JSON.stringify({ grammar, storage, warmup: 0, iterations: 1 })], {
			encoding: 'utf8',
			maxBuffer: 64 * 2 ** 20,
			env: { ...process.env, NODE_ENV: 'production' }
		})
	) as ValidationStorageRun;

it.each(['python', 'regex', 'rust', 'scm', 'typescript'])(
	'%s deep arena validation covers the same typed candidates and outcomes as objects',
	(grammar) => {
		const [object, arena] = (['object', 'arena'] as const).map((storage) => sampled(grammar, storage));
		expect(arena!.corpus).toEqual(object!.corpus);
		expect(arena!.buckets.map(bucketFingerprint)).toEqual(object!.buckets.map(bucketFingerprint));
	},
	330_000
);
