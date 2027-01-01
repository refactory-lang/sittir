import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { writeSemmetreeGrammarPackage } from '../../__tests__/helpers/semmetree-grammar.ts';
import { evaluateDsl } from '../../dsl/evaluate.ts';
import { resolveGrammarJsPath } from '../../dsl/resolve-grammar.ts';
import { rulesEqual } from '../../dsl/rule-patterns.ts';
import { runTreeSitterCliCapturing } from '../../transpile/tree-sitter-cli.ts';
import type { RuntimeRule } from '@semmetree/model/runtime-shapes';

describe('the DSL builds the rule shapes tree-sitter builds', () => {
	it.each(['python', 'rust', 'typescript', 'scm', 'regex'])('%s matches the grammar.json tree-sitter generates from its entry', async (grammar) => {
		const entry = resolveGrammarJsPath(grammar);
		const out = mkdtempSync(join(tmpdir(), 'dsl-shape-'));
		let shipped: { rules: Record<string, RuntimeRule> };
		try {
			const run = runTreeSitterCliCapturing(['generate', '--no-parser', '-o', out, entry], dirname(entry));
			if (run.status !== 0) throw new Error(`tree-sitter generate failed for ${grammar}: ${run.stderr}`);
			shipped = JSON.parse(readFileSync(join(out, 'grammar.json'), 'utf8')) as { rules: Record<string, RuntimeRule> };
		} finally {
			rmSync(out, { recursive: true, force: true });
		}
		const evaluated = await evaluateDsl(entry);
		expect(Object.keys(evaluated.rules).sort()).toEqual(Object.keys(shipped.rules).sort());
		const divergent = Object.keys(shipped.rules).filter(
			(name) => !rulesEqual(evaluated.rules[name] as RuntimeRule, shipped.rules[name]!)
		);
		expect(divergent).toEqual([]);
	}, 60_000);

	it("hoists a ranked owner's sibling variants in both runtimes, and ranks each form by the owner's levels while a level that shares the owner's name stays one level", async () => {
		const dir = mkdtempSync(join(tmpdir(), 'dsl-shape-ranked-'));
		try {
			writeFileSync(
				join(dir, 'base.js'),
				"module.exports = grammar({ name: 'demo', precedences: ($) => [['object', 'other'], [$.object, $.word]], rules: { source: ($) => repeat(choice($.object, $.word)), object: ($) => prec('object', seq('{', optional($.word), '}')), word: () => /[a-z]+/ } });\n"
			);
			writeSemmetreeGrammarPackage(dir, join(dir, 'base.js'), 'demo', "edits: { object: { '1/0': variant('full'), '1/1': variant('empty') } }");
			const entry = join(dir, '.smtree', 'grammar.js');
			writeFileSync(entry, "export { default } from '../grammar.smtree.ts';\n");
			const out = join(dir, 'out');
			mkdirSync(out);
			const run = runTreeSitterCliCapturing(['generate', '--no-parser', '-o', out, entry], dirname(entry));
			if (run.status !== 0) throw new Error(`tree-sitter generate failed: ${run.stderr}`);
			const shipped = JSON.parse(readFileSync(join(out, 'grammar.json'), 'utf8')) as { rules: Record<string, RuntimeRule>; precedences: unknown[][] };
			const evaluated = await evaluateDsl(join(dir, 'grammar.smtree.ts'));
			expect((shipped.rules.object as { members?: { name?: string }[] }).members?.map((member) => member.name)).toEqual(['object_full', 'object_empty']);
			expect(['object', 'object_full', 'object_empty'].filter((name) => !rulesEqual(evaluated.rules[name] as RuntimeRule, shipped.rules[name]!))).toEqual([]);
			const symbol = (name: string) => ({ type: 'SYMBOL', name });
			expect(shipped.precedences).toEqual([
				[{ type: 'STRING', value: 'object' }, { type: 'STRING', value: 'other' }],
				[symbol('object'), symbol('word')],
				[symbol('object_empty'), symbol('word')],
				[symbol('object_full'), symbol('word')]
			]);
			expect(evaluated.precedences).toEqual(shipped.precedences);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	}, 60_000);
});
