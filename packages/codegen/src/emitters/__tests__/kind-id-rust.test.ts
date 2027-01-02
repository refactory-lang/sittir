import { describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { evaluate } from '../../dsl/evaluate.ts';
import { collectGeneratedKindEntries, predictedIdTablesOf } from '../../dsl/symbol-table.ts';
import { NO_FILE_TYPES } from '@semmetree/model/upstream-file-types';
import { decidedKindOf, kindIdsEmitInput, relaxedWordTokenIds } from '../kind-id-rust.ts';
import { collectKindEntries } from '../../compiler/model/kind-discriminant.ts';
import { relaxedKeywordsOf } from '../../compiler/model/reserved-wordsets.ts';
import { compileGrammar } from '../../compiler/compile.ts';
import { grammarPackage } from '../../grammars.ts';
import type { GrammarName } from '@semmetree/model/grammars';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';

async function emittedKindIds(grammar: GrammarName) {
	const { nodeMap, generatedIdTables } = await compileGrammar({ package: grammarPackage(grammar) });
	const entries = collectKindEntries(nodeMap, generatedIdTables);
	const idOf = (kind: string): number => {
		const id = entries.find((entry) => entry.kind === kind)?.id;
		if (id === undefined) throw new Error(`no kind entry for ${kind}`);
		return id;
	};
	return { input: kindIdsEmitInput({ grammar, nodeMap, generatedIdTables }), idOf, nodeMap };
}

describe('facts the wrap layer owns', () => {
	it(
		'resolves relaxed literals by catalog precedence regardless of row order',
		async () => {
			const { nodeMap } = await emittedKindIds('python');
			expect(relaxedKeywordsOf(nodeMap)).toContain('print');
			const anonymous = { kind: 'print', member: 'Print', id: 22, literalText: 'print', anon: true };
			const literal = {
				kind: 'print_literal',
				member: 'PrintLiteral',
				id: 11,
				literalText: 'print',
				literalRule: true
			};
			const terminal = { kind: 'print_token', member: 'PrintToken', id: 5, literalText: 'print', terminal: true };
			const other = { kind: 'print_branch', member: 'PrintBranch', id: 1, literalText: 'print' };
			for (const entries of [
				[literal, anonymous],
				[anonymous, literal],
				[other, terminal, literal, anonymous],
				[anonymous, literal, terminal, other]
			])
				expect(relaxedWordTokenIds(nodeMap, entries)).toEqual([22]);
			expect(relaxedWordTokenIds(nodeMap, [other, terminal, literal])).toEqual([11]);
			expect(relaxedWordTokenIds(nodeMap, [literal, terminal, other])).toEqual([11]);
			expect(relaxedWordTokenIds(nodeMap, [other, terminal])).toEqual([5]);
			expect(relaxedWordTokenIds(nodeMap, [other])).toEqual([]);
			expect(relaxedWordTokenIds(nodeMap, [])).toEqual([]);
		},
		FULL_PIPELINE_TIMEOUT
	);

	it(
		'decides a token shown as the word as the word, and nothing else shown as it',
		async () => {
			const { nodeMap, generatedIdTables } = await compileGrammar({ package: grammarPackage('csharp') });
			const entries = collectKindEntries(nodeMap, generatedIdTables);
			const idOf = (kind: string): number => entries.find((entry) => entry.kind === kind)!.id;
			const decided = decidedKindOf(nodeMap, { entries, folds: generatedIdTables!.folds });
			const [word, token] = [idOf('identifier'), idOf('_interface_identifier')];
			expect(decided.of(token, word)).toBe(word);
			expect(decided.of(token, token)).toBe(token);
			expect(decided.of(idOf('predefined_type'), word)).toBe(idOf('predefined_type'));
		},
		FULL_PIPELINE_TIMEOUT
	);

	it('reads a rule whose pattern matches one string as a literal kind with that text', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'semmetree-literal-pattern-'));
		const entry = join(dir, 'grammar.js');
		writeFileSync(entry, "module.exports = grammar({ name: 'lines', rules: { source_file: ($) => repeat(seq('x', $.line_end)), line_end: (_) => /\\n/ } });\n");
		try {
			const kinds = collectGeneratedKindEntries(predictedIdTablesOf(await evaluate(entry, NO_FILE_TYPES)));
			expect(kinds.find((each) => each.kind === 'line_end')?.literalText).toBe('\n');
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it(
		'names a kind whose text is a control character by that character',
		async () => {
			const { input } = await emittedKindIds('go');
			expect(input.names.map(({ shown }) => shown)).toContain('\u0000');
		},
		FULL_PIPELINE_TIMEOUT
	);
});
