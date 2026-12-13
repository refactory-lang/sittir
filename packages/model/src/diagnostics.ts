import type { RuleId, Rule } from './rule.ts';

export type Severity = 'error' | 'warning' | 'info' | 'fail';

export interface Diagnostic {
	readonly code: string;
	readonly severity: Severity;
	readonly message: string;
	readonly canProceed: boolean;
	readonly proposal?: string;
	readonly details?: Record<string, unknown>;
}

export interface GrammarDiagnostic<TRule = Rule> extends Diagnostic {
	readonly scope: 'grammar';
	readonly grammar: string;
	readonly ownerKind?: string;
	readonly slotName?: string;
	readonly ruleId?: RuleId;
	readonly subject?: TRule;
}
