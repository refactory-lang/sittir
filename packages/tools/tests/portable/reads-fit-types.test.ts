// Every corpus source, read by the portable engine and printed as a literal of
// the grammar map's file type, for the compiler to judge. The literal is fresh,
// so a member or a path the type doesn't state is refused as well as a wrong one.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createEngine, ParseErrors } from '@sittir/common';
import { REPO_ROOT } from '@sittir/codegen/grammars';
import { loadCorpusEntries } from '../../src/validate/common.ts';
import python from '../../../python/src/index.ts';
import rust from '../../../rust/src/index.ts';
import typescript from '../../../typescript/src/index.ts';

const HEAD = 4;

function literalOf(value: unknown): string {
	if (typeof value === 'bigint') return `${value}n`;
	if (typeof value !== 'object' || value === null) return JSON.stringify(value);
	if (Array.isArray(value)) return `[${value.map(literalOf).join(', ')}]`;
	if ('$type' in value) return 'NODE';
	return `{ ${Object.entries(value)
		.flatMap(([key, held]) => (held === undefined ? [] : [`${JSON.stringify(key)}: ${literalOf(held)}`]))
		.join(', ')} }`;
}

function misfits(grammar: string, map: string, reads: readonly (readonly [name: string, literal: string])[]): readonly string[] {
	const dir = mkdtempSync(join(tmpdir(), 'sittir-reads-'));
	try {
		const at = (path: string): string => join(REPO_ROOT, 'packages', path);
		const compilerOptions = { strict: true, noEmit: true, allowImportingTsExtensions: true, target: 'esnext', module: 'esnext', moduleResolution: 'bundler', skipLibCheck: true, types: [], paths: { '@sittir/types': [at('types/src/index.ts')], '@sittir/types/vocabulary': [at('types/src/vocabulary/index.ts')], '@sittir/common': [at('common/src/index.ts')] } };
		writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({ compilerOptions, files: ['reads.ts'] }));
		writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
		writeFileSync(
			join(dir, 'reads.ts'),
			[
				"import type * as V from '@sittir/types/vocabulary';",
				`import type { ${map} as Map } from '${at(`${grammar}/src/portable/map.ts`)}';`,
				"type File = V.Read<Map, 'file'>;",
				'declare const NODE: never;',
				...reads.map(([, literal], index) => `export const read${index}: File = ${literal};`)
			].join('\n')
		);
		const tsc = join(dirname(createRequire(import.meta.url).resolve('typescript/package.json')), 'bin/tsc');
		const { status, stdout } = spawnSync(process.execPath, [tsc, '-p', dir, '--pretty', 'false'], { encoding: 'utf8', cwd: REPO_ROOT, maxBuffer: 1 << 28 });
		const errors = [...stdout.matchAll(/reads\.ts\((\d+),\d+\): error (.*)/g)].map(([, line, message]) => [Number(line) - HEAD - 1, message!] as const);
		if (status !== 0 && (errors.length === 0 || errors.some(([index]) => index < 0))) throw new Error(`the reads do not compile: ${stdout.slice(0, 500)}`);
		return errors.map(([index, message]) => `${reads[index]![0]}: ${message.slice(0, 200)}`);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

describe('a portable read fits the type its grammar map gives it', () => {
	it.each([
		['python', 'PythonMap', () => createEngine(python, { api: 'portable' })],
		['rust', 'RustMap', () => createEngine(rust, { api: 'portable' })],
		['typescript', 'TypeScriptMap', () => createEngine(typescript, { api: 'portable' })]
	] as const)('%s', async (grammar, map, portable) => {
		using engine = await portable();
		const reads = loadCorpusEntries(grammar).flatMap(({ name, source }): (readonly [string, string])[] => {
			try {
				return [[name, literalOf(engine.parse(source))]];
			} catch (error) {
				if (error instanceof ParseErrors) return [];
				throw error;
			}
		});
		expect(reads.length).toBeGreaterThan(50);
		expect(misfits(grammar, map, reads)).toEqual([]);
	}, 300_000);
});
