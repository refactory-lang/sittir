import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { createEngine } from '@semmetree/common';
import { emitFactorySourceText } from '../../src/emit/factory-source.ts';
import { languageByName } from '../../src/languages.ts';
import { releaseTrackedEngines } from '../helpers/track-engines.ts';
import { withoutLayout } from './expect-printed.ts';

vi.mock('@semmetree/common', async (importOriginal) => (await import('../helpers/track-engines.ts')).trackingEngines(await importOriginal<typeof import('@semmetree/common')>()));
afterAll(releaseTrackedEngines);

const SCRATCH = join(dirname(fileURLToPath(import.meta.url)), '__scratch__');

async function rebuildAndRender(input: string, grammar: 'typescript' | 'rust' = 'typescript'): Promise<{ source: string; rendered: string }> {
	const source = await emitFactorySourceText(grammar, input, 'rebuild');
	mkdirSync(SCRATCH, { recursive: true });
	const file = join(SCRATCH, `separators-${Math.random().toString(36).slice(2)}.ts`);
	writeFileSync(file, source);
	try {
		const mod = (await import(/* @vite-ignore */ pathToFileURL(file).href)) as { rebuild(): unknown };
		using engine = await createEngine(await languageByName(grammar));
		return { source, rendered: engine.render(mod.rebuild() as never).toString() };
	} finally {
		rmSync(file, { force: true });
	}
}

describe('a printed list keeps the separator its source uses', () => {
	it('names a line break between members and renders it', async () => {
		const { source, rendered } = await rebuildAndRender('type S = {\n  a: number\n  b: number\n}\n');
		expect(source).toContain('separator: ts.kinds.AutomaticSemicolon');
		expect(rendered).not.toContain(';');
	});

	it('names a comma between members and renders it', async () => {
		const { source, rendered } = await rebuildAndRender('type S = { a: number, b: number }\n');
		expect(source).toContain('separator: ts.kinds.Comma');
		expect(rendered).toContain('a: number,');
	});

	it('names no separator for a list that uses the declared default', async () => {
		const { source } = await rebuildAndRender('type S = { a: number; b: number }\n');
		expect(source).not.toContain('separator:');
	});

	it('names no separator for a list whose separator is fixed', async () => {
		const { source, rendered } = await rebuildAndRender('fn f() { let (a, ..) = x; }\n', 'rust');
		expect(source).not.toContain('separator:');
		expect(rendered).toContain('(a, ..)');
	});
});

describe("a rebuild states a list's delimiter only where the source wrote one", () => {
	it('a_rebuild_states_no_delimiter_for_a_list_without_a_trailing_separator', async () => {
		const { source, rendered } = await rebuildAndRender('fn f(a: Vec<Edit>) { g(x, y); h(x, y,); }\n', 'rust');
		expect(withoutLayout(source)).toContain(withoutLayout(".build.typeArguments(rs.build.identifier('Edit'))"));
		expect(source).not.toContain('Delimiter.None');
		expect(source).toContain('delimiter: Delimiter.Trailing');
		expect(rendered).toContain('g(x, y)');
		expect(rendered).toContain('h(x, y,)');
	});
});
