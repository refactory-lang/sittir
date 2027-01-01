import { spawnSync } from 'node:child_process';
import { type CommandModule, defineCommand } from '../framework/command-module.ts';

interface CompileCliOptions {
	outfile: string;
	aot?: boolean;
}

function compileOnBun(entry: string, opts: CompileCliOptions): void {
	const args = [process.argv[1]!, 'compile', '--outfile', opts.outfile, ...(opts.aot ? ['--aot'] : []), '--', entry];
	const child = spawnSync('bun', args, { stdio: 'inherit' });
	if (child.error)
		throw new Error(
			`semmetree compile builds the executable with Bun, which did not start (${child.error.message}). Start the command with it instead: bun ${args.join(' ')}`,
			{
				cause: child.error
			}
		);
	if (child.status !== 0) process.exitCode = child.status ?? 1;
}

export const compile: CommandModule = {
	name: 'compile',
	describe:
		'Compile a codemod and the grammars it imports into one executable for this platform, with the `bun` on PATH',
	register: (program) => {
		defineCommand(program, compile)
			.argument('<entry>', 'The module to run, which imports each grammar by its literal name')
			.requiredOption('-o, --outfile <file>', 'The executable to write')
			.option('--aot', "Compile to machine code with Bun's experimental ahead-of-time compiler instead of bytecode")
			.action(async (entry: string, opts: CompileCliOptions) => {
				if (process.versions.bun === undefined) {
					compileOnBun(entry, opts);
					return;
				}
				const { compile: compileEntry } = await import('@semmetree/tools');
				const { path, warnings } = await compileEntry({ entry, outfile: opts.outfile, aot: opts.aot });
				for (const warning of warnings) process.stderr.write(`warning: ${warning}\n`);
				process.stdout.write(`${path}\n`);
			});
	}
};
