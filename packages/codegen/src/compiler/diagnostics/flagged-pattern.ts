import type { GrammarDiagnostic } from '@semmetree/model/diagnostics';
import type { FlaggedPattern, RawGrammar } from '../types.ts';
import { positionsWithin, rulePositionsOf, type RuleNode } from './rule-positions.ts';

interface PatternLists {
	readonly rules: Readonly<Record<string, unknown>>;
	readonly extras?: readonly unknown[];
	readonly reserved?: Readonly<Record<string, readonly unknown[]>>;
}

const flagsOf = (node: RuleNode & { readonly flags?: unknown }): string | undefined =>
	node.type === 'PATTERN' && typeof node.flags === 'string' && node.flags !== '' ? node.flags : undefined;

const inList = (list: readonly unknown[] | undefined, name: string): FlaggedPattern[] =>
	(list ?? []).flatMap((entry, index) => positionsWithin(entry, flagsOf, `${name}.${index}`).map(({ path, found }) => ({ path, flags: found })));

export function flaggedPatternsOf(grammar: PatternLists): FlaggedPattern[] {
	return [
		...rulePositionsOf(grammar.rules, flagsOf).map(({ ownerKind, path, found }) => ({ ownerKind, path, flags: found })),
		...inList(grammar.extras, 'extras'),
		...Object.entries(grammar.reserved ?? {}).flatMap(([wordset, words]) => inList(words, `reserved.${wordset}`))
	];
}

export function flaggedPatternRecords(raw: Pick<RawGrammar, 'name' | 'flaggedPatterns'>): GrammarDiagnostic[] {
	return (raw.flaggedPatterns ?? []).map(({ ownerKind, path, flags }) => ({
		scope: 'grammar',
		code: 'flagged-pattern',
		severity: 'fail',
		grammar: raw.name,
		...(ownerKind === undefined ? {} : { ownerKind }),
		message: `${ownerKind === undefined ? `The grammar's '${path}'` : `'${ownerKind}' at ${path === '' ? 'its root' : `'${path}'`}`} holds a pattern with flags '${flags}': tree-sitter reads the flags, and semmetree would read the pattern without them`,
		proposal: 'Write the pattern without flags, for example a character class for each case of a letter in place of the i flag.',
		canProceed: false,
		details: { path, flags }
	}));
}
