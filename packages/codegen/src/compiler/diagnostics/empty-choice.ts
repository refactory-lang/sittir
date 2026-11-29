import { isEmptyChoice } from '../../dsl/rule-patterns.ts';
import type { GrammarDiagnostic } from '../../types/diagnostics.ts';
import type { EmptyChoice, RawGrammar } from '../types.ts';

interface RuleNode {
	readonly type?: unknown;
	readonly members?: unknown;
	readonly content?: unknown;
}

const isNode = (value: unknown): value is RuleNode => typeof value === 'object' && value !== null && !Array.isArray(value);
const within = (path: string, step: string): string => (path === '' ? step : `${path}/${step}`);

export function emptyChoicesOf(rules: Readonly<Record<string, unknown>>): EmptyChoice[] {
	const found: EmptyChoice[] = [];
	const visit = (rule: unknown, ownerKind: string, path: string): void => {
		if (!isNode(rule)) return;
		const members: readonly unknown[] = Array.isArray(rule.members) ? rule.members : [];
		if (isEmptyChoice(rule)) found.push({ ownerKind, path });
		members.forEach((member, index) => visit(member, ownerKind, within(path, `members.${index}`)));
		if (rule.content !== undefined) visit(rule.content, ownerKind, within(path, 'content'));
	};
	for (const [ownerKind, rule] of Object.entries(rules)) visit(rule, ownerKind, '');
	return found;
}

export function emptyChoiceRecords(raw: Pick<RawGrammar, 'name' | 'emptyChoices'>): GrammarDiagnostic[] {
	return (raw.emptyChoices ?? []).map(({ ownerKind, path }) => ({
		scope: 'grammar',
		code: 'empty-choice',
		severity: 'fail',
		grammar: raw.name,
		ownerKind,
		message: `'${ownerKind}' holds an empty choice at ${path === '' ? 'its root' : `'${path}'`}: tree-sitter reads it as matching nothing, and sittir reads it as matching the empty string`,
		proposal: 'Write blank() for an alternative that matches the empty string, or remove the choice.',
		canProceed: false,
		details: { path }
	}));
}
