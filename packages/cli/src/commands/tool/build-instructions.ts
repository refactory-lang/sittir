import { type CommandModule, defineCommand } from '../../framework/command-module.ts';

export const buildInstructions: CommandModule = {
	name: 'build-instructions',
	describe: 'Compare the processor instructions two built checkouts need to build the corpus back from its portable reads, a count that other work on the machine hardly moves',
	register: (program) => {
		defineCommand(program, buildInstructions)
			.argument('<base>', 'The checkout to compare against, with its packages and addons built')
			.argument('<other>', 'The checkout to compare, with its packages and addons built')
			.option('--grammars <grammars...>', 'The grammars to measure (default: every grammar with a portable build)')
			.option('--pairs <n>', 'How often each checkout is measured, one after the other', '4')
			.option('--rounds <n>', 'How often a measured process builds the corpus', '20')
			.action(async (base: string, other: string, opts: { grammars?: string[]; pairs: string; rounds: string }) => {
				const { buildInstructions: run } = await import('@semmetree/tools');
				process.exitCode = run({ base, other, ...(opts.grammars !== undefined && { grammars: opts.grammars }), pairs: Number(opts.pairs), rounds: Number(opts.rounds) });
			});
	}
};
