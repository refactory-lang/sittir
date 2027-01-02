import { describe, expect, it } from 'vitest';
import { mapTailsOf, tailsOf } from '../grammar-map.ts';
import type { ExactSet } from '../exact.ts';

const set = (kinds: readonly string[]): ExactSet => ({ arms: [], kinds, unmapped: [], texts: [], scalars: [], raw: [], narrowings: {}, readers: {}, holes: false, apart: [], withheld: {} });

describe("a slot's tails", () => {
	it('gives each admitted path its shortest suffix no other admitted path ends with', () => {
		expect(tailsOf(['identifier', 'identifier.qualified'])).toEqual([['identifier.qualified', 'qualified']]);
		expect(tailsOf(['expression.binary.arithmetic.add', 'expression.assignment.compound.add'])).toEqual([
			['expression.binary.arithmetic.add', 'arithmetic.add'],
			['expression.assignment.compound.add', 'compound.add']
		]);
	});

	it('never collides a prefix, and gives no admitted path a suffix another admitted path also ends with', () => {
		expect(tailsOf(['expression.call', 'expression.call.member', 'expression.member'])).toEqual([
			['expression.call', 'call'],
			['expression.call.member', 'call.member']
		]);
	});

	it('gives no tail to a path in a one-path slot, to a one-segment path, or to a path whose shorter suffix is another admitted path', () => {
		expect(tailsOf(['identifier.qualified'])).toEqual([]);
		expect(tailsOf(['x', 'a.x'])).toEqual([]);
	});

	it('lets a path the slot takes only as text make no short name ambiguous, and gives that path none', () => {
		const slots = new Map([['declaration.variable', new Map([['type', set(['identifier', 'literal.string', 'type.primitive.string', 'type.identifier'])]])]]);
		const stated = new Set(['literal.string', 'type.identifier']);
		expect(mapTailsOf(slots, new Set(['identifier']), stated)).toEqual([['declaration.variable', [['type', [['literal.string', 'string']]]]]]);
	});

	it("takes a family's default form by the head's path too, also where the slot takes nothing else, and not where the slot takes the head itself", () => {
		const headOf = (path: string): string | undefined => (path === 'identifier.simple' ? 'identifier' : undefined);
		const named = (...paths: string[]) => mapTailsOf(new Map([['declaration.constant', new Map([['name', set(paths)]])]]), new Set(), new Set(paths), headOf);
		expect(named('identifier.simple', 'identifier.qualified')).toEqual([
			['declaration.constant', [['name', [['identifier.simple', 'simple'], ['identifier.qualified', 'qualified'], ['identifier.simple', 'identifier']]]]]
		]);
		expect(named('identifier.simple')).toEqual([['declaration.constant', [['name', [['identifier.simple', 'identifier']]]]]]);
		expect(named('identifier.simple', 'identifier')).toEqual([['declaration.constant', [['name', [['identifier.simple', 'simple']]]]]]);
		expect(named('identifier.simple', 'macro.variable.identifier')).toEqual([
			['declaration.constant', [['name', [['identifier.simple', 'simple'], ['macro.variable.identifier', 'variable.identifier'], ['identifier.simple', 'identifier']]]]]
		]);
	});

	it("takes a default form by the head's path in a slot the map gives no tails, and gives that slot no other tail", () => {
		const headOf = (path: string): string | undefined => (path === 'identifier.simple' ? 'identifier' : undefined);
		const every = new Map([['declaration.member.method.special', new Map([['name', set(['identifier.simple', 'identifier.qualified'])], ['parameters', set(['declaration.parameter'])]])]]);
		expect(mapTailsOf(new Map(), new Set(), new Set(['identifier.simple', 'identifier.qualified', 'declaration.parameter']), headOf, every)).toEqual([
			['declaration.member.method.special', [['name', [['identifier.simple', 'identifier']]]]]
		]);
	});

	it('fails generation when a tail is the full name of another path in the grammar', () => {
		const slots = new Map([['statement.return', new Map([['expression', set(['expression.member', 'expression.call'])]])]]);
		expect(mapTailsOf(slots, new Set(['statement.return', 'expression.member', 'expression.call']), new Set(['expression.member', 'expression.call']))).toEqual([
			['statement.return', [['expression', [['expression.member', 'member'], ['expression.call', 'call']]]]]
		]);
		expect(() => mapTailsOf(slots, new Set(['member']), new Set(['expression.member', 'expression.call']))).toThrow(/portable-emit-tail-is-path: statement\.return\.expression: expression\.member's tail member is the full name of the path member/);
	});
});
