import { type CommandModule, defineCommand } from '../../framework/command-module.ts';
import { Option } from 'commander';

export const counts: CommandModule = {
	name: 'counts',
	describe: 'Per-grammar raw pass/total counts for all four validators',
	register: (program) => {
		defineCommand(program, counts)
			.argument('[grammars...]', 'Grammars to validate; defaults to the stable ones')
			.addOption(
				new Option(
					'--isolate',
					'Run each grammar in a child process; attributes SIGSEGV to the last attempted kind'
				).default(false)
			)
			.addOption(
				new Option('--node-storage <storage>', 'Node backend: parsed/built objects (object), or arena views with record builders (arena)').default(
					'object'
				)
			)
			.addOption(
				new Option('--render-options <json>', 'Render options every validator engine renders with, as a JSON object')
			)
			.addOption(
				new Option('--_isolate-worker', 'Internal: run as an isolation worker for a single grammar')
					.hideHelp()
					.default(false)
			)
			.action(async (grammars: string[], opts: { isolate: boolean; _isolateWorker: boolean; nodeStorage: string; renderOptions?: string }) => {
				const { runCountsCli, parseNodeStorage, parseRenderOptions } = await import('@semmetree/tools');
				await runCountsCli(grammars, 'native', {
					isolate: opts.isolate,
					isolateWorker: opts._isolateWorker,
					nodeStorage: parseNodeStorage(opts.nodeStorage),
					render: opts.renderOptions === undefined ? undefined : parseRenderOptions(opts.renderOptions)
				});
			});
	}
};
