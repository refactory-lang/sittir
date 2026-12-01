import { isEmptyChoice } from '../../dsl/rule-patterns.ts';
import type { GrammarDiagnostic } from '../../types/diagnostics.ts';
import type { RuleAnnotations } from '../../types/rule.ts';
import type { EmptyChoice, RawGrammar } from '../types.ts';
import { rulePositionsOf } from './rule-positions.ts';

export function emptyChoicesOf(rules: Readonly<Record<string, unknown>>): EmptyChoice[] {
	const sites = rulePositionsOf(rules, (node) => (isEmptyChoice(node) ? [''] : (node.annotations as RuleAnnotations | undefined)?.emptyChoices)).flatMap(({ ownerKind, path, found }) =>
		found.map((at) => ({ ownerKind, path: path === '' ? at : at === '' ? path : `${path}/${at}` }))
	);
	return sites.filter(({ ownerKind, path }, i) => sites.findIndex((site) => site.ownerKind === ownerKind && site.path === path) === i);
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
