import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { FULL_PIPELINE_TIMEOUT } from '../../__tests__/helpers/timeouts.ts';
import { bindingsPath } from '../../bindings/facts.ts';
import { generate } from '../generate.ts';
import { GrammarDiagnosticError, unexpectableExpectEntries } from '../diagnostics/grammar-diagnostics.ts';

const SELF_TEXT_CLAIM = '((type_identifier) @type.primitive.boolean (#eq? @type.primitive.boolean "bool"))';

vi.mock('../../bindings/input.ts', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../../bindings/input.ts')>();
	return {
		...actual,
		grammarInput: async (...[grammar, raw, record, scmPath, vocabulary]: Parameters<typeof actual.grammarInput>) => {
			const claimed = join(mkdtempSync(join(tmpdir(), 'sittir-stepless-')), 'bindings.scm');
			writeFileSync(claimed, `${readFileSync(scmPath ?? bindingsPath(grammar), 'utf8')}\n${SELF_TEXT_CLAIM}\n`);
			return actual.grammarInput(grammar, raw, record, claimed, vocabulary);
		}
	};
});

const failureOf = (allowDiagnostics?: ReadonlySet<string>): Promise<unknown> =>
	generate({ grammar: 'go', outputDir: 'unused', ...(allowDiagnostics === undefined ? {} : { allowDiagnostics }) }).then(
		() => undefined,
		(error: unknown) => error
	);

describe('generate on a claim that tests the claimed node\'s own text', () => {
	it('halts, naming the path and the kind, since its preset takes no step', async () => {
		const failure = await failureOf();
		expect(failure).toBeInstanceOf(GrammarDiagnosticError);
		const refused = (failure as GrammarDiagnosticError).diagnostics.filter(({ code }) => code === 'portable-preset-stepless');
		expect(refused.length).toBeGreaterThan(0);
		expect(refused.every(({ ownerKind, canProceed }) => ownerKind === 'type_identifier' && canProceed === false)).toBe(true);
		expect(refused.some(({ message }) => message.startsWith('type.primitive.boolean:'))).toBe(true);
	}, FULL_PIPELINE_TIMEOUT);

	it('passes the check when the run allows its code by name', async () => {
		const failure = await failureOf(new Set(['portable-preset-stepless']));
		const codes = failure instanceof GrammarDiagnosticError ? failure.codes : [];
		expect(codes).not.toContain('portable-preset-stepless');
	}, FULL_PIPELINE_TIMEOUT);

	it('cannot be expected by a grammar, as no refused portable code can', () => {
		const expected = { 'portable-preset-stepless': ['type_identifier'], 'portable-presence-unflagged': ['type_identifier'] };
		expect(unexpectableExpectEntries('go', expected).map((record) => record.details?.code)).toEqual(Object.keys(expected));
	});
});
