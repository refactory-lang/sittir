import { type CommandModule, defineCommand } from '../../framework/command-module.ts';
import { withGrammar } from '../../framework/options.ts';

export const probeStages: CommandModule = {
	name: 'probe-stages',
	describe: 'Dump a rule shape at every compiler phase',
	register: (program) => {
		withGrammar(defineCommand(program, probeStages))
			.requiredOption('-k, --kind <kind>', 'Rule kind to probe')
			.option('--no-overrides', 'Skip grammar.smtree.ts, use base grammar.js directly')
			.option('--compact', 'Compact JSON output (no indent)')
			.option('--skip-emit', 'Skip the emit phases (types + template)')
			.option('--brief', 'Print only grammar, kind, and simplify fields')
			.action(
				async (opts: {
					grammar?: string;
					kind: string;
					overrides?: boolean;
					compact?: boolean;
					skipEmit?: boolean;
					brief?: boolean;
				}) => {
					const { probeStages: runProbeStages } = await import('@semmetree/tools');
					// Commander stores `--no-overrides` under the positive key
					// (opts.overrides === false when the flag is passed).
					const code = await runProbeStages({
						grammar: opts.grammar ?? 'rust',
						kind: opts.kind,
						noOverrides: opts.overrides === false,
						compact: opts.compact ?? false,
						skipEmit: opts.skipEmit ?? false,
						brief: opts.brief ?? false
					});
					if (code !== 0) process.exitCode = code;
				}
			);
	}
};
