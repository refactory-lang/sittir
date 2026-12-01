import { isEmptyChoice } from '../../dsl/rule-patterns.ts';
import type { GrammarDiagnostic } from '../../types/diagnostics.ts';
import type { EmptyChoice, RawGrammar } from '../types.ts';
import { rulePositionsOf } from './rule-positions.ts';

export function emptyChoicesOf(rules: Readonly<Record<string, unknown>>, authored: readonly EmptyChoice[] = []): EmptyChoice[] {
	const found = rulePositionsOf(rules, (node) => (isEmptyChoice(node) ? true : undefined)).map(({ ownerKind, path }) => ({ ownerKind, path }));
	const seen = new Set<string>();
	return [...authored, ...found].filter(({ ownerKind, path }) => {
		const key = `${ownerKind}\0${path}`;
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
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
