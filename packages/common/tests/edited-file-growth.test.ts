import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

it('what an edited file holds grows with the file, in either storage', () => {
	const out = execFileSync(process.execPath, ['--expose-gc', '--import', 'tsx', fileURLToPath(new URL('./fixtures/edited-file-growth.mts', import.meta.url))], {
		cwd: fileURLToPath(new URL('..', import.meta.url)),
		encoding: 'utf8',
		env: { ...process.env, SMTREE_BACKEND: 'native' }
	});
	const report = JSON.parse(out.trim().split('\n').at(-1) ?? '') as Readonly<Record<string, Readonly<Record<string, readonly [number, number]>>>>;
	expect(Object.keys(report)).toEqual(['object', 'arena']);
	for (const [storage, programs] of Object.entries(report)) {
		for (const [program, [small, large]] of Object.entries(programs)) {
			expect(small, `${storage}: ${program}`).toBeGreaterThan(0);
			expect(large / small, `${storage}: ${program}: ${small} and ${large} bytes for four times the functions`).toBeLessThan(5);
		}
	}
}, 180_000);
