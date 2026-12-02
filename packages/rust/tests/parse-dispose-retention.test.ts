import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('a synchronous loop of parse, read and dispose', () => {
	it('keeps no heap from round to round, in either storage', () => {
		const fixture = fileURLToPath(new URL('../../common/tests/fixtures/parse-dispose-retention.mts', import.meta.url));
		const out = execFileSync(process.execPath, ['--expose-gc', '--import', 'tsx', fixture], {
			cwd: fileURLToPath(new URL('..', import.meta.url)),
			encoding: 'utf8',
			env: { ...process.env, SITTIR_BACKEND: 'native' }
		});
		const kept = JSON.parse(out.trim().split('\n').at(-1) ?? '') as Record<string, number>;
		expect(Object.entries(kept).filter(([, mb]) => mb >= 5)).toEqual([]);
	}, 120_000);
});
