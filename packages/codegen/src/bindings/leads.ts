import type { RawGrammar } from '../compiler/types.ts';
import { lead } from '../dsl/bind.ts';
import { refusalOf, verbCtxOf } from '../dsl/verbs/copy.ts';
import { applyLead } from '../dsl/verbs/lead.ts';
import type { Lead } from '../dsl/verbs/effects.ts';
import type { LeadMatch } from '@semmetree/model/effects';
import type { GrammarRecord } from '@semmetree/model/rule-patterns';
import { fieldedHeadListOf, symbolFactsOf } from '../dsl/rule-patterns.ts';
import { isParserHiddenName } from '@semmetree/model/rule-patterns';
import { predictedEntriesOf, renameAwareSymbolSource } from '../dsl/symbol-table.ts';
import type { Rule } from '@semmetree/model/rule';
import type { GrammarDiagnostic } from '@semmetree/model/diagnostics';
import type { BindingFacts, ClaimFact } from './facts.ts';
import { boundKindName } from './names.ts';
import type { BoundNaming } from './vocabulary.ts';

export interface LeadDerivation {
	readonly leads: readonly Lead[];
	readonly diagnostics: readonly GrammarDiagnostic[];
}

interface LeadClaim {
	readonly item: string;
	readonly field: string;
	readonly line: number;
	readonly match: LeadMatch;
}

type Named = { readonly match: LeadMatch } | { readonly refused: string };

function unionMatch(left: LeadMatch, right: LeadMatch): Named {
	if (left.kind !== right.kind) return { refused: `the claims anchor different kinds: ${left.kind}, ${right.kind}` };
	if (left.within === undefined && right.within === undefined) return { match: left };
	if (left.within?.field !== right.within?.field || left.within === undefined || right.within === undefined)
		return { refused: `the claims restrict ${left.kind} on different fields: ${[left.within?.field, right.within?.field].map((f) => f ?? '(none)').join(', ')}` };
	const admits = [...left.within.admits];
	for (const admit of right.within.admits) {
		const at = admits.findIndex((a) => a.kind === admit.kind);
		if (at < 0) {
			admits.push(admit);
			continue;
		}
		const merged = unionMatch(admits[at]!, admit);
		if ('refused' in merged) return merged;
		admits[at] = merged.match;
	}
	return { match: { kind: left.kind, within: { field: left.within.field, admits } } };
}

const matchKey = (match: LeadMatch): string =>
	JSON.stringify([match.kind, match.within?.field ?? null, (match.within?.admits ?? []).map(matchKey)]);

function nameVariants(match: LeadMatch, claims: readonly ClaimFact[], naming: BoundNaming): Named {
	if (match.within === undefined) return { match };
	const key = matchKey(match);
	const vocabs = [...new Set(claims.flatMap((c) => (c.toplevel && c.within.length === 0 && c.match !== undefined && matchKey(c.match) === key ? [c.vocab] : [])))];
	if (vocabs.length > 1) return { refused: `two claims name one variant: ${vocabs.join(', ')}` };
	const admits: LeadMatch[] = [];
	for (const admit of match.within.admits) {
		const named = nameVariants(admit, claims, naming);
		if ('refused' in named) return named;
		admits.push(named.match);
	}
	const [vocab] = vocabs;
	return { match: { kind: match.kind, within: { field: match.within.field, admits }, ...(vocab === undefined ? {} : { as: boundKindName(vocab, isParserHiddenName(match.kind), naming) }) } };
}

export function deriveLeads(input: { readonly file: string; readonly base: RawGrammar; readonly facts: BindingFacts; readonly naming: BoundNaming }): LeadDerivation {
	const { file, base, facts, naming } = input;
	const symbols = renameAwareSymbolSource({ ...symbolFactsOf(base), kindEntries: predictedEntriesOf(base.predictedKinds) });
	const diagnostics: GrammarDiagnostic[] = [];
	const refuse = (list: string, lines: readonly number[], reason: string): void => {
		diagnostics.push({
			scope: 'grammar',
			code: 'lead-refused',
			severity: 'fail',
			grammar: base.name,
			message: `${file}:${lines.join(', ')}: the receiver claim on ${list} derives no lead: ${reason}`,
			canProceed: false,
			details: { file, lines, list, reason }
		});
	};
	const itemOf = (list: string): string | undefined => {
		const rule = base.rules[list];
		return rule === undefined ? undefined : fieldedHeadListOf(rule as Rule<'normalize'>, symbols)?.elementName;
	};
	const byList = new Map<string, LeadClaim[]>();
	for (const slot of facts.slots) {
		if (slot.leadMatch === undefined || (slot.route !== 'nested' && slot.route !== 'rename')) continue;
		const list = slot.route === 'nested' ? slot.parent : slot.owner;
		const item = itemOf(list);
		if (item === undefined) continue;
		if ('refused' in slot.leadMatch) {
			refuse(list, [slot.leadMatch.line], slot.leadMatch.refused);
			continue;
		}
		(byList.get(list) ?? byList.set(list, []).get(list)!).push({ item, field: slot.name, line: slot.leadMatch.line, match: slot.leadMatch.match });
	}
	const leads: Lead[] = [];
	const ctx = verbCtxOf(base as unknown as GrammarRecord);
	for (const [list, claims] of [...byList].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
		const [first] = claims;
		if (first === undefined) continue;
		const lines = [...new Set(claims.map((c) => c.line))].sort((a, b) => a - b);
		const fields = [...new Set(claims.map((c) => c.field))];
		if (fields.length > 1) {
			refuse(list, lines, `the claims capture two lead fields: ${fields.map((f) => `@${f}`).join(', ')}`);
			continue;
		}
		let union: Named = { match: first.match };
		for (const claim of claims.slice(1)) if ('match' in union) union = unionMatch(union.match, claim.match);
		const named = 'match' in union ? nameVariants(union.match, facts.claims, naming) : union;
		if ('refused' in named) {
			refuse(list, lines, named.refused);
			continue;
		}
		const derived = lead(list, first.item, first.field, named.match);
		const refusal = refusalOf(ctx, () => applyLead(derived, ctx));
		if (refusal === undefined) leads.push(derived);
		else refuse(list, lines, refusal.reason);
	}
	return { leads, diagnostics };
}
