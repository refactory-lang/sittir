import type { TriviaEntry, TriviaFacts } from '@semmetree/types';
import type { EngineHandle } from './engine-scope.ts';
import { refuseForeignEntry } from './built-arena.ts';
import { spelledForm } from './interior.ts';
import { ERROR_KIND_ID } from './error-kind.ts';
import { isNode } from './utils.ts';

export function refuseInnerSide(facts: TriviaFacts, kind: string): void {
	if (!facts.innerKinds.has(kind)) throw new Error(`trivia: ${kind} has no inner site; attach to a child with leading/trailing`);
}

export function refuseUnreadableComments(facts: TriviaFacts, refused: readonly number[], kind: number, side: 'leading' | 'trailing', entries: readonly unknown[]): void {
	if (refused.length === 0) return;
	const name = (type: number): string => facts.kindName(type) ?? String(type);
	for (const entry of entries) {
		const comment = typeof entry === 'number' ? entry : isNode(entry) ? entry.$type : undefined;
		if (typeof comment !== 'number' || !refused.includes(comment)) continue;
		const place = side === 'leading' ? 'before' : 'after';
		throw new TypeError(`trivia: ${name(kind)} holds no comment of the kind ${name(comment)} ${place} it: there the text would not be read as a comment. Set it beside a node further out instead`);
	}
}

export function triviaEntryOf(item: unknown, handle: EngineHandle): TriviaEntry {
	const facts: TriviaFacts = handle.trivia ?? handle.current.trivia;
	if (typeof item === 'string') return textEntryOf(item, facts);
	if (typeof item !== 'number' && !isNode(item)) {
		throw new Error(`trivia: an entry is a node, a whitespace kind or a comment's text, not ${JSON.stringify(item)}`);
	}
	if (typeof item !== 'number') refuseForeignEntry(item, handle.current);
	refuseNoExtra(typeof item === 'number' ? item : item.$type, facts);
	return item as TriviaEntry;
}

export function refuseNoExtra(type: number, facts: TriviaFacts): void {
	if (type === ERROR_KIND_ID) return;
	const kind = facts.kindName(type);
	if (kind === undefined || !facts.kinds.has(kind)) throw new Error(`trivia: ${kind ?? String(type)} is not an extra`);
}

function textEntryOf(text: string, facts: TriviaFacts): TriviaEntry {
	if (facts.whitespace?.run.test(text) === true) {
		const kindId = facts.whitespace.kindIdByText[text];
		if (kindId === undefined) throw new Error(`trivia: no whitespace kind is spelled ${JSON.stringify(text)}`);
		return kindId;
	}
	if (!('comment' in facts)) throw new Error(`trivia: ${JSON.stringify(text)} is text, and this grammar takes a comment only as a node; pass what one of its comment builders returns`);
	if (facts.comment === undefined) throw new Error(`trivia: ${JSON.stringify(text)} is text, and the comment builder of this grammar is not loaded; import its factories`);
	const spelled = facts.spelled?.find((form) => spelledForm(text, [form.open], [form.close]) !== undefined);
	return spelled === undefined ? facts.comment(text) : spelled.build(text);
}
