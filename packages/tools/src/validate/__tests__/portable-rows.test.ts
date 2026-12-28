import { describe, expect, it } from 'vitest';
import { collectValidatorFailuresForGrammar, toValidationRun, type GrammarCounts } from '../../commands.ts';
import { buildValidationReport } from '../validation-report.ts';
import { diffValidationReports } from '../report-diff.ts';
import type { PortableRoundTripResult } from '../portable-round-trip.ts';

const none = {
	errors: [],
	astMismatches: [],
	foldedMismatches: [],
	excluded: [],
	refused: [],
	issues: [],
	trivia: [],
	spellingNormalized: [],
	flagReordered: [],
	stored: { slots: 0 }
};

const clean: PortableRoundTripResult = {
	total: 4,
	pass: 4,
	astMatchPass: 4,
	spellingNormalized: 0,
	flagReordered: 0,
	carried: [],
	erred: [],
	armless: [],
	excluded: [],
	errors: [],
	astMismatches: []
};

const countsOf = (portableRoundTrip: PortableRoundTripResult | undefined) =>
	({
		grammar: 'python',
		backend: 'native',
		from: none,
		coverage: none,
		readRenderParse: none,
		readRenderParseShallow: none,
		factoryStorage: none,
		irStorage: none,
		builtRenderParse: none,
		storedLayout: none,
		portableRoundTrip
	}) as unknown as GrammarCounts;

const rowsOf = (portableRoundTrip: PortableRoundTripResult | undefined) => collectValidatorFailuresForGrammar(countsOf(portableRoundTrip));

describe('the validation report rows of the portable round trip', () => {
	it('has none for a clean round trip, nor for a grammar without a portable surface', () => {
		expect(rowsOf(clean)).toEqual([]);
		expect(rowsOf(undefined)).toEqual([]);
	});

	it('has a row per entry that fails and per entry whose tree differs, with the step it stopped at', () => {
		const rows = rowsOf({
			...clean,
			errors: [{ entry: 'Calls', stage: 'build', message: 'no form' }],
			astMismatches: [{ entry: 'Lists', stage: 'ast', message: 'child 1', rendered: '[1]' }]
		});
		expect(rows).toEqual([
			{ entry: 'Calls', stage: 'portable-round-trip', code: 'portable-round-trip-error', severity: 'error', label: 'Calls (build)', message: 'no form' },
			{
				entry: 'Lists',
				stage: 'portable-round-trip-ast-mismatch',
				code: 'portable-round-trip-ast-mismatch',
				severity: 'error',
				label: 'Lists (ast)',
				message: 'child 1',
				rendered: '[1]'
			}
		]);
	});

	it('has an info row per node an entry keeps whole, naming its kind and reason, and tells a kept error apart', () => {
		const rows = rowsOf({
			...clean,
			carried: [
				{
					entry: 'Strings',
					carries: [
						{ kind: 'interpolation', reason: 'modifiers', modifiers: ['debug'] },
						{ kind: 'string', reason: 'readOnly' }
					]
				}
			],
			erred: [{ entry: 'Broken', carries: [{ kind: 'call', reason: 'error' }] }]
		});
		expect(rows.map(({ entry, kind, code, severity, message }) => ({ entry, kind, code, severity, message }))).toEqual([
			{ entry: 'Strings', kind: 'interpolation', code: 'portable-round-trip-carried', severity: 'info', message: 'modifiers' },
			{ entry: 'Strings', kind: 'string', code: 'portable-round-trip-carried', severity: 'info', message: 'readOnly' },
			{ entry: 'Broken', kind: 'call', code: 'portable-round-trip-carried', severity: 'info', message: 'error' }
		]);
		expect(rows[0]).toMatchObject({ modifiers: ['debug'] });
	});

	it('records in the history the nodes kept whole, not the entries that keep one, and none a parse error forces', () => {
		const run = toValidationRun(
			countsOf({
				...clean,
				carried: [
					{
						entry: 'Strings',
						carries: [
							{ kind: 'interpolation', reason: 'modifiers', modifiers: ['debug'] },
							{ kind: 'string', reason: 'readOnly' }
						]
					}
				],
				erred: [{ entry: 'Broken', carries: [{ kind: 'call', reason: 'error' }] }]
			})
		);
		expect(run.portableRoundTripCarriedNodes).toBe(2);
	});

	it('has one info row for the entries whose source does not parse cleanly, with their count, and none under a ceiling', () => {
		const excluded = ['Broken', 'Also broken'].map((entry) => ({ entry, reason: 'parse-error', input: 'x = (' }));
		expect(rowsOf({ ...clean, excluded })).toMatchObject([
			{ code: 'portable-round-trip-excluded', severity: 'info', message: 'parse-error', count: 2, entries: ['Also broken', 'Broken'] }
		]);
	});

	it('shows a tree match gained between two reports as a removed row', () => {
		const mismatch = { entry: 'Lists', stage: 'ast', message: 'child 1' } as const;
		const report = (result: PortableRoundTripResult) => buildValidationReport({}, { python: rowsOf(result) });
		const diff = diffValidationReports(report({ ...clean, astMatchPass: 3, astMismatches: [mismatch] }), report(clean));
		expect(diff.added).toEqual([]);
		expect(diff.removed).toMatchObject([{ grammar: 'python', code: 'portable-round-trip-ast-mismatch', entry: 'Lists' }]);
	});
});
