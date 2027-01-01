import { type CommandModule, defineCommand } from '../../framework/command-module.ts';

export const pairedRefs: CommandModule = {
	name: 'paired-refs',
	describe: 'Time built trees in interleaved A/B process pairs under a fixed sampling policy, each version against the first unless --versus names the comparisons',
	register: (program) => {
		defineCommand(program, pairedRefs)
			.argument('<versions...>', 'name=<tree>[@object|@arena], each a built tree, or `reference` for the master reference; the first is the base unless --versus names the comparisons')
			.option('--versus <comparisons...>', 'Comparisons as <other>/<base>, every version in one (each version against the first unless named); each is calibrated on its base and runs its own pairs, with an A/A pair of its base at each end')
			.option('--grammars <grammars...>', 'Defaults to all stable grammars')
			.option('--kinds <kinds...>', 'Worker kinds: corpus, built, construction, list, commented-list, update, render, hydration, memory, held-read, held-unread, held-dropped, rebuilt-flat, rebuilt-nested, validation, library (unless named, the timed ones without forced collection, and with --gc those with it; update, validation and library only when named; construction, list, commented-list, update, memory and the rebuilt kinds measure rust alone)')
			.option('--rows <rows...>', 'Only these rows, and only the workers that time them: corpus, built, render, hydration and library rows by name, construction, commented-list, update and validation steps as construction:<step>, commented-list:<step>, update:<step> and validation:<step>; the corpus worker skips the renders and edits none of them times, the construction worker the long list; takes no --kinds, and adds the forced-collection work when it names matchedPipelineMs')
			.option('--gc', 'Add the forced-collection work: the corpus pipeline again after forced GC, retained memory and the held-tree kinds')
			.option('--identity <version>', 'The version whose renders and edits every version must hold (the base unless named); where it differs from the base, the base may be held')
			.option('--ceilings <versions...>', 'The arena versions that fail the run over an arena memory ceiling (every version unless named); a reference tree built before a ceiling came down is over it')
			.option('--aa <pairs>', 'An A/A run of the first version alone, with this many pairs per kind and grammar')
			.option('--profile <profile>', "The cargo profile every tree's addons were built under (the base's stamp unless named)")
			.option('--hold-peers', "On macOS, keep other sessions' work on the efficiency cores for the whole run")
			.option('--cpus <list>', 'On Linux, pin every worker to these CPUs with taskset (the isolated cores when the kernel has some and none is named)')
			.option('--diagnose', 'After the timed pairs, run each worker once more for instructions retired and context switches (perf stat on Linux; context switches alone elsewhere)')
			.option('--cpu-profile <grammars...>', "After the timed pairs, run each worker kind on these grammars once more for every version with node's CPU profiler on over its timed window alone, the profiles under profiles/ in the output")
			.option('--trajectory <grammars...>', 'After the timed pairs, run each worker kind on these grammars once more for every version, reading after each of its batches the memory, the native trees still live and the garbage collections by kind, the readings under trajectories/ in the output')
			.option('--calls <grammars...>', "After the timed pairs, run the corpus batch on these grammars once more for every version in each edit mode (joint, split, noedit), every native export wrapped and timed, and the garbage collections counted by kind")
			.option('--seed <n>', 'The bootstrap seed', '1')
			.requiredOption('--output <dir>', 'Where receipts, raw samples and the summary are written')
			.action(
				async (
					versions: string[],
					opts: { versus?: string[]; grammars?: string[]; kinds?: string[]; rows?: string[]; gc?: boolean; identity?: string; ceilings?: string[]; aa?: string; profile?: string; holdPeers?: boolean; cpus?: string; diagnose?: boolean; cpuProfile?: string[]; trajectory?: string[]; calls?: string[]; seed: string; output: string }
				) => {
					const { pairedRefs: run } = await import('@semmetree/tools');
					process.exitCode = await run({
						versions,
						versus: opts.versus,
						grammars: opts.grammars,
						kinds: opts.kinds,
						rows: opts.rows,
						gc: opts.gc,
						identity: opts.identity,
						ceilings: opts.ceilings,
						aa: opts.aa === undefined ? undefined : Number(opts.aa),
						profile: opts.profile as Parameters<typeof run>[0]['profile'],
						holdPeers: opts.holdPeers,
						cpus: opts.cpus,
						diagnose: opts.diagnose,
						cpuProfile: opts.cpuProfile,
						trajectory: opts.trajectory,
						calls: opts.calls,
						seed: Number(opts.seed),
						output: opts.output
					});
				}
			);
	}
};
