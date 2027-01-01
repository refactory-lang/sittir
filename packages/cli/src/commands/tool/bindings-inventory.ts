import { type CommandModule, defineCommand } from '../../framework/command-module.ts';

export const bindingsInventory: CommandModule = {
	name: 'bindings-inventory',
	describe: 'Compile the bindings, derive the vocabulary they imply, and check it against the authored vocabulary',
	register: (program) => {
		defineCommand(program, bindingsInventory)
			.option('--check', 'Compile every bindings.scm against its parser, report totality diagnostics, report where the bindings and the vocabulary disagree, check the vocabulary modifiers module against its Modifier declarations, and check that each grammar.bindings.ts is enrich\'s fixpoint over grammar.smtree.ts')
			.option('--grammar <grammar...>', 'The grammars to compile (default: every stable grammar with bindings)')
			.option('--slots', 'Print slot names and kinds per shared kind')
			.option('--write', 'Write the vocabulary modifiers module from its Modifier declarations, then each grammar.bindings.ts: the generated layer above grammar.smtree.ts, with the hash of the sources it was derived from, failing when the written layer is not enrich\'s fixpoint')
			.action(async (opts: { check?: boolean; grammar?: string[]; slots?: boolean; write?: boolean }) => {
				const { bindingsInventory: runBindingsInventory } = await import('@semmetree/tools');
				const code = await runBindingsInventory({
					...(opts.grammar === undefined ? {} : { grammars: opts.grammar }),
					check: opts.check ?? false,
					slots: opts.slots ?? false,
					write: opts.write ?? false
				});
				if (code !== 0) process.exitCode = code;
			});
	}
};
