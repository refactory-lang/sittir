import { type CommandModule, defineCommand } from '../../framework/command-module.ts';
import { withGrammar } from '../../framework/options.ts';

export const diffFailures: CommandModule = {
	name: 'diff-failures',
	describe: 'Dump per-kind validator failures for a grammar',
	register: (program) => {
		withGrammar(defineCommand(program, diffFailures))
			.argument('[which]', 'Which validators: all | from | rt | cov | factory', 'all')
			.action(async (which: string, opts: { grammar?: string }) => {
				const { diffFailures: runDiffFailures } = await import('@semmetree/tools');
				const code = await runDiffFailures({
					grammar: opts.grammar ?? 'rust',
					which: which ?? 'all'
				});
				if (code !== 0) process.exitCode = code;
			});
	}
};
