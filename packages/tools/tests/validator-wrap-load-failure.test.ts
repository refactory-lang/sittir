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

async function withoutWrapNode(): Promise<void> {
	const path = grammarModulePath('regex', 'records/views.ts');
	if (path === undefined) throw new Error('regex has no records/views.ts');
	mocked.push(path);
	vi.doMock(path, async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), viewNode: undefined }));
	vi.resetModules();
}

describe('a validator whose wrap module cannot load reports the run failed', () => {
	it('read-render-parse', async () => {
		await withoutWrapNode();
		const { validateReadRenderParse } = await import('../src/validate/read-render-parse.ts');
		const result = await validateReadRenderParse('regex', { backend: 'native' });
		expect(result.fail).toBeGreaterThan(0);
		expect(result.errors.some((error) => error.message.includes("no export 'viewNode'"))).toBe(true);
	}, 60000);

	it('factory storage', async () => {
		await withoutWrapNode();
		const { validateFactoryStorage } = await import('../src/validate/factory-storage.ts');
		const result = await validateFactoryStorage('regex');
		expect(result.fail).toBeGreaterThan(0);
		expect(result.errors.some((error) => error.message.includes("no export 'viewNode'"))).toBe(true);
	}, 60000);

	it('from', async () => {
		await withoutWrapNode();
		const { validateFrom } = await import('../src/validate/from.ts');
		const result = await validateFrom('regex');
		expect(result.fail).toBeGreaterThan(0);
		expect(result.errors.some((error) => error.message.includes("no export 'viewNode'"))).toBe(true);
	}, 60000);
});
