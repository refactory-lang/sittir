import { type CommandModule, defineCommand } from '../../framework/command-module.ts';
import { Option } from 'commander';

export const probeFactory: CommandModule = {
	name: 'probe-factory',
	describe: 'Factory-storage error bucketing (top-8 buckets)',
	register: (program) => {
		defineCommand(program, probeFactory)
			.argument('[grammars...]', 'Grammars to validate; defaults to the stable ones')
			.addOption(
				new Option('--surface <surface>', 'Factory surface to build through: raw builders or the ir bindings')
					.choices(['raw', 'ir'])
					.default('raw')
			)
			.action(async (grammars: string[], opts: { surface: 'raw' | 'ir' }) => {
				const { runProbeFactoryCli } = await import('@semmetree/tools');
				await runProbeFactoryCli(grammars, 'native', opts.surface);
			});
	}
};
