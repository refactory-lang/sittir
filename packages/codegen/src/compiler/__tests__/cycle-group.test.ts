import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { evaluate } from '../../dsl/evaluate.ts';
import { evaluateSittirGrammar } from '../../__tests__/helpers/sittir-grammar.ts';
import { assembleUnsurfaced, linkPredicted } from '../../__tests__/helpers/linked.ts';
import { normalizeGrammar } from '../normalize.ts';
import { NO_FILE_TYPES } from '../upstream-file-types.ts';

const dir = mkdtempSync(join(tmpdir(), 'cycle-group-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const grammarFile = (name: string, body: string): string => {
	const path = join(dir, `${name}.js`);
	writeFileSync(path, `module.exports = grammar({ name: 'chain', ${body} });`);
	return path;
};

const recursiveChain = grammarFile(
	'recursive-chain',
	`rules: {
    source: $ => $._chain,
    _chain: $ => choice($.id, seq($.id, optional(seq('@', field('inner', $._chain))))),
    id: $ => /[a-z]+/
  }`
);

const recursiveByHand = grammarFile(
	'recursive-by-hand',
	`inline: $ => [$._chain, $.__chain_tail],
  rules: {
    source: $ => $._chain,
    _chain: $ => choice($.id, seq($.id, optional($.__chain_tail))),
    __chain_tail: $ => seq('@', field('inner', $._chain)),
    id: $ => /[a-z]+/
  }`
);

const acyclicByHand = grammarFile(
	'acyclic-by-hand',
	`inline: $ => [$.__chain_tail],
  rules: {
    source: $ => seq($.id, optional($.__chain_tail)),
    __chain_tail: $ => seq('@', field('inner', $.id)),
    id: $ => /[a-z]+/
  }`
);

const supertypeCycle = grammarFile(
	'supertype-cycle',
	`inline: $ => [$._a, $._b],
  rules: {
    source: $ => $._a,
    _a: $ => choice($.id, $._b),
    _b: $ => seq('@', field('inner', $._a)),
    id: $ => /[a-z]+/
  }`
);


const repeatedExit = grammarFile(
	'repeated-exit',
	`inline: $ => [$._a, $._b],
  rules: {
    source: $ => $._a,
    _a: $ => choice($.id, seq($.id, repeat($._b))),
    _b: $ => seq('@', field('inner', $._a)),
    id: $ => /[a-z]+/
  }`
);

describe('a hidden rule whose reference sits in a cycle keeps its group', () => {
	it('enrich inserts the clause rule: link stamps it, normalize keeps it, assembly seats it', async () => {
		const raw = await evaluateSittirGrammar(recursiveChain, 'chain');
		const linked = linkPredicted(raw);
		expect(linked.seatedCycleTargets.has('__chain_optional1')).toBe(true);
		const normalized = normalizeGrammar(linked);
		expect(normalized.rules['__chain_optional1']).toBeDefined();
		const nodes = assembleUnsurfaced(raw).nodeMap.nodes;
		expect(nodes.get('__chain_optional1')?.seated).toBe(true);
		expect(nodes.get('_chain')?.seated).toBe(false);
	}, 120_000);

	it('the same shape written by hand with no enrich seats too', async () => {
		const raw = await evaluate(recursiveByHand, NO_FILE_TYPES);
		const linked = linkPredicted(raw);
		expect(JSON.stringify(linked.rules['__chain_tail']!.annotations ?? null)).not.toContain('hoisted');
		expect(linked.seatedCycleTargets.has('__chain_tail')).toBe(true);
		expect(normalizeGrammar(linked).rules['__chain_tail']).toBeDefined();
		const nodes = assembleUnsurfaced(raw).nodeMap.nodes;
		expect(nodes.get('__chain_tail')?.seated).toBe(true);
		expect(nodes.get('_chain')?.seated).toBe(false);
	}, 120_000);

	it('a hidden rule referenced out of a cycle inlines and does not seat', async () => {
		const raw = await evaluate(acyclicByHand, NO_FILE_TYPES);
		const linked = linkPredicted(raw);
		expect(linked.cyclicInlineTargets.size).toBe(0);
		expect(assembleUnsurfaced(raw).nodeMap.nodes.has('__chain_tail')).toBe(false);
	}, 120_000);

	it('a cycle whose way out is a repeat has no optional slot to seat', async () => {
		const linked = linkPredicted(await evaluate(repeatedExit, NO_FILE_TYPES));
		expect([...linked.cyclicInlineTargets].sort()).toEqual(['_a', '_b']);
		expect(linked.seatedCycleTargets.size).toBe(0);
	}, 120_000);

	it('an inferred supertype in a cycle stays a supertype with its subtype closure', async () => {
		const raw = await evaluate(supertypeCycle, NO_FILE_TYPES);
		const linked = linkPredicted(raw);
		expect(linked.rules['_a']!.type).toBe('SUPERTYPE');
		expect(linked.seatedCycleTargets.has('_a')).toBe(false);
		expect(assembleUnsurfaced(raw).nodeMap.nodes.get('_a')?.modelType).toBe('supertype');
	}, 120_000);
});
