import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export interface TypeCheckDiagnostic {
	readonly head: string;
	readonly file: string | undefined;
	readonly line: number | undefined;
	readonly column: number | undefined;
	readonly code: string;
	readonly message: string;
	readonly detail: readonly string[];
}

const HEAD = /^(?:(.+)\((\d+),(\d+)\): )?error (TS\d+): (.*)$/;

export function parseTypeCheckDiagnostics(output: string): TypeCheckDiagnostic[] {
	const out: { head: string; file: string | undefined; line: number | undefined; column: number | undefined; code: string; message: string; detail: string[] }[] = [];
	for (const text of output.split('\n')) {
		const head = HEAD.exec(text);
		if (head !== null) {
			const [, file, line, column, code, message] = head;
			out.push({ head: text, file, line: line === undefined ? undefined : Number(line), column: column === undefined ? undefined : Number(column), code: code!, message: message!, detail: [] });
			continue;
		}
		const last = out.at(-1);
		if (last !== undefined && /^\s/.test(text) && text.trim() !== '') last.detail.push(text.trim());
	}
	return out;
}

export function typeCheckOutput(command: string, args: readonly string[], cwd: string): string {
	try {
		return execFileSync(command, [...args, '--pretty', 'false'], { cwd, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
	} catch (e) {
		const failure = e as { stdout?: string; stderr?: string };
		const out = String(failure.stdout ?? '');
		if (!out.includes('error TS')) throw new Error(`${command} ${args.join(' ')} failed:\n${out}${failure.stderr ?? ''}`, { cause: e });
		return out;
	}
}

export const tsrsOutput = (args: readonly string[], cwd: string): string => typeCheckOutput('pnpm', ['exec', 'tsrs', ...args], cwd);

export const tsrsDiagnostics = (tsconfig: string, cwd: string): TypeCheckDiagnostic[] => parseTypeCheckDiagnostics(tsrsOutput(['-p', tsconfig, '--noEmit'], cwd));

export interface TypeCheckProbe {
	readonly extends: string;
	readonly sources: Readonly<Record<string, string>>;
	readonly compilerOptions?: Readonly<Record<string, unknown>>;
}

export function probeDiagnostics(probe: TypeCheckProbe, cwd: string): TypeCheckDiagnostic[] {
	const dir = mkdtempSync(join(tmpdir(), 'semmetree-probe-'));
	try {
		const include = Object.entries(probe.sources).map(([name, text]) => {
			const path = join(dir, name);
			mkdirSync(dirname(path), { recursive: true });
			writeFileSync(path, text);
			return path;
		});
		writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module' }));
		const tsconfig = join(dir, 'tsconfig.json');
		writeFileSync(
			tsconfig,
			JSON.stringify({
				extends: probe.extends,
				compilerOptions: { noEmit: true, types: ['node'], typeRoots: [join(cwd, 'node_modules', '@types')], allowImportingTsExtensions: true, rewriteRelativeImportExtensions: false, ...probe.compilerOptions },
				include
			})
		);
		return tsrsDiagnostics(tsconfig, cwd);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}
