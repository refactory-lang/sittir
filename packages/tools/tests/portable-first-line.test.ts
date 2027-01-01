import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { REPO_ROOT } from '@semmetree/codegen/grammars';
import { describe, expect, it } from 'vitest';
import { parseTypeCheckDiagnostics, tsrsOutput } from '../../codegen/src/typecheck.ts';

const packagePath = (path: string): string => join(REPO_ROOT, 'packages', path);

function errorsOf(grammar: string, map: string, lines: readonly string[], before: readonly string[] = []): readonly string[] {
	const dir = mkdtempSync(join(tmpdir(), 'semmetree-first-line-'));
	try {
		const compilerOptions = { strict: true, noEmit: true, allowImportingTsExtensions: true, target: 'esnext', module: 'esnext', moduleResolution: 'bundler', skipLibCheck: true, types: ['node'], typeRoots: [join(REPO_ROOT, 'node_modules/@types')], paths: { '@semmetree/types': [packagePath('types/src/index.ts')], '@semmetree/common': [packagePath('common/src/index.ts')], '@semmetree/common/*': [packagePath('common/src/*')] } };
		writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({ compilerOptions, files: [...before.map(packagePath), 'program.ts'] }));
		writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
		writeFileSync(join(dir, 'program.ts'), [`import type * as V from '${packagePath('types/src/vocabulary/index.ts')}';`, `import type { ${map} as M } from '${packagePath(`${grammar}/src/portable/map.ts`)}';`, ...lines, ''].join('\n'));
		return parseTypeCheckDiagnostics(tsrsOutput(['--checkers', '1', '-p', dir], REPO_ROOT))
			.filter(({ file }) => file?.endsWith('/program.ts') === true)
			.map(({ line, head }) => `${line! - 2}: ${head}`);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

const FIRST: readonly (readonly [grammar: string, map: string, paths: readonly string[]])[] = [
	['java', 'JavaMap', ['clause.case.switch', 'declaration.constant', 'declaration.type.interface', 'statement.loop.counted', 'statement.switch', 'statement.throw']],
	['python', 'PythonMap', ['expression.lambda', 'declaration.type.type_alias', 'declaration.type_parameter', 'declaration.type_parameter.parameters', 'declaration.type_parameter.variadic']]
];

describe('a program whose first portable line gives a read back to its path', () => {
	it.each(FIRST.flatMap(([grammar, map, paths]) => paths.map((path) => ({ grammar, map, path }))))('type-checks: $grammar $path', ({ grammar, map, path }) => {
		expect(errorsOf(grammar, map, [`declare const read: V.Read<M, '${path}'>;`, `export const input: V.BuildInput<M, '${path}'> = read;`])).toEqual([]);
	}, 60_000);
});

const read = (name: string, path: string): string => `declare const ${name}: V.Read<M, '${path}'>;`;
const given = (name: string, path: string, value: string): string => `export const ${name}: V.BuildInput<M, '${path}'> = ${value};`;

describe('a read given where another path belongs', () => {
	it('is refused after lines that give reads back to their own paths', () => {
		const errors = errorsOf('typescript', 'TypeScriptMap', [
			read('exported', 'statement.export.default'),
			given('exportedInput', 'statement.export.default', 'exported'),
			read('labeled', 'statement.labeled'),
			given('labeledInput', 'statement.labeled', 'labeled'),
			read('thrown', 'statement.throw'),
			given('wrong', 'statement.scope', 'thrown')
		]);
		expect(errors.map((error) => error.split(':')[0])).toEqual(['6']);
	}, 60_000);

	it('is refused in a slot, after files that build other paths', () => {
		const errors = errorsOf(
			'python',
			'PythonMap',
			[read('instantiation', 'type.expression.instantiation'), "export const wrong: V.BuildInput<M, 'statement.import'>['names'] = [{ $path: 'identifier.qualified', name: 'x', qualifier: instantiation }];"],
			['python/tests/blank-line-fact.test.ts', 'python/tests/build-forms.portable.test-d.ts']
		);
		expect(errors.map((error) => error.split(':')[0])).toEqual(['2']);
	}, 60_000);
});
