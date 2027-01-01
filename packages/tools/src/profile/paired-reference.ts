import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { mainCheckout, type BootstrapStep } from '@semmetree/codegen/bootstrap';
import { HARNESS_ROOT, type NativeProfile, type ReferenceTree } from './paired-gate.ts';
import { NATIVE_PROFILE_FLAGS } from '@semmetree/model/native-binary-freshness';

export const REFERENCE_LOCK = 'paired-refs master reference';

export const REFERENCE_DEFAULT_COMMIT = 'origin/master';

export interface ReferenceStep extends BootstrapStep {
	readonly env?: Readonly<Record<string, string>>;
}

export interface ReferenceState {
	readonly main: string;
	readonly exists: boolean;
	readonly locked: boolean;
}

export interface ReferenceOptions {
	readonly commit?: string;
	readonly profile?: NativeProfile;
}

export interface ReferenceSeams {
	readonly state?: () => ReferenceState;
	readonly run?: (step: ReferenceStep) => void;
	readonly grammars?: (tree: string) => readonly string[];
	readonly head?: (tree: string) => string;
	readonly flags?: (profile: NativeProfile) => Promise<readonly string[]>;
}

export const referenceDir = (main: string = mainCheckout(HARNESS_ROOT)): string => join(main, 'scratchpad', 'wt-bench-master');

const git = (cwd: string, ...args: string[]): string => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

function referenceState(): ReferenceState {
	const main = mainCheckout(HARNESS_ROOT);
	const dir = referenceDir(main);
	const exists = existsSync(join(dir, '.git'));
	return { main, exists, locked: exists && existsSync(join(git(dir, 'rev-parse', '--absolute-git-dir'), 'locked')) };
}

export function referenceSteps(commit: string | undefined, state: ReferenceState): ReferenceStep[] {
	const dir = referenceDir(state.main);
	const at = commit ?? REFERENCE_DEFAULT_COMMIT;
	const hooksOff = ['-c', 'core.hooksPath=/dev/null'];
	const pnpm = (...args: string[]): ReferenceStep => ({ command: 'pnpm', args, cwd: dir });
	return [
		...(commit === undefined ? [{ command: 'git', args: ['fetch', 'origin', 'master'], cwd: state.main }] : []),
		state.exists
			? { command: 'git', args: [...hooksOff, 'checkout', '--detach', at], cwd: dir }
			: { command: 'git', args: [...hooksOff, 'worktree', 'add', '--detach', dir, at], cwd: state.main },
		...(state.locked ? [] : [{ command: 'git', args: ['worktree', 'lock', '--reason', REFERENCE_LOCK, dir], cwd: state.main }]),
		pnpm('install', '--frozen-lockfile', '--prefer-offline'),
		pnpm('-r', '--filter', './packages/*', '--workspace-concurrency=4', 'run', 'build')
	];
}

export function referenceAddonSteps(dir: string, grammars: readonly string[], flags: readonly string[]): ReferenceStep[] {
	return grammars.map((grammar) => ({
		command: 'pnpm',
		args: ['exec', 'tsx', 'scripts/build-native.mts', grammar, ...flags],
		cwd: dir,
		env: { CARGO_TARGET_DIR: join(dir, 'target') }
	}));
}

const runStep = (step: ReferenceStep): void => {
	execFileSync(step.command, step.args, { cwd: step.cwd, stdio: 'inherit', env: { ...process.env, ...step.env } });
};

const treeGrammars = (tree: string): string[] =>
	execFileSync('pnpm', ['exec', 'tsx', 'packages/tools/src/scripts/list-grammars.ts', 'stable'], { cwd: tree, encoding: 'utf8' })
		.trim()
		.split(/\s+/);

const profileFlags = async (profile: NativeProfile): Promise<readonly string[]> => {
	const flags = NATIVE_PROFILE_FLAGS;
	if (!Object.hasOwn(flags, profile)) throw new Error(`--profile ${profile} is none of ${Object.keys(flags).join(', ')}`);
	return flags[profile];
};

export function resolveReference(main?: string): ReferenceTree {
	const tree = referenceDir(main);
	if (!existsSync(join(tree, '.git'))) throw new Error(`no master reference at ${tree}: run \`semmetree tool paired-reference\``);
	return { tree, commit: git(tree, 'rev-parse', 'HEAD') };
}

export async function updateReference(options: ReferenceOptions = {}, seams: ReferenceSeams = {}): Promise<number> {
	const state = (seams.state ?? referenceState)();
	const execute = seams.run ?? runStep;
	const dir = referenceDir(state.main);
	const profile = options.profile ?? 'release';
	const flags = await (seams.flags ?? profileFlags)(profile);
	for (const step of referenceSteps(options.commit, state)) execute(step);
	for (const step of referenceAddonSteps(dir, (seams.grammars ?? treeGrammars)(dir), flags)) execute(step);
	process.stdout.write(`paired-reference: ${dir} built at ${(seams.head ?? ((tree) => git(tree, 'rev-parse', 'HEAD')))(dir)}, ${profile} addons\n`);
	return 0;
}
