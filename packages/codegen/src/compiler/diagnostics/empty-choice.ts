import { isEmptyChoice } from '../../dsl/rule-patterns.ts';
import type { GrammarDiagnostic } from '../../types/diagnostics.ts';
import type { EmptyChoice, RawGrammar } from '../types.ts';
import { rulePositionsOf, type RuleNode, type RulePosition } from './rule-positions.ts';

export function emptyChoicePositionsOf(rules: Readonly<Record<string, unknown>>): RulePosition<RuleNode>[] {
	return rulePositionsOf(rules, (node) => (isEmptyChoice(node) ? node : undefined));
}

export function emptyChoicesOf(rules: Readonly<Record<string, unknown>>, lost: readonly EmptyChoice[] = []): EmptyChoice[] {
	const sites = [...lost, ...emptyChoicePositionsOf(rules).map(({ ownerKind, path }) => ({ ownerKind, path }))];
	return sites.filter(({ ownerKind, path }, i) => sites.findIndex((site) => site.ownerKind === ownerKind && site.path === path) === i);
}

export function lostEmptyChoices(
	positions: readonly RulePosition<RuleNode>[],
	rules: Readonly<Record<string, unknown>>,
	output: Readonly<Record<string, unknown>>
): EmptyChoice[] {
	if (positions.length === 0) return [];
	const deficit = positions.length - emptyChoicePositionsOf(output).length;
	if (deficit <= 0) return [];
	const held = emptyChoicePositionsOf(rules);
	if (positions.length - held.length !== deficit) return [];
	const given = occurrences(positions);
	const kept = occurrences(held);
	if ([...kept].some(([node, count]) => count < (given.get(node) ?? 0))) return [];
	const lost = positions.filter((position) => !kept.has(position.found));
	return lost.length === deficit ? lost.map(({ ownerKind, path }) => ({ ownerKind, path })) : [];
}

function occurrences(positions: readonly RulePosition<RuleNode>[]): Map<RuleNode, number> {
	const counts = new Map<RuleNode, number>();
	for (const { found } of positions) counts.set(found, (counts.get(found) ?? 0) + 1);
	return counts;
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
