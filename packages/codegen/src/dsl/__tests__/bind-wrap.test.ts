import { describe, expect, it } from 'vitest';
import { fieldHoldsOnly, fieldWrapIssue } from '../bind.ts';

const grammarOf = (inline: readonly string[]) => ({
	rules: {
		owner: { type: 'SEQ', members: [{ type: 'STRING', value: 'x' }, { type: 'SYMBOL', name: 'inner' }] },
		inner: {
			type: 'SEQ',
			members: [
				{ type: 'STRING', value: ':' },
				{ type: 'FIELD', name: 'items', content: { type: 'SYMBOL', name: 'leaf' } }
			]
		},
		leaf: { type: 'PATTERN', value: '[a-z]+' }
	},
	inline: inline.map((name) => ({ type: 'SYMBOL', name }))
});

describe('fieldWrapIssue', () => {
	const wrap = { owner: 'owner', field: 'wrapped', target: { symbol: 'inner' } } as const;

	it('refuses a wrap around an inlined child whose body already fields its parts', () => {
		expect(fieldWrapIssue(grammarOf(['inner']), wrap)).toMatch(/inlined and its body already fields its parts/);
	});

	it('wraps the same child when the grammar keeps it as a node', () => {
		expect(fieldWrapIssue(grammarOf([]), wrap)).toBeUndefined();
	});
});

describe('fieldHoldsOnly', () => {
	const typed = (content: unknown) => ({
		rules: { owner: { type: 'SEQ', members: [{ type: 'STRING', value: 'import' }, { type: 'FIELD', name: 'type_keyword', content }] } }
	});
	const typeWord = { type: 'STRING', value: 'type' };
	const typeofWord = { type: 'STRING', value: 'typeof' };

	it('finds the token alone in a field authored over an optional, as over a choice with a blank', () => {
		expect(fieldHoldsOnly(typed({ type: 'OPTIONAL', content: typeWord }), 'owner', 'type_keyword', { token: 'type' })).toBe(true);
		expect(fieldHoldsOnly(typed({ type: 'CHOICE', members: [typeWord, { type: 'BLANK' }] }), 'owner', 'type_keyword', { token: 'type' })).toBe(true);
	});

	it('refuses a field whose optional holds another token beside it', () => {
		expect(fieldHoldsOnly(typed({ type: 'OPTIONAL', content: { type: 'CHOICE', members: [typeWord, typeofWord] } }), 'owner', 'type_keyword', { token: 'type' })).toBe(false);
	});
});
