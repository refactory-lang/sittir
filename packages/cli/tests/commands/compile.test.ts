import { spawnSync } from 'node:child_process';
import { Command } from 'commander';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:child_process', () => ({ spawnSync: vi.fn() }));
vi.mock('@semmetree/tools', () => ({ compile: vi.fn() }));

import { compile as compileEntry } from '@semmetree/tools';
import { compile } from '../../src/commands/compile.ts';

const onBun = process.versions.bun !== undefined;
const run = async (...args: string[]): Promise<void> => {
	const program = new Command().exitOverride();
	compile.register(program);
	await program.parseAsync(['compile', ...args], { from: 'user' });
};

describe('compile command', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		process.exitCode = 0;
	});

	it.skipIf(onBun)(
		'starts bun with the same arguments when the host is Node, and passes on its exit code',
		async () => {
			vi.mocked(spawnSync).mockReturnValue({ status: 3 } as ReturnType<typeof spawnSync>);
			await run('-o', 'out', '--aot', '--', '-codemod.ts');
			expect(spawnSync).toHaveBeenCalledWith(
				'bun',
				[process.argv[1], 'compile', '--outfile', 'out', '--aot', '--', '-codemod.ts'],
				{ stdio: 'inherit' }
			);
			expect(process.exitCode).toBe(3);
			expect(compileEntry).not.toHaveBeenCalled();
			process.exitCode = 0;
		}
	);

	it.skipIf(onBun)('says Bun did not start when it is not installed', async () => {
		vi.mocked(spawnSync).mockReturnValue({ error: new Error('spawnSync bun ENOENT') } as ReturnType<typeof spawnSync>);
		await expect(run('codemod.ts', '-o', 'out')).rejects.toThrow(
			/did not start \(spawnSync bun ENOENT\)\. Start the command with it instead: bun .* compile --outfile out -- codemod\.ts$/
		);
	});

	it.skipIf(!onBun)(
		'compiles in this process on Bun, printing where the executable is and warnings apart',
		async () => {
			vi.mocked(compileEntry).mockResolvedValue({ path: '/out/codemod', warnings: ['a.ts:1:2: reads a missing file'] });
			const write = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
			const warn = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
			await run('codemod.ts', '-o', 'out');
			await run('codemod.ts', '-o', 'out', '--aot');
			expect(vi.mocked(compileEntry).mock.calls).toEqual([
				[{ entry: 'codemod.ts', outfile: 'out', aot: undefined }],
				[{ entry: 'codemod.ts', outfile: 'out', aot: true }]
			]);
			expect(write.mock.calls).toEqual([['/out/codemod\n'], ['/out/codemod\n']]);
			expect(warn).toHaveBeenCalledWith('warning: a.ts:1:2: reads a missing file\n');
			write.mockRestore();
			warn.mockRestore();
		}
	);
});
