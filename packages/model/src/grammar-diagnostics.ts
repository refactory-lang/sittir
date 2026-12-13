import type { GrammarDiagnostic } from './diagnostics.ts';

export type DiagnosticFloors = Readonly<Record<string, readonly string[]>> | undefined;

export function blockedRecords(
	records: readonly GrammarDiagnostic[],
	floors: DiagnosticFloors,
	allow: ReadonlySet<string> = new Set()
): GrammarDiagnostic[] {
	return records.filter(
		(record) =>
			record.canProceed === false && !allow.has(record.code) && !isExpectedDiagnostic(floors, record.code, record.ownerKind)
	);
}

export function isExpectedDiagnostic(
	expectDiagnostics: Readonly<Record<string, readonly string[]>> | undefined,
	code: string,
	ownerKind: string | undefined
): boolean {
	if (ownerKind === undefined) return false;
	return (expectDiagnostics?.[code] ?? []).includes(ownerKind);
}

export function formatGrammarDiagnostics(diagnostics: readonly GrammarDiagnostic[]): string {
	if (diagnostics.length === 0) return 'No grammar diagnostics.';
	return diagnostics
		.map(
			(d) =>
				`[${d.severity}] ${d.code}  ${d.ownerKind ?? '-'}.${d.slotName ?? '-'}\n  ${d.message}${d.proposal !== undefined ? `\n  Proposal: ${d.proposal}` : ''}`
		)
		.join('\n');
}
