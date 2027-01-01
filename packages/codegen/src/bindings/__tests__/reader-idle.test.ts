import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { bootstrapDir, isBootstrapped } from '../../bootstrap/bootstrap.ts';
import { REPO_ROOT } from '../../grammars.ts';

const READ = fileURLToPath(new URL('../read.ts', import.meta.url));

const probe = (id: number): string => `
import { emitModule } from ${JSON.stringify(READ)};
const input = { members: [{ member: 'ERROR', id: 65535 }, { member: 'Unstored', id: ${id} }], errorMember: 'ERROR' };
const read = (name) => emitModule(name, { module: 'src/kinds.ts', input });
await Promise.all([read('idle-probe-first'), read('idle-probe-second')]);
await new Promise((resolve) => setTimeout(resolve, 50));
const { text } = await read('idle-probe-later');
console.log(text.includes('Unstored'));
`;

it.skipIf(!isBootstrapped(bootstrapDir()))(
	'answers reads that wait together, then a later one, and holds the process open for none of them once idle',
	{ timeout: 60_000 },
	() => {
		const dir = mkdtempSync(join(tmpdir(), 'semmetree-reader-idle-'));
		try {
			const file = join(dir, 'probe.mts');
			writeFileSync(file, probe(Date.now() % 60_000));
			const { status, signal, stdout, stderr } = spawnSync(process.execPath, ['--import', 'tsx', file], {
				cwd: REPO_ROOT,
				encoding: 'utf8',
				timeout: 30_000
			});
			expect({ status, signal, stdout: stdout.trim() }, stderr).toEqual({ status: 0, signal: null, stdout: 'true' });
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	}
);
