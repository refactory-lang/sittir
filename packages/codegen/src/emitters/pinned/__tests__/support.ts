import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { REPO_ROOT } from '../../../grammars.ts';
import type { EmitInputs, EmitModule, EmitOutput } from '../../inputs/index.ts';

const RESULT = 'EMITTED ';

export const PINNED_EMITTERS = join(REPO_ROOT, 'packages/codegen/src/emitters/pinned/index.ts');

export function runThroughPin(source: string): EmitOutput {
	const dir = mkdtempSync(join(tmpdir(), 'sittir-emit-'));
	try {
		const probe = join(dir, 'probe.mts');
		writeFileSync(probe, source);
		const { stdout, stderr } = spawnSync('pnpm', ['exec', 'tsx', probe], {
			cwd: REPO_ROOT,
			env: { ...process.env, TSX_TSCONFIG_PATH: join(REPO_ROOT, 'packages/codegen/tsconfig.pinned.json') },
			encoding: 'utf8',
			maxBuffer: 1 << 28,
			timeout: 120_000
		});
		const line = stdout.split('\n').find((at) => at.startsWith(RESULT));
		if (line === undefined) throw new Error(`the emit probe printed no result:\n${stdout}${stderr}`);
		return JSON.parse(line.slice(RESULT.length)) as EmitOutput;
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

export const emitProbe = (module: EmitModule, input: unknown, setup = ''): string => `
import { emitInProcess, EMITTERS } from ${JSON.stringify(PINNED_EMITTERS)};
${setup}
const output = await emitInProcess(${JSON.stringify({ module, file: `packages/probe/${module}`, input })});
process.stdout.write(${JSON.stringify(RESULT)} + JSON.stringify(output) + '\\n', () => process.exit(0));
`;

export const emitThroughPin = <M extends EmitModule>(module: M, input: EmitInputs[M]): EmitOutput => runThroughPin(emitProbe(module, input));
