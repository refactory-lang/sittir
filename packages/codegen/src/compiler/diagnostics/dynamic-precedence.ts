import { dynamicPrecedenceBySource } from '../../dsl/wire/derivation-records.ts';
import type { GrammarDiagnostic } from '@semmetree/model/diagnostics';
import type { RawGrammar } from '../types.ts';
import { authoredRuleNames } from './rule-causes.ts';

function contains(landed: readonly number[], upstream: readonly number[]): boolean {
	const remaining = [...landed];
	return upstream.every((value) => {
		const at = remaining.indexOf(value);
		if (at < 0) return false;
		remaining.splice(at, 1);
		return true;
	});
}

export function dynamicPrecedenceRecords(
	raw: Pick<RawGrammar, 'name' | 'derivationRecords' | 'ruleCauses' | 'undeclaredRules'>
): GrammarDiagnostic[] {
	const records = raw.derivationRecords;
	if (records === undefined) return [];
	const authored = new Set(authoredRuleNames(raw));
	return [...dynamicPrecedenceBySource(records)].flatMap(([rule, { upstream, landed, landedIn }]): GrammarDiagnostic[] => {
		const details = { rule, upstream, landed, landedIn };
		if ([rule, ...landedIn].some((name) => authored.has(name))) {
			if (upstream.join() === landed.join()) return [];
			return [
				{
					scope: 'grammar',
					code: 'conflict-dynamic-precedence-authored',
					severity: 'info',
					grammar: raw.name,
					ownerKind: rule,
					message: `the authored '${rule}' changes its dynamic precedence from [${upstream.join(', ')}] upstream to [${landed.join(', ')}]`,
					canProceed: true,
					details
				}
			];
		}
		if (contains(landed, upstream)) return [];
		return [
			{
				scope: 'grammar',
				code: 'conflict-dynamic-precedence-lost',
				severity: 'fail',
				grammar: raw.name,
				ownerKind: rule,
				message: `reshaping lost dynamic precedence of '${rule}': upstream [${upstream.join(', ')}], landed [${landed.join(', ')}]; upstream's GLR tie-breaker no longer applies`,
				proposal: `Keep the prec.dynamic wrapper on the rule reshaping produces from '${rule}', so the parse path carries the same total.`,
				canProceed: false,
				details
			}
		];
	});
}
