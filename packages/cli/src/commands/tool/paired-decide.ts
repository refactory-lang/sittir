import { type CommandModule, defineCommand } from '../../framework/command-module.ts';

export const pairedDecide: CommandModule = {
	name: 'paired-decide',
	describe: "Decide a finished paired run's rows again from its receipts and raw samples, under the runner's current sampling policy, without measuring anything",
	register: (program) => {
		defineCommand(program, pairedDecide)
			.argument('<run>', "The finished run's output directory (the run/ directory of its CI artifact)")
			.requiredOption('--output <dir>', 'Where the summary decided again is written')
			.option('--seed <n>', 'The bootstrap seed the run used', '1')
			.action(async (from: string, opts: { output: string; seed: string }) => {
				const { pairedDecide: redecide } = await import('@semmetree/tools');
				const changes = redecide(from, opts.output, Number(opts.seed));
				process.stdout.write(`${changes.length} ${changes.length === 1 ? 'row is' : 'rows are'} decided differently\n`);
				for (const c of changes) process.stdout.write(`${c.versus} ${c.grammar} ${c.row}: ${c.from} on ${c.fromPairs} pairs -> ${c.to} on ${c.toPairs}\n`);
			});
	}
};
