import { nodelessExtrasSource } from '../../dsl/rule-patterns.ts';
import type { GrammarDiagnostic } from '@semmetree/model/diagnostics';
import { ruleToRegexSource } from '../../util/word-matcher.ts';
import type { AssembledNodeMap } from '../assemble.ts';
import { backtracksExponentially, usesUnboundedLoop } from '../model/pattern-ambiguity.ts';
import { storageNodeOf } from '../model/node-map.ts';
import type { RawGrammar } from '../types.ts';

export function backtrackingRecord(grammar: string, ownerKind: string | undefined, site: string, pattern: string): GrammarDiagnostic | undefined {
	const verdict = backtracksExponentially(pattern);
	if (verdict === false || (verdict === undefined && !usesUnboundedLoop(pattern))) return undefined;
	const proven = verdict === true;
	return {
		scope: 'grammar',
		code: proven ? 'pattern-backtracks-exponentially' : 'pattern-backtracking-unchecked',
		severity: 'error',
		grammar,
		...(ownerKind === undefined ? {} : { ownerKind }),
		message: proven
			? `${site} has the pattern ${pattern}, which nests an unbounded repetition in another whose body can match one text in more than one way: a text that almost matches takes time exponential in its length to refuse`
			: `${site} has the pattern ${pattern}, which repeats without bound, and the automaton cannot read it or the pattern is past its budget, so it is not known to match each text one way`,
		proposal: proven
			? 'Write the repetition so each text splits one way: a repetition of a repetition is one repetition, and a run with an optional separator is the run, then separator and run again, then the separator.'
			: 'Write the pattern without lookarounds, backreferences, large counts or a size past the budget, or without the unbounded repetition.',
		canProceed: false,
		details: { pattern }
	};
}

export function patternBacktrackingRecords(raw: Pick<RawGrammar, 'name' | 'extras' | 'rules' | 'word'>, nodeMap: AssembledNodeMap): GrammarDiagnostic[] {
	const kinds = [...nodeMap.nodes.values()].flatMap((node) => {
		const pattern = (storageNodeOf(node) as { readonly textPattern?: string }).textPattern;
		return pattern === undefined ? [] : backtrackingRecord(raw.name, node.kind, `'${node.kind}'`, pattern) ?? [];
	});
	const extras = nodelessExtrasSource(raw.extras, raw.rules);
	const wordRule = raw.word === null || raw.word === undefined ? undefined : raw.rules[raw.word];
	const word = wordRule === undefined ? null : ruleToRegexSource(wordRule);
	return [
		...kinds,
		...[extras === undefined ? undefined : backtrackingRecord(raw.name, undefined, 'The extras run', extras), word === null ? undefined : backtrackingRecord(raw.name, raw.word ?? undefined, `The word '${raw.word}'`, word)].flatMap((record) => record ?? [])
	];
}
