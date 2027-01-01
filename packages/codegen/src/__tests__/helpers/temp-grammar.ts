import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { evaluateSemmetreeGrammar, type FixtureLayers } from './semmetree-grammar.ts';
import type { RawGrammar } from '../../compiler/types.ts';
import type { ProjectedGrammar } from '../../dsl/verbs/effects.ts';

export async function evaluateTempGrammar(upstream: { extras: string; rules: string; externals?: string; word?: string; name?: string; supertypes?: string }, config: string, layers: FixtureLayers = {}): Promise<ProjectedGrammar<RawGrammar>> {
	const dir = mkdtempSync(join(tmpdir(), 'semmetree-temp-grammar-'));
	try {
		const base = join(dir, 'base.js');
		writeFileSync(
			base,
			`module.exports = grammar({ name: '${upstream.name ?? 'demo'}', extras: ($) => [${upstream.extras}], externals: ($) => [${upstream.externals ?? ''}], ${upstream.supertypes === undefined ? '' : `supertypes: ($) => [${upstream.supertypes}], `}${upstream.word === undefined ? '' : `word: ($) => $.${upstream.word}, `}rules: { source: ($) => repeat($.word), word: () => /[a-z]+/, ${upstream.rules} } });\n`
		);
		return await evaluateSemmetreeGrammar(base, upstream.name === undefined ? 'demo' : '', config, undefined, layers);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}
