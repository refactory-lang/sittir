import { describe, expect, it } from 'vitest';
import type { AnyUntypedNode, TriviaFacts } from '@semmetree/types';
import { triviaEntryOf } from '../src/trivia-entry.ts';
import { liveHandle, triviaFacts } from './support/fake-engine.ts';

describe('a comment given as text', () => {
	it('is refused where the grammar takes a comment only as a node, and the refusal says what to pass', () => {
		expect(() => triviaEntryOf('// c', liveHandle())).toThrow(
			'trivia: "// c" is text, and this grammar takes a comment only as a node; pass what one of its comment builders returns'
		);
	});

	it('is refused before the comment builder is loaded, and the refusal says what to load', () => {
		const unbound = { ...triviaFacts(), comment: undefined } as unknown as TriviaFacts<number> & { readonly comment?: (text: string) => AnyUntypedNode };
		expect(() => triviaEntryOf('// c', liveHandle({ trivia: unbound }))).toThrow(
			'trivia: "// c" is text, and the comment builder of this grammar is not loaded; import its factories'
		);
	});
});
