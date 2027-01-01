import { type CommandModule, defineCommand } from '../../framework/command-module.ts';
import { withGrammar } from '../../framework/options.ts';

export const rebuildGaps: CommandModule = {
	name: 'rebuild-gaps',
	describe: 'Rebuild each top-level item of the generated files through the pinned builders and list what does not come back equal',
	register: (program) => {
		withGrammar(defineCommand(program, rebuildGaps))
			.option('--file <path>', 'one generated file, relative to the repository root')
			.option('--json', 'print the report as one JSON line')
			.action(async (opts: { grammar?: string; file?: string; json?: boolean }) => {
				const { rebuildGaps: runRebuildGaps } = await import('@semmetree/tools');
				const code = await runRebuildGaps({ grammar: opts.grammar, file: opts.file, json: opts.json });
				if (code !== 0) process.exitCode = code;
			});
	}
};
