import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { evaluate } from '../../dsl/evaluate.ts';
import { evaluateSemmetreeGrammar } from '../../__tests__/helpers/semmetree-grammar.ts';
import { diagnosePredicted } from '../../__tests__/helpers/linked.ts';
import { AbstractAssembledCompound, storageNodeOf } from '../model/node-map.ts';
import { NO_FILE_TYPES } from '@semmetree/model/upstream-file-types';

const dir = mkdtempSync(join(tmpdir(), 'cycle-group-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const grammarFile = (name: string, body: string): string => {
	const path = join(dir, `${name}.js`);
	writeFileSync(path, `module.exports = grammar({ name: 'chain', ${body} });`);
	return path;
};

const compile = async (path: string, enrich = false) => {
	const raw = enrich ? await evaluateSemmetreeGrammar(path, 'chain') : await evaluate(path, NO_FILE_TYPES);
	return diagnosePredicted(raw);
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
	`rules: {
    source: $ => $._chain,
    _chain: $ => choice($.id, seq($.id, optional($.__chain_tail))),
    __chain_tail: $ => seq('@', field('inner', $._chain)),
    id: $ => /[a-z]+/
  }`
);

const acyclicByHand = grammarFile(
	'acyclic-by-hand',
	`rules: {
    source: $ => seq($.id, optional($.__chain_tail)),
    __chain_tail: $ => seq('@', field('inner', $.id)),
    id: $ => /[a-z]+/
  }`
);

const supertypeCycle = grammarFile(
	'supertype-cycle',
	`rules: {
    source: $ => $._a,
    _a: $ => choice($.id, $._b),
    _b: $ => seq('@', field('inner', $._a)),
    id: $ => /[a-z]+/
  }`
);

const repeatedExit = grammarFile(
	'repeated-exit',
	`rules: {
    source: $ => $._a,
    _a: $ => choice($.id, seq($.id, repeat($._b))),
    _b: $ => seq('@', field('inner', $._a)),
    id: $ => /[a-z]+/
  }`
);

const choiceArmExit = grammarFile(
	'choice-arm-exit',
	`rules: {
    source: $ => $._a,
    _a: $ => choice($.id, seq($.id, $._b)),
    _b: $ => seq('@', field('inner', $._a)),
    id: $ => /[a-z]+/
  }`
);

const twoSlotRepeat = grammarFile(
	'two-slot-repeat',
	`rules: {
    source: $ => $._a,
    _a: $ => choice($.id, seq($.id, repeat($._b))),
    _b: $ => seq('@', field('left', $._a), '#', field('right', $.id)),
    id: $ => /[a-z]+/
  }`
);

const wrapperOrder = (name: string, optionalSlot: string): string =>
	grammarFile(
		name,
		`rules: {
    source: $ => $._a,
    _a: $ => choice($.id, seq($.id, ${optionalSlot})),
    _b: $ => seq('@', field('inner', $._a)),
    id: $ => /[a-z]+/
  }`
	);

const twoLoops = grammarFile(
	'two-loops',
	`rules: {
    source: $ => $._a,
    _a: $ => choice($.id, seq($.id, optional($._b), optional($._c))),
    _b: $ => seq('@', field('left', $._a)),
    _c: $ => seq('#', field('right', $._a)),
    id: $ => /[a-z]+/
  }`
);

const loopWithAndWithoutExit = grammarFile(
	'loop-with-and-without-exit',
	`rules: {
    source: $ => $._a,
    _a: $ => choice($.id, seq($.id, optional($._b)), seq($.id, $._c)),
    _b: $ => seq('@', field('left', $._a)),
    _c: $ => seq('#', field('right', $._a)),
    id: $ => /[a-z]+/
  }`
);

const requiredAndOptional = (name: string, arms: readonly string[]): string =>
	grammarFile(
		name,
		`rules: {
    source: $ => $._a,
    _a: $ => choice($.id, ${arms.join(', ')}),
    _b: $ => seq('@', field('left', $._a)),
    _c: $ => seq('#', field('right', $._a)),
    id: $ => /[a-z]+/
  }`
	);

const allOptional = (name: string, order: readonly string[]): string => {
	const bodies: Record<string, string> = {
		_a: "$ => seq($.id, optional($._b), optional($._c))",
		_b: "$ => seq('@', optional(field('left', $._a)))",
		_c: "$ => seq('#', optional(field('right', $._a)))"
	};
	return grammarFile(name, `rules: {
    source: $ => $._a,
    ${order.map((rule) => `${rule}: ${bodies[rule]}`).join(',\n    ')},
    id: $ => /[a-z]+/
  }`);
};

const partialBlank = grammarFile(
	'partial-blank',
	`rules: {
    source: $ => seq($._a, $._c),
    _a: $ => seq($.id, optional($._b), optional($._x)),
    _b: $ => seq('@', field('left', $._a)),
    _x: $ => $._c,
    _c: $ => seq('#', field('right', $._a)),
    id: $ => /[a-z]+/
  }`
);

const selfInline = grammarFile(
	'self-inline',
	`inline: $ => [$._a],
  rules: {
    source: $ => $._a,
    _a: $ => choice($.id, seq('@', field('inner', $._a))),
    id: $ => /[a-z]+/
  }`
);

const unlistedBridge = grammarFile(
	'unlisted-bridge',
	`inline: $ => [$._a],
  rules: {
    source: $ => $._a,
    _a: $ => choice($.id, seq('@', $._b)),
    _b: $ => seq('#', field('x', alias($._a, $.inner))),
    id: $ => /[a-z]+/
  }`
);

const mutualList = grammarFile(
	'mutual-list',
	`inline: $ => [$._a, $._b],
  rules: {
    source: $ => $._a,
    _a: $ => choice($.id, seq($.id, optional($._b))),
    _b: $ => seq('@', field('inner', $._a)),
    id: $ => /[a-z]+/
  }`
);

const repeatMember = grammarFile(
	'repeat-member',
	`rules: {
    source: $ => $._a,
    _a: $ => choice($.id, seq($.id, optional($._b))),
    _b: $ => repeat1(seq('@', field('inner', $._a))),
    id: $ => /[a-z]+/
  }`
);

const pickAfterSupertype = grammarFile(
	'pick-after-supertype',
	`rules: {
    source: $ => $._a,
    _a: $ => choice($.id, $._b),
    _b: $ => seq('x', optional($._c)),
    _c: $ => seq('y', field('inner', optional($._a))),
    id: $ => /[a-z]+/
  }`
);

const scannerForward = grammarFile(
	'scanner-forward',
	`externals: $ => [$._ext],
  rules: {
    source: $ => seq('go', field('payload', $._token_face)),
    _token_face: $ => $._ext
  }`
);

describe('a hidden rule whose reference sits in a cycle keeps its group', () => {
	it('enrich inserts the clause rule: one member is stamped, kept and seated', async () => {
		const { linked, normalized, nodeMap } = await compile(recursiveChain, true);
		expect(linked.cycleSeats.get('__chain_optional1')).toBe('seat');
		expect(linked.cycleSeats.get('_chain')).toBe('fold');
		expect(normalized.rules['__chain_optional1']).toBeDefined();
		expect(nodeMap.nodes.get('__chain_optional1')?.seated).toBe(true);
		expect(nodeMap.nodes.get('_chain')?.seated).toBe(false);
	}, 120_000);

	it('the same shape written by hand with no enrich seats one member too, through the production entry point', async () => {
		const { linked, normalized, nodeMap } = await compile(recursiveByHand);
		expect(JSON.stringify(linked.rules['__chain_tail']!.annotations ?? null)).not.toContain('hoisted');
		expect(linked.cycleSeats.get('__chain_tail')).toBe('seat');
		expect(normalized.rules['__chain_tail']).toBeDefined();
		expect(nodeMap.nodes.get('__chain_tail')?.seated).toBe(true);
		expect(nodeMap.nodes.get('_chain')?.seated).toBe(false);
	}, 120_000);

	it('a hidden rule referenced out of a cycle inlines and does not seat', async () => {
		const { linked, nodeMap } = await compile(acyclicByHand);
		expect(linked.cycleSeats.size).toBe(0);
		expect(nodeMap.nodes.has('__chain_tail')).toBe(false);
	}, 120_000);

	it('a cycle whose way out is a repeat holds every member and seats none', async () => {
		const { linked, nodeMap } = await compile(repeatedExit);
		expect([...linked.cycleSeats]).toEqual([['_a', 'hold'], ['_b', 'hold']]);
		expect([...nodeMap.nodes.values()].filter((node) => node.seated)).toEqual([]);
	}, 120_000);

	it('a cycle whose way out is a choice arm holds every member and seats none', async () => {
		const { linked, nodeMap } = await compile(choiceArmExit);
		expect([...linked.cycleSeats]).toEqual([['_a', 'hold'], ['_b', 'hold']]);
		expect([...nodeMap.nodes.values()].filter((node) => node.seated)).toEqual([]);
	}, 120_000);

	it('a held repeat group is not expanded by the repeated-sequence diagnostic', async () => {
		const { diagnostics, linked } = await compile(twoSlotRepeat);
		expect(linked.cycleSeats.get('_b')).toBe('hold');
		expect(diagnostics.map((record) => record.code)).not.toContain('multi-slot-nested-seq');
	}, 120_000);

	it('a cycle a render overlay breaks by blanking a member keeps no role and does not crash', async () => {
		const raw = await evaluate(recursiveByHand, NO_FILE_TYPES);
		const { linked } = diagnosePredicted({ ...raw, renderAs: { __chain_tail: { type: 'BLANK' } } } as typeof raw);
		expect(linked.cycleSeats.size).toBe(0);
	}, 120_000);

	it('an optional through a field wrapper picks the same member in either order', async () => {
		const fieldOutside = await compile(wrapperOrder('field-outside', "field('tail', optional($._b))"));
		const fieldInside = await compile(wrapperOrder('field-inside', "optional(field('tail', $._b))"));
		expect(fieldOutside.linked.cycleSeats.get('_b')).toBe('seat');
		expect([...fieldInside.linked.cycleSeats]).toEqual([...fieldOutside.linked.cycleSeats]);
	}, 120_000);

	it('two loops sharing a member each get a seat, and the shared member folds', async () => {
		const { linked, nodeMap } = await compile(twoLoops);
		expect([...linked.cycleSeats].sort()).toEqual([['_a', 'fold'], ['_b', 'seat'], ['_c', 'seat']]);
		expect(nodeMap.nodes.get('_b')?.seated).toBe(true);
		expect(nodeMap.nodes.get('_c')?.seated).toBe(true);
	}, 120_000);

	it('a loop with no optional way out holds its members, and the hold cuts the optional loop through the same member', async () => {
		const { linked } = await compile(loopWithAndWithoutExit);
		expect([...linked.cycleSeats].sort()).toEqual([['_a', 'hold'], ['_b', 'fold'], ['_c', 'hold']]);
	}, 120_000);

	it('a required loop and an optional loop through one member give the same roles in either arm order', async () => {
		const optionalFirst = await compile(requiredAndOptional('optional-first', ['seq($.id, optional($._b))', 'seq($.id, $._c)']));
		const requiredFirst = await compile(requiredAndOptional('required-first', ['seq($.id, $._c)', 'seq($.id, optional($._b))']));
		const expected = [['_a', 'hold'], ['_b', 'fold'], ['_c', 'hold']];
		expect([...optionalFirst.linked.cycleSeats].sort()).toEqual(expected);
		expect([...requiredFirst.linked.cycleSeats].sort()).toEqual(expected);
	}, 120_000);

	it('loops that share members seat the fewest members that cut them all, in either declaration order', async () => {
		const expected = [['_a', 'seat'], ['_b', 'fold'], ['_c', 'fold']];
		for (const order of [['_a', '_b', '_c'], ['_b', '_c', '_a'], ['_c', '_b', '_a']]) {
			const { linked } = await compile(allOptional(`all-optional-${order.join('')}`, order));
			expect([...linked.cycleSeats].sort()).toEqual(expected);
		}
	}, 120_000);

	it('a member a blank overlay takes out of every cycle keeps no role', async () => {
		const raw = await evaluate(partialBlank, NO_FILE_TYPES);
		const { linked } = diagnosePredicted({ ...raw, renderAs: { _x: { type: 'BLANK' } } } as typeof raw);
		expect([...linked.cycleSeats].sort()).toEqual([['_a', 'fold'], ['_b', 'seat']]);
		expect(linked.cycleSeats.has('_c')).toBe(false);
	}, 120_000);

	it('an inline: entry that reaches itself is refused with a named diagnostic, as the parser refuses it', async () => {
		const { linked, diagnostics } = await compile(selfInline);
		expect(linked.cycleSeats.get('_a')).toBe('hold');
		expect(diagnostics.map((record) => record.code)).toContain('inline-list-cycle');
	}, 120_000);

	it('an unlisted rule between listed ones is not a cycle the parser refuses', async () => {
		const { diagnostics } = await compile(unlistedBridge);
		expect(diagnostics.map((record) => record.code)).not.toContain('inline-list-cycle');
	}, 120_000);

	it('a cycle between listed entries is refused and held', async () => {
		const { linked, diagnostics } = await compile(mutualList);
		expect([...linked.cycleSeats].sort()).toEqual([['_a', 'hold'], ['_b', 'hold']]);
		expect(diagnostics.map((record) => record.code)).toContain('inline-list-cycle');
	}, 120_000);

	it('a stamped repeat member keeps its reference in its parent', async () => {
		const { linked, normalized, nodeMap } = await compile(repeatMember);
		expect(linked.cycleSeats.get('_b')).toBe('seat');
		expect(JSON.stringify(normalized.rules['_a'])).toContain('"name":"_b"');
		expect(nodeMap.nodes.get('_b')?.seated).toBe(true);
	}, 120_000);

	it('an inferred supertype in a cycle stays a supertype with its subtype closure', async () => {
		const { linked, nodeMap } = await compile(supertypeCycle);
		expect(linked.rules['_a']!.type).toBe('SUPERTYPE');
		expect(linked.cycleSeats.get('_a')).toBe('hold');
		expect(nodeMap.nodes.get('_a')?.modelType).toBe('supertype');
	}, 120_000);

	it('the seat is picked after classification: a supertype first in the cycle does not take it', async () => {
		const { linked } = await compile(pickAfterSupertype);
		expect(linked.rules['_a']!.type).toBe('SUPERTYPE');
		expect(linked.cycleSeats.get('_a')).toBe('fold');
		expect([...linked.cycleSeats.values()].filter((role) => role === 'seat')).toHaveLength(1);
	}, 120_000);
});

describe('a hidden rule forwarding to one symbol keeps its slot', () => {
	it('a field forwarded onto a scanner external keeps the external as its slot value', async () => {
		const { nodeMap } = await compile(scannerForward);
		const source = storageNodeOf(nodeMap.nodes.get('source')!);
		const payload = source instanceof AbstractAssembledCompound ? source.slots.find((slot) => slot.name === 'payload') : undefined;
		expect(payload).toBeDefined();
		expect(JSON.stringify(payload)).toContain('_ext');
	}, 120_000);
});
