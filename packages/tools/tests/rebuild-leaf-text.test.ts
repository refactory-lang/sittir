import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { grammarModulePath } from '../src/grammar-internals.ts';
import { disposeNativeEngines } from '../src/validate/common.ts';

afterAll(disposeNativeEngines);

const mocked: string[] = [];

afterEach(async () => {
	await (await import('../src/validate/common.ts')).disposeNativeEngines();
	for (const path of mocked.splice(0)) vi.doUnmock(path);
	vi.resetModules();
});

describe('a fold with no builder fails the row', () => {
	it("fails go's pointer copy, whose fold is shown under its own name, instead of skipping it", async () => {
		const path = grammarModulePath('go', 'factories/raw.ts');
		if (path === undefined) throw new Error('go has no factories/raw.ts');
		mocked.push(path);
		vi.doMock(path, async (importOriginal) => {
			const actual = await importOriginal<{ _factoryMap: Record<string, unknown> }>();
			const { pointer_type: _removed, ...rest } = actual._factoryMap;
			return { ...actual, _factoryMap: rest };
		});
		vi.resetModules();
		const { validateFactoryStorage } = await import('../src/validate/factory-storage.ts');
		const result = await validateFactoryStorage('go');
		expect(result.skips.filter((skip) => skip.kind === 'pointer_type')).toEqual([]);
		expect(result.errors.some((error) => error.message === 'rebuild: pointer_type has no builder')).toBe(true);
	}, 120000);
});

describe('a rebuild that changes the text under a kind fails the row', () => {
	it('names the kind, the text read and the text rebuilt', async () => {
		const path = grammarModulePath('regex', 'factories/raw.ts');
		if (path === undefined) throw new Error('regex has no factories/raw.ts');
		mocked.push(path);
		vi.doMock(path, async (importOriginal) => {
			const actual = await importOriginal<{ _factoryMap: Record<string, (...args: unknown[]) => unknown> }>();
			const original = actual._factoryMap['decimal_digits']!;
			return {
				...actual,
				_factoryMap: { ...actual._factoryMap, decimal_digits: (input: unknown, ...rest: unknown[]) => original(typeof input === 'string' ? `${input}9` : input, ...rest) }
			};
		});
		vi.resetModules();
		const { validateFactoryStorage } = await import('../src/validate/factory-storage.ts');
		const result = await validateFactoryStorage('regex');
		const rows = result.errors.filter((error) => error.message.startsWith('rebuild: leaf text of decimal_digits'));
		expect(rows.length).toBeGreaterThan(0);
		expect(rows[0]!.message).toMatch(/^rebuild: leaf text of decimal_digits: read \[("\d+",?)+\], rebuilt \[("\d+9",?)+\]$/);
		expect(result.fail).toBeGreaterThan(0);
	}, 120000);
});
