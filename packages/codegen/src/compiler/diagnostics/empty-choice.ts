import { emptyChoiceIdentity, emptyChoicesAt } from '../../dsl/annotations.ts';
import { isEmptyChoice } from '../../dsl/rule-patterns.ts';
import type { GrammarDiagnostic } from '@semmetree/model/diagnostics';
import type { EmptyChoice, RawGrammar } from '../types.ts';
import { isRuleNode, rulePositionsOf } from './rule-positions.ts';

export function emptyChoicesOf(rules: Readonly<Record<string, unknown>>): EmptyChoice[] {
	const recordsOf = (node: unknown): readonly string[] => (isEmptyChoice(node) ? [emptyChoiceIdentity(node as object)] : isRuleNode(node) ? emptyChoicesAt(node) : []);
	const sites = rulePositionsOf(rules, (node) => (recordsOf(node).length > 0 ? node : undefined)).flatMap(({ ownerKind, path, found }) =>
		recordsOf(found).map((record) => ({ ownerKind, path, record }))
	);
	return sites
		.filter(({ ownerKind, path, record }, i) => sites.findIndex((site) => site.ownerKind === ownerKind && site.path === path && site.record === record) === i)
		.map(({ ownerKind, path }) => ({ ownerKind, path }));
}

export function emptyChoiceRecords(raw: Pick<RawGrammar, 'name' | 'emptyChoices'>): GrammarDiagnostic[] {
	return (raw.emptyChoices ?? []).map(({ ownerKind, path }) => ({
		scope: 'grammar',
		code: 'empty-choice',
		severity: 'fail',
		grammar: raw.name,
		ownerKind,
		message: `'${ownerKind}' holds an empty choice at ${path === '' ? 'its root' : `'${path}'`}: tree-sitter reads it as matching nothing, and semmetree reads it as matching the empty string`,
		proposal: 'Write blank() for an alternative that matches the empty string, or remove the choice.',
		canProceed: false,
		details: { path }
	}));
}
