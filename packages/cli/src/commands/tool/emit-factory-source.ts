import { type CommandModule, defineCommand } from '../../framework/command-module.ts';
import { withGrammar } from '../../framework/options.ts';

export const emitFactorySource: CommandModule = {
	name: 'emit-factory-source',
	describe: 'Print the strict factory source that rebuilds a source file',
	register: (program) => {
		withGrammar(defineCommand(program, emitFactorySource))
			.option('-f, --file <path>', 'Source file to rebuild; - reads standard input')
			.option('--source <text>', 'Source text to rebuild, instead of --file')
			.option('-e, --export <name>', 'Exported function name (default: rebuild<Basename>, or rebuildSource without a file name)')
			.option('-o, --out <path>', 'Write the module here instead of stdout')
			.option('-s, --surface <strict|loose>', 'Construction surface to spell: strict calls, or the loose contract', 'strict')
			.option('-n, --nested <calls|configs>', 'On the loose surface, nested compounds as builder calls or config objects', 'calls')
			.action(
				async (opts: {
					grammar?: string;
					file?: string;
					source?: string;
					export?: string;
					out?: string;
					surface: 'strict' | 'loose';
					nested: 'calls' | 'configs';
				}) => {
					const { emitFactorySource: runEmitFactorySource } = await import('@semmetree/tools');
					const code = await runEmitFactorySource({
						grammar: opts.grammar ?? 'rust',
						file: opts.file,
						source: opts.source,
						exportName: opts.export,
						out: opts.out,
						surface: opts.surface,
						nested: opts.nested
					});
					if (code !== 0) process.exitCode = code;
				}
			);
	}
};
