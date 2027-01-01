import { type CommandModule, defineCommand } from '../../framework/command-module.ts';

export const portableInputCensus: CommandModule = {
	name: 'portable-input-census',
	describe: "Compare what each portable build function's type takes with what the function builds, over inputs made from the corpus's own reads",
	register: (program) => {
		defineCommand(program, portableInputCensus)
			.option('--grammar <grammar...>', 'The grammars to compare (default: every grammar with a portable build)')
			.option('--every-read', "Also put one read of every path in every slot, which takes up to a minute and 2 GB a grammar")
			.option('--every-word', 'Also put every word the language refuses somewhere where the corpus has a name')
			.option('--rows', 'Print every input the two judge differently, one JSON record a line')
			.action(async (opts: { grammar?: string[]; everyRead?: boolean; everyWord?: boolean; rows?: boolean }) => {
				const { portableInputCensus: runPortableInputCensus } = await import('@semmetree/tools');
				const code = await runPortableInputCensus({ ...(opts.grammar !== undefined && { grammars: opts.grammar }), everyRead: opts.everyRead ?? false, everyWord: opts.everyWord ?? false, rows: opts.rows ?? false });
				if (code !== 0) process.exitCode = code;
			});
	}
};
