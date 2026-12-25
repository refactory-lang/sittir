import type { TriviaFacts } from '@sittir/types';
import { ERROR_KIND_ID } from './error-kind.ts';

export const TRIVIA_SIDES = ['leading', 'trailing', 'inner'] as const;

/** The trivia a node owns, by position: before it, after it, and, with no child, inside it. */
export interface TriviaSides<Entry> {
	readonly leading?: readonly Entry[];
	readonly trailing?: readonly Entry[];
	readonly inner?: readonly Entry[];
}

/**
 * Visit every list of trivia entries a node owns — leading, trailing and
 * inner — skipping the sides that are absent. Trivia entries are
 * children of their owner, so whatever a pass does to slot children it does
 * to each of these lists through this one walk.
 */
export function forEachTriviaList<Entry>(trivia: TriviaSides<Entry>, visit: (entries: readonly Entry[]) => void): void {
	const { leading, trailing, inner } = trivia;
	if (leading) visit(leading);
	if (trailing) visit(trailing);
	if (inner) visit(inner);
}

/**
 * Map every list of trivia entries a node owns, as {@link forEachTriviaList}
 * visits them.
 */
export function mapTriviaEntries<In, Out>(
	trivia: TriviaSides<In>,
	map: (entries: readonly In[], side: 'leading' | 'trailing' | 'inner') => readonly Out[]
): TriviaSides<Out> {
	const { leading, trailing, inner } = trivia;
	return {
		...(leading && { leading: map(leading, 'leading') }),
		...(trailing && { trailing: map(trailing, 'trailing') }),
		...(inner && { inner: map(inner, 'inner') })
	};
}

export function keepsSource(facts: TriviaFacts, kind: number): boolean {
	return kind === ERROR_KIND_ID || facts.noFullForm?.has(kind) === true;
}

export function standsForReplaced(facts: TriviaFacts, kind: number): boolean {
	return facts.rebuildWrappers.has(kind) || facts.listKinds.has(kind);
}
