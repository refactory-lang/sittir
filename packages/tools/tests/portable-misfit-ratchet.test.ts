import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allGrammars, grammarPackageDir } from '@semmetree/codegen/grammars';
import { PORTABLE_MAP_FILE } from '@semmetree/model/grammars';
import { VOCABULARY_DIR } from '@semmetree/codegen/bindings';
import { misfitsOf, portableMisfits } from '../src/portable/misfits.ts';

const CEILING: Readonly<Record<string, number>> = JSON.parse(readFileSync(new URL('./portable-misfits.ceiling.json', import.meta.url), 'utf8'));

const synthetic = (map: string, admitted: string): string =>
	[
		`import type * as V from '${join(VOCABULARY_DIR, 'index.ts')}';`,
		`export interface ${map} extends V.GrammarMap {`,
		'\treadonly features: V.PythonFeatures;',
		`\treadonly overrides: { readonly 'expression.call': { readonly callee: ${admitted} } };`,
		'\treadonly inputs: {};',
		'}',
		''
	].join('\n');

describe('portable misfit ratchet', () => {
	it('counts a synthetic misfit: an override admitting a kind outside its default', () => {
		const tsconfig = join(grammarPackageDir('python'), 'tsconfig.json');
		expect(misfitsOf('Fitting', './fitting.ts', tsconfig, { 'fitting.ts': synthetic('Fitting', 'V.Expression.Member<Fitting>') })).toEqual([]);
		expect(misfitsOf('Wider', './wider.ts', tsconfig, { 'wider.ts': synthetic('Wider', 'V.Expression.Member<Wider> | V.Clause.Catch<Wider>') })).toEqual(['expression.call.callee']);
	}, 60_000);

	it('holds a ceiling for every grammar with a portable map', () => {
		const mapped = allGrammars().filter((grammar) => existsSync(join(grammarPackageDir(grammar), 'src', PORTABLE_MAP_FILE)));
		expect(Object.keys(CEILING).sort()).toEqual([...mapped].sort());
	});

	for (const [grammar, ceiling] of Object.entries(CEILING))
		it(`${grammar}: ${ceiling} misfits`, () => {
			const misfits = portableMisfits(grammar);
			const shown = misfits.join('\n');
			expect(misfits.length, misfits.length < ceiling ? `${grammar} fell to ${misfits.length}: lower its ceiling\n${shown}` : `${grammar} rose above its ceiling\n${shown}`).toBe(ceiling);
		}, 150_000);
});
