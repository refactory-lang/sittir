import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { classifierOf, hasKind, portablePathHasFacts } from '@sittir/common/portable';
import { accessedValues, storedValues } from '@sittir/common/portable/utils';
import { REPO_ROOT } from '@sittir/codegen/grammars';
import { loadCorpusEntries } from '@sittir/codegen/corpus';
import type { PortableRows } from '@sittir/types';
import { bootstrapDir, isBootstrapped } from '../../codegen/src/bootstrap/bootstrap.ts';
import type { ProjectionEmitInput } from '../../codegen/src/emitters/overlays/portable/emit/project.ts';
import { readableEntries } from '../../common/src/portable/facts.ts';
import { languageByName } from '../src/languages.ts';

const GRAMMARS = ['python', 'typescript'] as const;

const dir = mkdtempSync(join(tmpdir(), 'sittir-portable-projection-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const rowsOf = async (grammar: string): Promise<PortableRows> => ((await import(join(REPO_ROOT, 'packages', grammar, 'src/portable/index.ts'))) as { rows: PortableRows }).rows;

const inputOf = (grammar: string, rows: PortableRows): ProjectionEmitInput => ({
	grammar,
	imports: { values: '@sittir/common/portable/utils' },
	querySlots: rows.querySlots,
	fixedText: rows.table.fixedText,
	entries: Object.fromEntries(
		Object.entries(rows.table.entries).map(([kind, all]) => {
			const readable = readableEntries(all);
			return [
				kind,
				readable.map((entry, at) => ({
					path: entry.path,
					test: entry.test.map(({ via, plan }) => ({ via, plan })),
					refinedBy: readable.flatMap((other, by) => (by !== at && other.path !== entry.path && portablePathHasFacts(entry.path, other.path) ? [by] : []))
				}))
			];
		})
	)
});

const emitted = (grammar: string, input: ProjectionEmitInput): string => {
	const inputFile = join(dir, `${grammar}.json`);
	const moduleFile = join(dir, `${grammar}-project.ts`);
	const probe = join(dir, `${grammar}-emit.mts`);
	writeFileSync(inputFile, JSON.stringify(input));
	writeFileSync(
		probe,
		[
			"import { readFileSync, writeFileSync } from 'node:fs';",
			`import { emitProjectionInProcess } from ${JSON.stringify(join(REPO_ROOT, 'packages/codegen/src/emitters/overlays/portable/emit/project.ts'))};`,
			`writeFileSync(${JSON.stringify(moduleFile)}, await emitProjectionInProcess(JSON.parse(readFileSync(${JSON.stringify(inputFile)}, 'utf8'))));`,
			''
		].join('\n')
	);
	const { status, stdout, stderr } = spawnSync('pnpm', ['exec', 'tsx', probe], { cwd: REPO_ROOT, env: { ...process.env, TSX_TSCONFIG_PATH: join(REPO_ROOT, 'packages/codegen/tsconfig.pinned.json') }, encoding: 'utf8', timeout: 240_000 });
	expect(status, stdout + stderr).toBe(0);
	return moduleFile;
};

describe.skipIf(!isBootstrapped(bootstrapDir()))('the generated portable reader', () => {
	for (const grammar of GRAMMARS)
		it(`names the path the table's classifier names for every record of the ${grammar} corpus, walked through each slot's stored values`, async () => {
			const rows = await rowsOf(grammar);
			const { pathOf } = (await import(emitted(grammar, inputOf(grammar, rows)))) as { pathOf: (node: unknown) => string | undefined };
			const classify = classifierOf(rows);
			for (const nodeStorage of ['object', 'arena'] as const) {
				using engine = await createEngine(await languageByName(grammar), { api: 'strict', nodeStorage });
				const differ: string[] = [];
				const seen = new Set<object>();
				const visit = (node: unknown): void => {
					if (!hasKind(node) || seen.has(node)) return;
					seen.add(node);
					const want = classify(node);
					const got = pathOf(node);
					if (want !== got) differ.push(`${nodeStorage} kind ${node.$type}: ${want} / ${got}`);
					for (const [accessor, , keyword, storage, , blank, spellings] of rows.querySlots[node.$type] ?? [])
						for (const item of keyword !== undefined || blank !== undefined || spellings !== undefined ? accessedValues(node, accessor) : storedValues(node, accessor, storage)) visit(item);
				};
				for (const { source } of loadCorpusEntries(grammar)) visit(engine.parse(source));
				expect(seen.size).toBeGreaterThan(0);
				expect(differ.slice(0, 8)).toEqual([]);
			}
		}, 300_000);
});
