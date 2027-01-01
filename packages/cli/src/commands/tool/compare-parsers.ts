import { type CommandModule, defineCommand } from '../../framework/command-module.ts';
import { withGrammar } from '../../framework/options.ts';

export const compareParsers: CommandModule = {
	name: 'compare-parsers',
	describe: 'Parse the same files with a grammar\'s parser in two trees and report where the trees disagree',
	register: (program) => {
		withGrammar(defineCommand(program, compareParsers))
			.argument('<directories...>', 'Directories of source files')
			.option('--base <tree>', 'Base tree: a git ref, or the path of a checkout', 'origin/master')
			.option('--head <tree>', 'Head tree: a git ref, or the path of a checkout; this checkout when omitted')
			.option('--ext <extensions>', 'Comma-separated file extensions; the grammar\'s own when omitted')
			.option('--timeout <seconds>', 'Stop parsing after this long and count the files left', '120')
			.option('--max-bytes <bytes>', 'Skip files larger than this', '250000')
			.option('--every <n>', 'Parse every nth file', '1')
			.option('--limit <rows>', 'Rows shown per section', '40')
			.option('--json <path>', 'Also write the whole comparison as JSON')
			.action(async (directories: string[], opts: { grammar?: string; base: string; head?: string; ext?: string; timeout: string; maxBytes: string; every: string; limit: string; json?: string }) => {
				const { runCompareParsers } = await import('@semmetree/tools');
				const count = (name: string, value: string, least: number): number => {
					const number = Number(value);
					if (!Number.isFinite(number) || number < least) throw new Error(`--${name} takes a number of at least ${least}, not ${value}`);
					return number;
				};
				const code = await runCompareParsers({
					grammar: opts.grammar ?? 'rust',
					base: opts.base,
					head: opts.head,
					directories,
					extensions: opts.ext?.split(','),
					timeoutSeconds: count('timeout', opts.timeout, 0),
					maxBytes: count('max-bytes', opts.maxBytes, 1),
					every: Math.floor(count('every', opts.every, 1)),
					limit: Math.floor(count('limit', opts.limit, 0)),
					json: opts.json
				});
				if (code !== 0) process.exitCode = code;
			});
	}
};
