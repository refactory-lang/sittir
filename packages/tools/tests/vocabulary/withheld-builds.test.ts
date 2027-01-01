import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { VOCABULARY_DIR } from '@semmetree/codegen/bindings';
import type { WithheldReport } from '../../src/vocabulary/builds.ts';
import { WITHHELD_BUILDS } from '../../src/vocabulary/write.ts';

const CEILING: Readonly<Record<string, number>> = { csharp: 26, go: 12, java: 36, python: 9, rust: 11, typescript: 6 };

const UNBUILT_BY_ANY_CEILING = 135;

const { builtByNone, builtByOthers } = JSON.parse(readFileSync(join(VOCABULARY_DIR, WITHHELD_BUILDS), 'utf8')) as WithheldReport;

describe('the paths nothing is built at or beneath in any language', () => {
	it('number no more than they did, so a path cannot lose its only builder unnoticed', () => {
		expect(builtByNone.unbuilt.length).toBeLessThanOrEqual(UNBUILT_BY_ANY_CEILING);
	});
});

describe('the paths a language does not build and another with the feature does', () => {
	it('are counted for every language that has a portable surface', () => {
		expect(Object.keys(builtByOthers).sort()).toEqual(Object.keys(CEILING));
	});

	it.each(Object.entries(builtByOthers))('number no more for %s than they did', (language, { refinedOnly, unbuilt }) => {
		expect(refinedOnly.length + unbuilt.length).toBeLessThanOrEqual(CEILING[language]!);
	});
});
