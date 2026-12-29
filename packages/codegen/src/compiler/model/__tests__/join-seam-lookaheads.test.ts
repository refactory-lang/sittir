import { describe, expect, it } from 'vitest';
import { type LexEvent, lookaheadsBefore } from '../join-seams/oracle.ts';

const event = (offset: number, end: number, state: number, symbol: string): LexEvent => ({ offset, end, state, symbol });

const breakThenClosure: readonly LexEvent[] = [
	event(0, 5, 1, 'break'),
	event(5, 5, 26, '_before_operand'),
	event(5, 7, 218, '|'),
	event(7, 9, 538, '|'),
	event(9, 10, 1363, 'b')
];

describe('lookaheadsBefore', () => {
	const lookaheads = new Set(['_before_operand']);

	it('names the lookahead read where the token begins', () => {
		expect(lookaheadsBefore(breakThenClosure, 7, lookaheads)).toEqual(['_before_operand']);
	});

	it('names none for a token no lookahead stands before', () => {
		expect(lookaheadsBefore(breakThenClosure, 9, lookaheads)).toEqual([]);
		expect(lookaheadsBefore(breakThenClosure, 5, lookaheads)).toEqual([]);
	});

	it('leaves out a zero-width token of another role', () => {
		expect(lookaheadsBefore(breakThenClosure, 7, new Set(['_dedent']))).toEqual([]);
	});
});
