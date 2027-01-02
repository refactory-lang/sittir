import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import { REPO_ROOT } from '@semmetree/codegen/grammars';
import { parseTypeCheckDiagnostics, typeCheckOutput } from '../../codegen/src/typecheck.ts';
import typesManifest from '../../types/package.json' with { type: 'json' };
import { readerProject } from './helpers/reader-project.ts';

const LANGUAGES = ['typescript', 'rust', 'python', 'go', 'java', 'csharp'];
/** The declarations `@semmetree/types` publishes, which its workspace exports leave out for its source. */
const publishedTypes = Object.fromEntries(
	Object.entries(typesManifest.publishConfig.exports).map(([subpath, { types }]) => [join('@semmetree/types', subpath), [join(REPO_ROOT, 'packages/types', types)]])
);
const project = readerProject('engines-in-a-list', ['common', 'types', ...LANGUAGES]);
afterAll(() => rmSync(project, { recursive: true, force: true }));

it('tsc compiles a list of the portable engines of every language, and a loop over it', () => {
	const program = [
		"import { createEngine } from '@semmetree/common';",
		...LANGUAGES.map((name) => `import ${name} from '@semmetree/${name}';`),
		`const engines = [${LANGUAGES.map((name) => `await createEngine(${name}, { api: 'portable' })`).join(', ')}];`,
		"export const statements = engines.map((engine) => engine.parse('').statements);",
		''
	];
	writeFileSync(join(project, 'program.ts'), program.join('\n'));
	const compilerOptions = { strict: true, noEmit: true, target: 'esnext', module: 'nodenext', skipLibCheck: true, types: [], paths: publishedTypes };
	writeFileSync(join(project, 'tsconfig.json'), JSON.stringify({ compilerOptions, files: ['program.ts'] }));
	expect(parseTypeCheckDiagnostics(typeCheckOutput('pnpm', ['exec', 'tsc', '-p', project], REPO_ROOT))).toEqual([]);
}, 120_000);
