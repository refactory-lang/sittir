import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

it('nothing a draft callback keeps holds its engine once the callback has ended, in either storage', () => {
	const fixture = fileURLToPath(new URL('./fixtures/draft-retention.mts', import.meta.url));
	const out = execFileSync(process.execPath, ['--expose-gc', '--import', 'tsx', fixture], {
		cwd: fileURLToPath(new URL('..', import.meta.url)),
		encoding: 'utf8',
		env: { ...process.env, SITTIR_BACKEND: 'native' }
	});
	const { engines, counted } = JSON.parse(out.trim().split('\n').at(-1) ?? '') as { readonly engines: number; readonly counted: Readonly<Record<string, Readonly<Record<string, number>>>> };
	expect(Object.keys(counted)).toEqual(['object', 'arena']);
	for (const [storage, kept] of Object.entries(counted)) {
		const { 'an ordinary builder': control, ...ofCallback } = kept;
		expect(control, storage).toBe(engines);
		expect(Object.entries(ofCallback).filter(([, alive]) => alive > 0), storage).toEqual([]);
	}
}, 120_000);
