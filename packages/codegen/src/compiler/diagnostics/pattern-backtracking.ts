import { nodelessExtrasSource } from '../../dsl/rule-patterns.ts';
import type { GrammarDiagnostic } from '../../types/diagnostics.ts';
import { backtracksExponentially } from '../model/pattern-ambiguity.ts';
import type { AssembledNodeMap } from '../assemble.ts';
import { storageNodeOf } from '../model/node-map.ts';
import type { RawGrammar } from '../types.ts';

function record(grammar: string, ownerKind: string | undefined, pattern: string): GrammarDiagnostic {
	return {
		scope: 'grammar',
		code: 'pattern-backtracks-exponentially',
		severity: 'error',
		grammar,
		...(ownerKind === undefined ? {} : { ownerKind }),
		message: `${ownerKind === undefined ? 'The extras run' : `'${ownerKind}'`} has the pattern ${pattern}, which nests an unbounded repetition in another whose body can match one text in more than one way: a text that almost matches takes time exponential in its length to refuse`,
		proposal: 'Write the repetition so each text splits one way: a repetition of a repetition is one repetition, and a run with an optional separator is the run, then separator and run again, then the separator.',
		canProceed: false,
		details: { pattern }
	};
}

export function patternBacktrackingRecords(raw: Pick<RawGrammar, 'name' | 'extras' | 'rules'>, nodeMap: AssembledNodeMap): GrammarDiagnostic[] {
	const kinds = [...nodeMap.nodes.values()].flatMap((node) => {
		const pattern = (storageNodeOf(node) as { readonly textPattern?: string }).textPattern;
		return pattern !== undefined && backtracksExponentially(pattern) === true ? [record(raw.name, node.kind, pattern)] : [];
	});
	const extras = nodelessExtrasSource(raw.extras, raw.rules);
	return extras !== undefined && backtracksExponentially(extras) === true ? [...kinds, record(raw.name, undefined, extras)] : kinds;
}
