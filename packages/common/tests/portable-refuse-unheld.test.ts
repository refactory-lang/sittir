import { describe, expect, it, vi } from 'vitest';
import { refuseUnheld } from '../src/portable/structures.ts';

const lacking = () => vi.fn((slot: string) => (slot === 'typeArguments' ? 'python lacks the feature GenericCalls' : slot === 'attributes' ? null : undefined));

describe('refuseUnheld at a list the path lacks', () => {
	it('asks nothing about a key the form holds', () => {
		const lacked = lacking();
		refuseUnheld('expression.call', { $path: 'expression.call', callee: 'f', arguments: [] }, ['arguments', 'callee'], [], [], lacked);
		expect(lacked).not.toHaveBeenCalled();
	});

	it('takes [] there as nothing', () => {
		expect(() => refuseUnheld('expression.call', { typeArguments: [], attributes: [] }, [], [], [], lacking())).not.toThrow();
	});

	it('refuses items there, with why where there is one', () => {
		expect(() => refuseUnheld('expression.call', { typeArguments: ['T'] }, [], [], [], lacking())).toThrow('expression.call has no slot typeArguments: python lacks the feature GenericCalls');
		expect(() => refuseUnheld('expression.call', { attributes: ['a'] }, [], [], [], lacking())).toThrow(/^expression\.call has no slot attributes$/);
	});

	it('refuses [] at a slot that is not a list the path lacks', () => {
		expect(() => refuseUnheld('expression.call', { arguments: [] }, ['callee'], [], [], lacking())).toThrow(/^expression\.call has no slot arguments$/);
	});
});
