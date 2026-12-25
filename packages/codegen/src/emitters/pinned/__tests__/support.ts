import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { REPO_ROOT } from '../../../grammars.ts';
import type { PortableSlotRoute } from '@sittir/model/portable-table';
import type { EmitInputs, EmitModule, EmitOutput } from '../../inputs/index.ts';

const RESULT = 'EMITTED ';
const LIMIT_MS = 120_000;
const WAITING_REPORT_MS = 100_000;

export const PINNED_EMITTERS = join(REPO_ROOT, 'packages/codegen/src/emitters/pinned/index.ts');

export function runThroughPin(source: string): EmitOutput {
	const dir = mkdtempSync(join(tmpdir(), 'sittir-emit-'));
	try {
		const probe = join(dir, 'probe.mts');
		writeFileSync(probe, source);
		const { stdout, stderr, error, signal } = spawnSync('pnpm', ['exec', 'tsx', probe], {
			cwd: REPO_ROOT,
			env: { ...process.env, TSX_TSCONFIG_PATH: join(REPO_ROOT, 'packages/codegen/tsconfig.pinned.json') },
			encoding: 'utf8',
			maxBuffer: 1 << 28,
			timeout: LIMIT_MS
		});
		if (error !== undefined || signal !== null) process.stderr.write(`the emit probe was stopped (${error?.message ?? signal}):\n${stderr}`);
		const line = stdout.split('\n').find((at) => at.startsWith(RESULT));
		if (line === undefined) throw new Error(`the emit probe printed no result:\n${stdout}${stderr}`);
		return JSON.parse(line.slice(RESULT.length)) as EmitOutput;
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

export const emitProbe = (module: EmitModule, input: unknown, setup = ''): string => `
const step = (name) => process.stderr.write('emit probe: ' + name + ' at ' + Math.round(process.uptime() * 1000) + ' ms\\n');
setTimeout(() => step('still waiting on ' + process.getActiveResourcesInfo().join(', ')), ${WAITING_REPORT_MS}).unref();
step('started');
const { emitInProcess, EMITTERS } = await import(${JSON.stringify(PINNED_EMITTERS)});
step('emitter imported');
${setup}
const output = await emitInProcess(${JSON.stringify({ module, file: `packages/probe/${module}`, input })});
step('emitted');
process.stdout.write(${JSON.stringify(RESULT)} + JSON.stringify(output) + '\\n', () => process.exit(0));
`;

export const emitThroughPin = <M extends EmitModule>(module: M, input: EmitInputs[M]): EmitOutput => runThroughPin(emitProbe(module, input));

type ProjectionInput = EmitInputs['src/portable/project.ts'];

export const readArm = (kind: number, slots: readonly PortableSlotRoute[]): ProjectionInput['arms'][number] => ({
	path: 'file',
	kind,
	arm: { kind, builder: 'holder', when: [], slots, presets: [], modifiers: {} },
	readable: [],
	modifiers: {},
	facts: [],
	textBuilt: false,
	heldSlots: [],
	tested: { base: [], byModifier: {}, others: [] }
});

export const projectThroughPin = (input: Pick<ProjectionInput, 'root' | 'arms' | 'querySlots'> & Partial<ProjectionInput>): EmitOutput =>
	emitThroughPin('src/portable/project.ts', {
		grammar: 'python',
		kindNames: {},
		imports: { values: '@sittir/common/portable/utils', natives: '../wrap.js' },
		containers: [],
		hoisted: {},
		fixedText: {},
		tokens: {},
		readOnly: {},
		meaning: {},
		folds: {},
		slots: {},
		contentTokens: {},
		admitsOnlyWhitespace: [],
		entries: {},
		...input
	});
