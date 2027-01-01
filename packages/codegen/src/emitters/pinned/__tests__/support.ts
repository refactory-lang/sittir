import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { onlyPathOf, slotClaimsOf } from '@semmetree/model/portable-unread';
import type { PortableReadTable } from '@semmetree/model/portable-read-table';
import type { QuerySlots } from '@semmetree/types';
import { readableEntries } from '../../../bindings/read-entries.ts';
import { REPO_ROOT } from '../../../grammars.ts';
import type { PortableSlotRoute } from '@semmetree/model/portable-table';
import type { EmitInputs, EmitModule, EmitOutput } from '../../inputs/index.ts';
import type { PathsEmitInput } from '../../inputs/portable-project.ts';

const RESULT = 'EMITTED ';
const LIMIT_MS = 120_000;
const WAITING_REPORT_MS = 100_000;

export const PINNED_EMITTERS = join(REPO_ROOT, 'packages/codegen/src/emitters/pinned/index.ts');

export function runThroughPin(source: string): EmitOutput {
	const dir = mkdtempSync(join(tmpdir(), 'semmetree-emit-'));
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
		imports: { values: '@semmetree/common/portable/utils', natives: '../wrap.js', paths: './paths.js' },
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
		idPaths: {},
		...input
	});

export async function loadEmitted<M extends EmitModule>(module: M, input: EmitInputs[M]): Promise<Readonly<Record<string, unknown>>> {
	const { text, diagnostics } = emitThroughPin(module, input);
	if (text === undefined) throw new Error(`${module} is not emitted: ${JSON.stringify(diagnostics)}`);
	const cache = join(REPO_ROOT, 'packages/codegen/node_modules/.cache');
	mkdirSync(cache, { recursive: true });
	const dir = mkdtempSync(join(cache, 'emitted-'));
	try {
		writeFileSync(join(dir, 'module.ts'), text);
		return (await import(join(dir, 'module.ts'))) as Readonly<Record<string, unknown>>;
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

export type PathReader = (node: { readonly $type: number }) => string | undefined;

export async function emittedPathReader(input: PathsEmitInput): Promise<PathReader> {
	const paths = (await loadEmitted('src/portable/paths.ts', input)) as Readonly<Record<string, PathReader>>;
	return (node) => (paths[`pathOf${node.$type}`] ?? (() => onlyPathOf(input.entries[node.$type] ?? [])))(node);
}

export const pathReader = ({ entries, fixedText }: Pick<PortableReadTable, 'entries' | 'fixedText'>, querySlots: QuerySlots): Promise<PathReader> =>
	emittedPathReader({
		hoisted: {},
		querySlots,
		slots: {},
		imports: { values: '@semmetree/common/portable/guards' },
		fixedText,
		entries: Object.fromEntries(Object.entries(entries).map(([kind, held]) => [Number(kind), slotClaimsOf(readableEntries(held))]))
	});
