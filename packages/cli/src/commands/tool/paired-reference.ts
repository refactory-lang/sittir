import { type CommandModule, defineCommand } from '../../framework/command-module.ts';

export const pairedReference: CommandModule = {
	name: 'paired-reference',
	describe: 'Create or update the master reference tree paired-refs measures as `reference`: a locked worktree, installed and built',
	register: (program) => {
		defineCommand(program, pairedReference)
			.option('--commit <sha>', 'The commit to build it at (origin/master, fetched, unless named)')
			.option('--profile <profile>', 'The cargo profile its addons are built under', 'release')
			.action(async (opts: { commit?: string; profile: string }) => {
				const { pairedReference: run } = await import('@semmetree/tools');
				process.exitCode = await run({ commit: opts.commit, profile: opts.profile as NonNullable<Parameters<typeof run>[0]>['profile'] });
			});
	}
};
