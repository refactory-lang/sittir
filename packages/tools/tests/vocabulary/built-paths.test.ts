import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { readVocabularySource, VOCABULARY_DIR } from '@semmetree/codegen/bindings';
import { languagePaths, type LanguagePaths } from '../../src/vocabulary/builds.ts';

const BUILT = JSON.parse(readFileSync(new URL('./built-paths.json', import.meta.url), 'utf8')) as Readonly<Record<string, readonly string[]>>;

describe('the paths a language builds', () => {
	let languages: readonly LanguagePaths[];
	beforeAll(async () => {
		languages = await languagePaths(await readVocabularySource(VOCABULARY_DIR));
	}, 60_000);

	it('are listed for every language that has a portable surface', () => {
		expect(languages.map(({ grammar }) => grammar)).toEqual(Object.keys(BUILT));
	});

	it('still hold every listed path, so none loses its builder unnoticed', () => {
		expect(languages.flatMap(({ grammar, built }) => (BUILT[grammar] ?? []).filter((path) => !built.has(path)).map((path) => `${grammar}: ${path}`))).toEqual([]);
	});
});
