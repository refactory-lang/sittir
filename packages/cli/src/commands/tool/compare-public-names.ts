import { type CommandModule, defineCommand } from '../../framework/command-module.ts';

export const comparePublicNames: CommandModule = {
	name: 'compare-public-names',
	describe: 'List the public names that differ between two checkouts: kinds, builders with their forms, guards and accessors per kind',
	register: (program) => {
		defineCommand(program, comparePublicNames)
			.argument('[grammars...]', 'Grammars to compare; the stable grammars when omitted')
			.requiredOption('--base <checkout>', 'Path of the base checkout')
			.option('--head <checkout>', 'Path of the head checkout; this one when omitted')
			.option('--limit <names>', 'Names shown per row', '14')
			.option('--json <path>', 'Also write the whole comparison as JSON')
			.action(async (grammars: string[], opts: { base: string; head?: string; limit: string; json?: string }) => {
				const { runComparePublicNames, resolveGrammars } = await import('@semmetree/tools');
				const code = await runComparePublicNames({ grammars: resolveGrammars(grammars), base: opts.base, head: opts.head, limit: Number(opts.limit), json: opts.json });
				if (code !== 0) process.exitCode = code;
			});
	}
};
