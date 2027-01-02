import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { afterEach, expect, it, vi } from 'vitest';
import { createEngine } from '@semmetree/common';
import type { NativeModuleLike } from '@semmetree/common/engine';
import type { TreeHandle } from '@semmetree/common/utils';
import { bucketFingerprint, type ValidationStorageRun } from '../src/profile/validation-storage.ts';
import { languageByName } from '../src/languages.ts';

const native = createRequire(import.meta.url)('../../scm/native/index.cjs') as Required<NativeModuleLike>;

afterEach(() => vi.restoreAllMocks());

it('parses a diagnostic tree without reading it, and stamps its errors on each read of its root', async () => {
	const read = vi.spyOn(native, 'read');
	const engine = await createEngine(await languageByName('scm'), { nodeStorage: 'object' });
	try {
		const tree = engine.diagnostics.parseTree('(identifier)') as TreeHandle;
		expect(read).not.toHaveBeenCalled();
		const root = tree.read!(0) as { $errors: readonly unknown[] };
		expect(root.$errors).toEqual([]);
		expect(read).toHaveBeenCalledTimes(1);
		expect(tree.read!(0)).toEqual(root);
	} finally {
		engine.dispose();
	}
});

it('reads each diagnostic root at its own depth, keeping each tree and error stamp', async () => {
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
		expect(read).toHaveBeenCalledTimes(2);
	} finally {
		engine.dispose();
	}
});

const SAMPLER = fileURLToPath(new URL('../dist/profile/validation-storage-worker.js', import.meta.url));

// The renders that differ between the storages, by bucket, corpus entry, kind
// and range. Each is a bare quote in a rust token tree: object storage writes a
// space after it from its templates, which rustc rejects, and arena writes it
// tight. This list may only get shorter.
const APART: Readonly<Record<string, readonly string[]>> = {
	rust: [
		'read-render-parse | Attribute macros | source_file 0:116',
		'read-render-parse | Attribute macros | expression_statement 45:115',
		'read-render-parse | Attribute macros | expression_statement_terminated 45:115',
		'read-render-parse | Attribute macros | call_expression 45:114',
		'read-render-parse | Attribute macros | arguments 48:114',
		'read-render-parse | Attribute macros | arguments_elements 49:113',
		'read-render-parse | Attribute macros | argument 49:113',
		'read-render-parse | Attribute macros | attribute_item 49:111',
		'read-render-parse | Attribute macros | attribute 51:110',
		'read-render-parse | Attribute macros | attribute_input 54:110',
		'read-render-parse | Attribute macros | delim_token_tree_paren 54:110',
		'read-render-parse | Macro invocation - arbitrary tokens | source_file 0:194',
		'read-render-parse | Macro invocation - arbitrary tokens | macro_invocation 87:100',
		'read-render-parse | Macro invocation - arbitrary tokens | delim_token_tree_paren 89:100'
	]
};

const sampled = (grammar: string, storage: 'object' | 'arena'): ValidationStorageRun =>
	JSON.parse(
		execFileSync(process.execPath, ['--expose-gc', SAMPLER, JSON.stringify({ grammar, storage, warmup: 0, iterations: 1, listRenders: true })], {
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
		const apart = object!.renders!.flatMap((line, at) => (arena!.renders![at] === line ? [] : [line.split('\t')[0]!]));
		expect(arena!.renders!.length).toBe(object!.renders!.length);
		expect(apart).toEqual(APART[grammar] ?? []);
		const compared = (row: ValidationStorageRun['buckets'][number]): string =>
			bucketFingerprint(apart.length === 0 ? row : { ...row, render: { ...row.render, bytes: 0, sha256: '' } });
		expect(arena!.buckets.map(compared)).toEqual(object!.buckets.map(compared));
	},
	330_000
);
