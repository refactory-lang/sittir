import { describe, expect, it } from 'vitest';
import { parseVersion, type NativeProfile } from '../src/profile/paired-gate.ts';
import {
	REFERENCE_LOCK,
	referenceAddonSteps,
	referenceDir,
	referenceSteps,
	updateReference,
	type ReferenceStep
} from '../src/profile/paired-reference.ts';

const dir = '/m/scratchpad/wt-bench-master';
const shown = (steps: readonly ReferenceStep[]) => steps.map((step) => `${step.cwd}$ ${step.command} ${step.args.join(' ')}`);

describe('the master reference tree', () => {
	it('sits in the main checkout', () => {
		expect(referenceDir('/m')).toBe(dir);
	});

	it('is added detached at origin/master with hooks off, locked, installed and built', () => {
		expect(shown(referenceSteps(undefined, { main: '/m', exists: false, locked: false }))).toEqual([
			'/m$ git fetch origin master',
			`/m$ git -c core.hooksPath=/dev/null worktree add --detach ${dir} origin/master`,
			`/m$ git worktree lock --reason ${REFERENCE_LOCK} ${dir}`,
			`${dir}$ pnpm install --frozen-lockfile --prefer-offline`,
			`${dir}$ pnpm -r --filter ./packages/* --workspace-concurrency=4 run build`
		]);
	});

	it('is moved to a named commit without a fetch, and not locked twice', () => {
		const steps = shown(referenceSteps('abc123', { main: '/m', exists: true, locked: true }));
		expect(steps[0]).toBe(`${dir}$ git -c core.hooksPath=/dev/null checkout --detach abc123`);
		expect(steps.some((step) => step.includes('worktree') || step.includes('fetch'))).toBe(false);
	});

	it('is locked when it exists unlocked', () => {
		expect(shown(referenceSteps('abc123', { main: '/m', exists: true, locked: false }))[1]).toBe(
			`/m$ git worktree lock --reason ${REFERENCE_LOCK} ${dir}`
		);
	});

	it("builds each grammar's addon with the tree's own build-native, its cargo target inside the tree", () => {
		const steps = referenceAddonSteps(dir, ['rust', 'regex'], ['--release']);
		expect(shown(steps)).toEqual([
			`${dir}$ pnpm exec tsx scripts/build-native.mts rust --release`,
			`${dir}$ pnpm exec tsx scripts/build-native.mts regex --release`
		]);
		expect(steps.every((step) => step.env?.['CARGO_TARGET_DIR'] === `${dir}/target`)).toBe(true);
	});

	it("prepares the tree, then builds the addons of the tree's own stable grammars under the named profile", async () => {
		const ran: string[] = [];
		const code = await updateReference(
			{ commit: 'abc123', profile: 'gate' },
			{
				state: () => ({ main: '/m', exists: false, locked: false }),
				run: (step) => void ran.push(`${step.command} ${step.args.join(' ')}`),
				grammars: (tree) => (expect(tree).toBe(dir), ['scm']),
				head: () => 'abc123def',
				flags: async (profile) => ['--profile', profile]
			}
		);
		expect(code).toBe(0);
		expect(ran.at(-2)).toContain('run build');
		expect(ran.at(-1)).toBe('pnpm exec tsx scripts/build-native.mts scm --profile gate');
	});
});

describe('a reference update under an unknown profile', () => {
	it('is refused before any step moves or builds the reference tree', async () => {
		const ran: string[] = [];
		const update = updateReference(
			{ commit: 'abc123', profile: 'releas' as NativeProfile },
			{ state: () => ({ main: '/m', exists: true, locked: true }), run: (step) => void ran.push(step.command), grammars: () => ['scm'], head: () => 'abc123def' }
		);
		await expect(update).rejects.toThrow('--profile releas');
		expect(ran).toEqual([]);
	});
});

describe('a version naming the reference', () => {
	const reference = () => ({ tree: dir, commit: 'abc123def' });

	it('resolves to the reference tree and carries its commit', () => {
		expect(parseVersion('master=reference@arena', reference)).toEqual({ name: 'master', tree: dir, storage: 'arena', commit: 'abc123def' });
	});

	it('is refused where no resolver is given', () => {
		expect(() => parseVersion('master=reference')).toThrow('reference');
	});
});
