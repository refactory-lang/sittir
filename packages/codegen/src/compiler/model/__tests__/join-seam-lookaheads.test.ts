import { describe, expect, it } from 'vitest';
import { type LexEvent, lookaheadsBefore, statesReading } from '../join-seams/oracle.ts';

const event = (offset: number, end: number, state: number, symbol: string): LexEvent => ({ offset, end, state, symbol });

const breakThenClosure: readonly LexEvent[] = [
	event(0, 5, 1, 'break'),
	event(5, 5, 26, '_before_operand'),
	event(5, 7, 218, '|'),
	event(7, 9, 538, '|'),
	event(9, 10, 1363, 'b')
];

const returnThenBorrows: readonly LexEvent[] = [
	event(0, 6, 1, 'return'),
	event(6, 6, 25, '_before_operand'),
	event(6, 8, 208, '&'),
	event(8, 10, 530, '&'),
	event(10, 11, 1363, 'a')
];

const returnThenRanges: readonly LexEvent[] = [
	event(0, 6, 1, 'return'),
	event(6, 6, 25, '_before_operand'),
	event(6, 9, 208, '..'),
	event(9, 12, 531, '..')
];

const lookaheads = new Set(['_before_operand']);
const validIn =
	(...states: number[]) =>
	(state: number): boolean =>
		states.includes(state);

describe('lookaheadsBefore', () => {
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

describe('statesReading', () => {
	const closurePipe = { end: 7, symbol: '|', lookaheads, seamStates: new Set([26, 218, 350]), atSeam: true };

	it('counts the state that read the lookahead, where the token was read at the same seam', () => {
		expect([...statesReading(breakThenClosure, { ...closurePipe, state: 26, isValid: validIn(26) })].sort()).toEqual([218, 26]);
	});

	it('counts a state the log never shows lexing, where the lookahead is valid in it', () => {
		expect([...statesReading(breakThenClosure, { ...closurePipe, state: 350, isValid: validIn(26, 350) })].sort()).toEqual([218, 350]);
	});

	it('leaves out a state in which the lookahead is not valid', () => {
		expect([...statesReading(breakThenClosure, { ...closurePipe, state: 40, isValid: validIn(26) })]).toEqual([218]);
	});

	it('leaves out the state where the token was read at another seam: a borrow is no witness for a binary operator', () => {
		const binaryAmpersand = { end: 8, symbol: '&', lookaheads, seamStates: new Set([25, 700]), atSeam: true };
		expect([...statesReading(returnThenBorrows, { ...binaryAmpersand, state: 25, isValid: validIn(25) })]).toEqual([208]);
	});

	it('leaves out the state where the text parsed without the owner of the seam above the token, although a state of the seam read it', () => {
		const lowerBoundedRange = { end: 9, symbol: '..', lookaheads, seamStates: new Set([25, 208]), atSeam: false };
		expect([...statesReading(returnThenRanges, { ...lowerBoundedRange, state: 25, isValid: validIn(25) })]).toEqual([208]);
		expect([...statesReading(returnThenRanges, { ...lowerBoundedRange, atSeam: true, state: 25, isValid: validIn(25) })].sort()).toEqual([208, 25]);
	});
});
