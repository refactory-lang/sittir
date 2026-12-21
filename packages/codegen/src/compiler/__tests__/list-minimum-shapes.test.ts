import { describe, expect, it } from 'vitest';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { evaluateRecords } from '../diagnostics/grammar-diagnostics.ts';

const WORDS = "word: () => /[a-z]+/, last: () => /[A-Z]+/";

async function minimumRecords(rules: string) {
	const raw = await evaluateTempGrammar({ extras: '/\\s/', rules: `${rules}, ${WORDS}` }, '');
	return evaluateRecords(raw).filter((record) => record.code === 'list-minimum-unsupported');
}

describe('a list that needs two items is refused where its types cannot hold the shape', () => {
	it('accepts it in a required position, as a kind of its own or inline', async () => {
		expect(await minimumRecords("source: ($) => $.dyn, dyn: ($) => seq('dyn', seq($.word, repeat1(seq('+', $.word))))")).toEqual([]);
		expect(await minimumRecords("source: ($) => $.dyn, dyn: ($) => seq('dyn', field('bounds', $.bounds)), bounds: ($) => seq($.word, repeat1(seq('+', $.word)))")).toEqual([]);
	}, 60_000);

	it('refuses it inside an optional position, naming the kind and the shape', async () => {
		const records = await minimumRecords("source: ($) => $.dyn, dyn: ($) => seq('dyn', optional(seq($.word, repeat1(seq('+', $.word)))))");
		expect(records).toEqual([expect.objectContaining({ code: 'list-minimum-unsupported', severity: 'fail', ownerKind: 'dyn', canProceed: false, details: expect.objectContaining({ shape: 'optional' }) })]);
		expect(records[0]!.message).toContain("'dyn'");
	}, 60_000);

	it('refuses a hidden list kind that an optional position holds', async () => {
		const records = await minimumRecords("source: ($) => $.dyn, dyn: ($) => seq('dyn', optional($._bounds)), _bounds: ($) => seq($.word, repeat1(seq('+', $.word)))");
		expect(records).toEqual([expect.objectContaining({ ownerKind: 'dyn', details: expect.objectContaining({ shape: 'optional', list: '_bounds' }) })]);
	}, 60_000);

	it('refuses repeated items followed by a required final item that needs two', async () => {
		const records = await minimumRecords("source: ($) => $.dyn, dyn: ($) => seq('dyn', field('bounds', $.bounds)), bounds: ($) => seq(repeat1(seq($.word, '+')), choice($.word, $.last))");
		expect(records).toEqual([expect.objectContaining({ ownerKind: 'bounds', details: expect.objectContaining({ shape: 'final-item' }) })]);
	}, 60_000);
});
