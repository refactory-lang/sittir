import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { evaluate } from '../../codegen/src/dsl/evaluate.ts';
import { evaluateTempGrammar } from '../../codegen/src/__tests__/helpers/temp-grammar.ts';
import { predictedIdTablesOf } from '../../codegen/src/dsl/symbol-table.ts';
import { NO_FILE_TYPES } from '../../codegen/src/compiler/upstream-file-types.ts';
import { diagnoseEvaluated, run } from '../src/inspect/grammar-diagnostics.ts';

const RULE_CAUSE_FIXTURE = resolve(__dirname, '../../codegen/src/__tests__/fixtures/rule-cause-grammar.ts');

describe('tool grammar-diagnostics runs the gate generation runs', () => {
	let stdout: string[];
	let stderr: string[];
	beforeEach(() => {
		stdout = [];
		stderr = [];
		vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => (stdout.push(String(chunk)), true));
		vi.spyOn(process.stderr, 'write').mockImplementation((chunk) => (stderr.push(String(chunk)), true));
	});
	afterEach(() => vi.restoreAllMocks());

	it('reports the rule-cause records that block the fixture and exits 1', async () => {
		const evaluated = await evaluate(RULE_CAUSE_FIXTURE, NO_FILE_TYPES);
		expect(await diagnoseEvaluated('rule_cause', evaluated, predictedIdTablesOf(evaluated))).toBe(1);
		expect(stdout.join('')).toMatch(/rule-cause-missing/);
		expect(stdout.join('')).not.toMatch(/No grammar diagnostics/);
		expect(stderr.join('')).toMatch(/rule_cause: generation is blocked by \d+ diagnostic\(s\): .*rule-cause-missing/);
	}, 60_000);

	it('reports the render-as-entry records the surface side adds and exits 1', async () => {
		const evaluated = await evaluateTempGrammar(
			{ extras: '', externals: '$.tok_open, $.tok_close', rules: 'source: ($) => repeat(choice($.word, $.group)), group: ($) => seq($.tok_open, $.word, $.tok_close)' },
			''
		);
		expect(await diagnoseEvaluated('demo', evaluated, predictedIdTablesOf(evaluated))).toBe(1);
		expect(stdout.join('')).toMatch(/render-as-entry-missing {2}tok_open/);
		expect(stdout.join('')).toMatch(/render-as-entry-missing {2}tok_close/);
		expect(stderr.join('')).toMatch(/demo: generation is blocked by 2 diagnostic\(s\): render-as-entry-missing/);
	}, 60_000);

	it('reports the render-as-entry records beside a compiler blocker', async () => {
		const evaluated = await evaluateTempGrammar(
			{ extras: '', externals: '$.tok_open, $.tok_close', rules: "source: ($) => repeat(choice($.word, $.group, $.bare)), group: ($) => seq($.tok_open, $.word, $.tok_close), bare: ($) => seq('a', $._hid), _hid: () => /x+/" },
			''
		);
		expect(await diagnoseEvaluated('demo', evaluated, predictedIdTablesOf(evaluated))).toBe(1);
		expect(stdout.join('')).toMatch(/render-as-entry-missing {2}tok_open/);
		expect(stdout.join('')).toMatch(/hidden-terminal-nonliteral/);
		expect(stderr.join('')).toMatch(/generation is blocked by 3 diagnostic\(s\): hidden-terminal-nonliteral, render-as-entry-missing/);
	}, 60_000);

	it('exits 0 for a grammar generation accepts', async () => {
		expect(await run({ grammar: 'python' })).toBe(0);
		expect(stderr.join('')).not.toMatch(/generation is blocked/);
	}, 120_000);
});
