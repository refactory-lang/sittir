import { beforeAll, describe, expect, it } from 'vitest';
import { readVocabularySource, VOCABULARY_DIR } from '@sittir/codegen/bindings';
import { languagePaths, type LanguagePaths } from '../../src/vocabulary/builds.ts';

const FLOOR: Readonly<Record<string, number>> = { csharp: 549, go: 165, java: 194, python: 183, rust: 330, typescript: 307 };

describe('the paths a language builds', () => {
	let languages: readonly LanguagePaths[];
	beforeAll(async () => {
		languages = await languagePaths(await readVocabularySource(VOCABULARY_DIR));
	}, 60_000);

	it('are counted for every language that has a portable surface', () => {
		expect(languages.map(({ grammar }) => grammar)).toEqual(Object.keys(FLOOR));
	});

	it('number no fewer than they did, so no path loses a builder unnoticed', () => {
		expect(languages.filter(({ grammar, built }) => built.size < FLOOR[grammar]!).map(({ grammar, built }) => `${grammar} builds ${built.size}`)).toEqual([]);
	});
});
