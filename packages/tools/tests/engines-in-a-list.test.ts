import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import { REPO_ROOT } from '@semmetree/codegen/grammars';
import { parseTypeCheckDiagnostics, tsrsOutput } from '../../codegen/src/typecheck.ts';
import typesManifest from '../../types/package.json' with { type: 'json' };
import { readerProject } from './helpers/reader-project.ts';

const LANGUAGES = ['typescript', 'rust', 'python', 'go', 'java', 'csharp'];
/** What a list may cost beyond its engines. Comparing two engines by their members costs millions, which `tsc` refuses as too deep; comparing them by their language costs thousands. */
const MOST_FOR_A_LIST = 100_000;
/** The declarations `@semmetree/types` publishes, which its workspace exports leave out for its source. */
const publishedTypes = Object.fromEntries(
	Object.entries(typesManifest.publishConfig.exports).map(([subpath, { types }]) => [join('@semmetree/types', subpath), [join(REPO_ROOT, 'packages/types', types)]])
);
const project = readerProject('engines-in-a-list', ['common', 'types', ...LANGUAGES]);
afterAll(() => rmSync(project, { recursive: true, force: true }));

/** The type instantiations the compiler needs for a program that makes the portable engine of every language and then runs `lines`, which must compile. */
function instantiationsOf(...lines: readonly string[]): number {
	const program = [
		"import { createEngine } from '@semmetree/common';",
		...LANGUAGES.map((name) => `import ${name}Language from '@semmetree/${name}';`),
		...LANGUAGES.map((name) => `export const ${name} = await createEngine(${name}Language, { api: 'portable' });`),
		...lines,
		''
	];
	writeFileSync(join(project, 'program.ts'), program.join('\n'));
	const compilerOptions = { strict: true, noEmit: true, target: 'esnext', module: 'nodenext', skipLibCheck: true, types: [], paths: publishedTypes };
	writeFileSync(join(project, 'tsconfig.json'), JSON.stringify({ compilerOptions, files: ['program.ts'] }));
	const output = tsrsOutput(['-p', project, '--singleThreaded', '--extendedDiagnostics'], REPO_ROOT);
	expect(parseTypeCheckDiagnostics(output)).toEqual([]);
	return Number(/^Instantiations:\s+(\d+)$/m.exec(output)![1]);
}

it('a list of the portable engines of every language compiles, and costs the compiler little beyond the engines', () => {
	const list = `export const engines = [${LANGUAGES.join(', ')}];`;
	expect(instantiationsOf(list) - instantiationsOf()).toBeLessThan(MOST_FOR_A_LIST);
	instantiationsOf(list, "export const statements = engines.map((engine) => engine.parse('').statements);");
}, 120_000);
