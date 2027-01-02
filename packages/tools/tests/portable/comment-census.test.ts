import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { probeDiagnostics } from '@semmetree/codegen';
import { REPO_ROOT, allGrammars, grammarPackageDir } from '@semmetree/codegen/grammars';
import { loadCorpusEntries } from '@semmetree/codegen/corpus';
import { PORTABLE_MAP_FILE } from '@semmetree/model/grammars';
import type { Language, PortableLanguageAPI } from '@semmetree/types';
import { languageByName } from '../../src/languages.ts';
import { functionsByPath, readsByPath } from '../../src/portable/input-census.ts';

const MARK = 'zzc';
const SIDES = ['leading', 'trailing', 'inner'] as const;
const READS_PER_PATH = 3;
const REFUSALS = /holds? no comments?\b|takes no \$trivia|can't be written here|is not empty/;

interface Engine extends Disposable {
	readonly build: { file(structure: object): unknown };
	parse(source: string): unknown;
	project(node: unknown): unknown;
	render(node: unknown): { toString(): string };
}

interface Parsed {
	readonly $query: () => { readonly $descendants: Iterable<Parsed> };
}

type Outcome = { readonly text: string } | { readonly refusal: string };

describe.each(['arena', 'object'] as const)('a comment given to any path the portable build takes is written or refused by name, in %s storage', (nodeStorage) => {
	const mapped = allGrammars().filter((grammar) => existsSync(join(grammarPackageDir(grammar), 'src', PORTABLE_MAP_FILE)));

	it.each(mapped)('%s', async (grammar) => {
		const language = (await languageByName(grammar)) as Language<PortableLanguageAPI>;
		using strict = (await createEngine(language, { api: 'strict' })) as unknown as Engine;
		using portable = (await createEngine(language, { api: 'portable' as 'strict', nodeStorage })) as unknown as Engine;
		const reads = readsByPath(
			loadCorpusEntries(grammar).flatMap(({ source }) => {
				const root = strict.parse(source) as Parsed;
				return [root, ...root.$query().$descendants].map((node) => portable.project(node));
			})
		);
		const functions = functionsByPath(portable.build);
		const comment = { $path: functions.has('comment.block') ? 'comment.block' : 'comment.line', $value: MARK };
		const outcome = (make: () => unknown): Outcome => {
			try {
				return { text: String(portable.render(make())) };
			} catch (error) {
				return { refusal: (error as Error).message };
			}
		};
		const wrong = new Set<string>();
		let written = 0;
		for (const [path, build] of functions) {
			for (const sample of [...(reads.get(path) ?? []).slice(0, READS_PER_PATH), { $path: path }]) {
				const { $trivia: _, ...plain } = sample as { readonly $path: string; readonly $trivia?: unknown };
				const places: readonly (readonly [string, (value: unknown) => unknown])[] = [
					['on its own', build],
					['as a statement', (value) => portable.build.file({ $path: 'file', statements: [value] })],
					['as an argument', (value) => portable.build.file({ $path: 'file', statements: [{ $path: 'expression.call', callee: 'g', arguments: [value] }] })]
				];
				for (const [place, make] of places) {
					if ('refusal' in outcome(() => make(plain))) continue;
					for (const side of SIDES) {
						const found = outcome(() => make({ ...plain, $trivia: { [side]: [comment] } }));
						if ('refusal' in found) {
							if (!REFUSALS.test(found.refusal)) wrong.add(`${path} ${place}, ${side}: ${found.refusal.split('\n')[0]}`);
						} else if (found.text.includes(MARK)) written++;
						else wrong.add(`${path} ${place}, ${side}: dropped`);
					}
				}
			}
		}
		expect(written).toBeGreaterThan(0);
		expect([...wrong].sort()).toEqual([]);
	}, 150_000);
});

describe("a comment holds no comments", () => {
	it('by the type of a build input', () => {
		const dir = grammarPackageDir('typescript');
		const source = [
			`import { portableBuild as build } from '${join(dir, 'src/portable/build.ts')}';`,
			`build.comment.line({ $path: 'comment.line', $value: 'x', $trivia: {} });`,
			`build.comment.line({ $path: 'comment.line', $value: 'x' });`,
			`const held = { $path: 'comment.line' as const, $value: 'x', $trivia: {} };`,
			`build.comment.line(held);`,
			`build.file({ $path: 'file', statements: [], $trivia: { inner: [held] } });`,
			`const plain = { $path: 'comment.line' as const, $value: 'x' };`,
			`build.file({ $path: 'file', statements: [], $trivia: { inner: [plain] } });`
		].join('\n');
		const refused = [...probeDiagnostics({ extends: join(dir, 'tsconfig.json'), sources: { 'inputs.ts': source } }, REPO_ROOT)];
		expect(refused.map(({ line }) => line)).toEqual([2, 5, 6]);
	}, 150_000);
});
