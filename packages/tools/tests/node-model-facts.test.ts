import { afterEach, describe, expect, it, vi } from 'vitest';
import * as fs from 'node:fs';
import { loadBuilders, loadDelimiterSpellings, loadNodeModel, loadReparseHosts } from '../src/validate/common.ts';

vi.mock('node:fs', async (original) => {
	const real = await original<typeof fs>();
	return { ...real, readFileSync: vi.fn(real.readFileSync) };
});

const GRAMMARS = ['go', 'java', 'python', 'rust', 'typescript', 'csharp', 'regex', 'scm'] as const;

function withoutNodeModel(): void {
	const read = vi.mocked(fs.readFileSync);
	const real = read.getMockImplementation()!;
	read.mockImplementation(((path: fs.PathOrFileDescriptor, options?: never) => {
		if (String(path).endsWith('node-model.json5')) throw new Error('ENOENT');
		return real(path, options);
	}) as typeof fs.readFileSync);
}

describe('the facts the tools read from the node model', () => {
	afterEach(() => {
		vi.mocked(fs.readFileSync).mockRestore();
	});

	it.each(GRAMMARS)('%s: name every builder that factories/raw.ts exports', async (grammar) => {
		const raw = (await import(`../../${grammar}/src/factories/raw.ts`)) as Readonly<Record<string, unknown>>;
		const named = new Set(Object.values((await loadNodeModel(grammar)).rawFactoryNames));
		const builders = Object.keys(raw).filter((name) => /^build[A-Z0-9]/.test(name) && !name.endsWith('_unguarded'));
		expect(builders.length).toBeGreaterThan(0);
		expect(builders.filter((name) => !named.has(name))).toEqual([]);
	});

	it.each([
		['builders', loadBuilders],
		['reparse hosts', loadReparseHosts],
		['delimiter spellings', loadDelimiterSpellings]
	] as const)('are not taken for empty when the model is missing: %s', async (_name, load) => {
		withoutNodeModel();
		await expect(load('scm')).rejects.toThrow("grammar 'scm' has no node model");
	});
});
