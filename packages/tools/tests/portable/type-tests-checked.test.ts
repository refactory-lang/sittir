import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PORTABLE_FITS_TEST, allGrammars, grammarPackageDir } from '@semmetree/codegen/grammars';

const MISFITS: Readonly<Record<string, number>> = JSON.parse(readFileSync(new URL('../portable-misfits.ceiling.json', import.meta.url), 'utf8'));

interface TsConfig {
	readonly include: readonly string[];
	readonly exclude: readonly string[];
}

describe("a package's type-check", () => {
	it.each(allGrammars())('%s: checks every type test, leaving out only the fit test of a map with known misfits', (grammar) => {
		const { include, exclude } = JSON.parse(readFileSync(join(grammarPackageDir(grammar), 'tsconfig.json'), 'utf8')) as TsConfig;
		expect(include).toContain('tests');
		expect(exclude).toEqual(['node_modules', 'dist', ...((MISFITS[grammar] ?? 0) > 0 ? [PORTABLE_FITS_TEST] : [])]);
	});

	it('reads the fit test the generator writes for each grammar with a portable map', () => {
		for (const grammar of Object.keys(MISFITS)) expect(readdirSync(join(grammarPackageDir(grammar as never), 'tests')).map((name) => `tests/${name}`)).toContain(PORTABLE_FITS_TEST);
	});
});
