import type { RuleId, Rule } from '@semmetree/model/rule';
import type { Diagnostic, GrammarDiagnostic } from '@semmetree/model/diagnostics';

export interface CompilerDiagnostic<TSubject = Rule | unknown> extends Diagnostic {
	readonly scope: 'compiler';
	readonly phase: 'evaluate' | 'link' | 'normalize' | 'simplify' | 'assemble' | 'emit';
	readonly ruleId?: RuleId;
	readonly subject?: TSubject;
}

export interface RuntimeDiagnostic extends Diagnostic {
	readonly scope: 'runtime';
	readonly stage: 'render' | 'read' | 'parse';
	readonly nodeId?: string;
	readonly span?: { readonly start: number; readonly end: number };
}

export type AnyDiagnostic = Diagnostic | GrammarDiagnostic | CompilerDiagnostic | RuntimeDiagnostic;

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

export class DiagnosticSink {
	private readonly _items: Diagnostic[] = [];

	emit(d: Diagnostic): void {
		this._items.push(d);
	}

	fail(d: DistributiveOmit<AnyDiagnostic, 'severity' | 'canProceed'>): void {
		this.emit({ ...d, severity: 'fail', canProceed: false });
	}

	warn(d: DistributiveOmit<AnyDiagnostic, 'severity'>): void {
		this.emit({ ...d, severity: 'warning' });
	}

	info(d: DistributiveOmit<AnyDiagnostic, 'severity'>): void {
		this.emit({ ...d, severity: 'info' });
	}

	all(): readonly Diagnostic[] {
		return [...this._items];
	}

	hasBlocking(): boolean {
		return this._items.some((d) => d.severity === 'fail');
	}
}

export class EmitHaltedError extends Error {
	readonly blocking: readonly Diagnostic[];

	readonly records: readonly Diagnostic[];

	constructor(blocking: readonly Diagnostic[], records: readonly Diagnostic[] = []) {
		super(blocking.map((d) => `${d.code}: ${d.message}`).join('\n'));
		this.name = 'EmitHaltedError';
		this.blocking = blocking;
		this.records = records;
	}
}

export const PICK_DIAGNOSTIC_CODES = [
	'portable-pick-undecided',
	'portable-form-product',
	'portable-value-undecided',
	'portable-owner-undecided',
	'portable-token-ambiguous',
	'portable-claim-unplaced',
	'portable-claim-unread',
	'portable-kind-uncaptured',
	'portable-modifier-unwritten',
	'portable-slot-undeclared',
	'portable-slot-unread',
	'portable-kind-armless',
	'portable-kind-unclaimed',
	'portable-value-unshaped',
	'portable-integer-partial',
	'portable-presence-unflagged',
	'portable-preset-stepless',
	'portable-narrowing-intersected',
	'portable-wrapper-seats-differ'
] as const;

export type PickDiagnosticCode = (typeof PICK_DIAGNOSTIC_CODES)[number];
