import { type CommandModule, defineCommand } from '../../framework/command-module.ts';
import { withGrammar } from '../../framework/options.ts';

export const corpusCoverageCensus: CommandModule = {
	name: 'corpus-coverage-census',
	describe: 'Declared rule kinds with zero corpus exposure',
	register: (program) => {
		withGrammar(defineCommand(program, corpusCoverageCensus))
			.option('--all-grammars', 'Run every stable grammar')
			.option('--format <fmt>', 'Output format: list | json', 'list')
			.action(async (opts: { grammar?: string; allGrammars?: boolean; format?: string }) => {
				const { corpusCoverageCensus: runCorpusCoverageCensus } = await import('@semmetree/tools');
				const code = await runCorpusCoverageCensus({
					grammar: opts.grammar ?? 'rust',
					allGrammars: opts.allGrammars ?? false,
					format: opts.format ?? 'list'
				});
				if (code !== 0) process.exitCode = code;
			});
	}
};
