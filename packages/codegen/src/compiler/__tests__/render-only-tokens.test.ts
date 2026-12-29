import { describe, expect, it } from 'vitest';
import { allGrammars, grammarPackage } from '../../grammars.ts';
import { compileGrammar } from '../compile.ts';
import { AssembledLexedPattern, storageNodeOf } from '../model/node-map.ts';

const RENDER_ONLY: Readonly<Record<string, readonly string[]>> = {
	csharp: ['interpolation_close_brace', 'interpolation_end_quote', 'interpolation_open_brace', 'interpolation_raw_start', 'interpolation_start_quote', 'interpolation_verbatim_start', 'raw_string_end', 'raw_string_start'],
	go: [],
	java: [],
	python: ['string_end', 'string_start'],
	regex: [],
	rust: ['float_literal', 'raw_string_literal_end', 'raw_string_literal_start'],
	scm: [],
	typescript: []
};

const RULED_EXTERNALS: Readonly<Record<string, readonly string[]>> = {
	python: ['comment'],
	typescript: ['escape_sequence']
};

async function lexedOf(grammar: string): Promise<readonly AssembledLexedPattern[]> {
	const { nodeMap } = await compileGrammar({ package: grammarPackage(grammar) });
	return [...nodeMap.nodes.values()].map((node) => storageNodeOf(node)).filter((node): node is AssembledLexedPattern => node instanceof AssembledLexedPattern);
}

describe('a lexed token is render-only when the external scanner makes it from no rule of the grammar', () => {
	for (const grammar of allGrammars()) {
		it(`${grammar}: only the scanner tokens whose interior renderAs authors`, async () => {
			const lexed = await lexedOf(grammar);
			expect(lexed.filter((token) => token.renderOnly).map((token) => token.kind).sort()).toEqual(RENDER_ONLY[grammar] ?? []);
			for (const kind of RULED_EXTERNALS[grammar] ?? []) expect(lexed.find((token) => token.kind === kind)?.renderOnly).toBe(false);
		});
	}
});
