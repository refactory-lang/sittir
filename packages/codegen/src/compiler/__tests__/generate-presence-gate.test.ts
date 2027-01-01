import { describe, expect, it, vi } from 'vitest';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';
import type { GrammarInput } from '../../bindings/routes.ts';
import { generate } from '../../generate.ts';
import { GrammarDiagnosticError } from '../diagnostics/grammar-diagnostics.ts';

const UNFLAGGED = 'async';

const withoutFlag = (input: GrammarInput): GrammarInput => ({
	...input,
	bindings: {
		...input.bindings,
		modifiersByPath: new Map([...(input.bindings.modifiersByPath ?? new Map<string, ReadonlySet<string>>())].map(([path, flags]) => [path, new Set([...flags].filter((flag) => flag !== UNFLAGGED))]))
	}
});

vi.mock('../../bindings/input.ts', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../../bindings/input.ts')>();
	return {
		...actual,
		grammarInput: async (...args: Parameters<typeof actual.grammarInput>) => {
			const input = await actual.grammarInput(...args);
			return input === undefined ? undefined : withoutFlag(input);
		}
	};
});

const failureOf = (allowDiagnostics?: ReadonlySet<string>): Promise<unknown> =>
	generate({ grammar: 'python', outputDir: 'unused', ...(allowDiagnostics === undefined ? {} : { allowDiagnostics }) }).then(
		() => undefined,
		(error: unknown) => error
	);

describe('generate on a presence slot routed as a slot, not a modifier', () => {
	it('halts, naming the slot', async () => {
		const failure = await failureOf();
		expect(failure).toBeInstanceOf(GrammarDiagnosticError);
		const refused = (failure as GrammarDiagnosticError).diagnostics.filter(({ code }) => code === 'portable-presence-unflagged');
		expect(refused.length).toBeGreaterThan(0);
		expect(refused.every(({ slotName, canProceed }) => slotName === UNFLAGGED && canProceed === false)).toBe(true);
	}, FULL_PIPELINE_TIMEOUT);

	it('passes the check when the run allows its code by name', async () => {
		const failure = await failureOf(new Set(['portable-presence-unflagged']));
		const codes = failure instanceof GrammarDiagnosticError ? failure.codes : [];
		expect(codes).not.toContain('portable-presence-unflagged');
	}, FULL_PIPELINE_TIMEOUT);
});
