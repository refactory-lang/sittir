import { describe, expect, it } from 'vitest';
import { assemblePredicted } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { EMPTY_VOCABULARY } from '../../__tests__/helpers/vocabulary.ts';
import { buildNodeModel } from '../../emitters/node-model.ts';
import { readBindings, resolveRoutes } from '../index.ts';
import { formsOf } from '../routes.ts';
import { slotModelOf } from '../input.ts';

const UPSTREAM = {
	extras: '/\\s/',
	rules: [
		'source: ($) => repeat(choice($.holder, $.object))',
		"holder: ($) => seq('h', field('object', $.object))",
		"object: ($) => seq('{', optional(seq($.pair, repeat(seq(',', $.pair)))), '}')",
		"pair: ($) => seq(field('key', $.word), ':', field('value', $.word))",
		'word: () => /[a-z]+/'
	].join(', ')
};

const routedWith = async (held: string) => routedBy(`rules: { holder: ($) => seq('h', ${held}) }`);

const routedBy = async (layer: string) => {
	const raw = await evaluateTempGrammar(UPSTREAM, layer);
	const { nodeMap, generatedIdTables } = assemblePredicted(raw);
	const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw);
	const routes = resolveRoutes({ grammar: 'g', bindings: await readBindings('(object) @expression.collection.object'), model, textTokens: new Set(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY });
	return { model, readsOf: (kind: string) => (routes.readEntries.get(kind) ?? []).map((entry) => entry.vocab) };
};

describe('a copy re-shown under its own name', () => {
	it.each([
		['whole', "alias(copy.base('object', { name: '_object_copy' }), $.object_properties)"],
		['part', "alias(copy.base('object', { path: '1', name: '_object_part' }), $.object_properties)"]
	])('is its own kind when it is a %s copy: it reads none of its source claims, and keeps its source as the copy its options follow', async (_label, held) => {
		const { model, readsOf } = await routedWith(held);
		expect(model.get('object_properties')?.splitFrom).toBe('object');
		expect(readsOf('object_properties')).toEqual([]);
	});
});

describe('a clone the bindings make along a path', () => {
	it("is a form of its source and reads its source's claims, though it is shown under its own name", async () => {
		const { model, readsOf } = await routedBy("edits: { holder: { 'object:/(object as holder_object)/(pair)': ($, member) => alias(member, $.entry) } }");
		expect(model.get('holder_object')).toMatchObject({ splitFrom: 'object', clone: true, shownAs: [] });
		expect(readsOf('holder_object')).toContain('expression.collection.object');
	});
});

describe("a copy shown as its source's display", () => {
	it("is a form of its source and reads its source's claim", async () => {
		const { model, readsOf } = await routedWith("alias(edit(copy.base('object', { name: '_object_shown' }), { '1': blank() }), $.object)");
		const copy = [...model.values()].find((node) => node.splitFrom === 'object')!;
		expect(copy.shownAs).toEqual(['object']);
		expect(readsOf(copy.kind)).toContain('expression.collection.object');
	});
});

describe('a copy shown as its source, where a merge gives both another name', () => {
	it("is a form of its source and reads its source's claim", async () => {
		const upstream = {
			extras: '/\\s/',
			rules: [
				'source: ($) => repeat(choice($.holder, $.inner, $.outer))',
				"holder: ($) => seq('h', field('path', $.inner))",
				"inner: ($) => seq(field('left', choice($.word, $.number)), '.', field('right', $.word))",
				"outer: ($) => seq(field('left', $.number), '.', field('right', $.word))",
				'word: () => /[a-z]+/',
				'number: () => /[0-9]+/'
			].join(', ')
		};
		const raw = await evaluateTempGrammar(
			upstream,
			"rules: { holder: ($) => seq('h', field('path', alias(edit(copy.base('inner', { name: '_inner_word' }), { 'left:': $.word }), $.inner))) }",
			{ bindings: "edits: { inner: { '.': merge('dotted', ['inner', 'outer']) } }" }
		);
		const { nodeMap, generatedIdTables } = assemblePredicted(raw);
		const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw);
		const routes = resolveRoutes({ grammar: 'g', bindings: await readBindings('(inner) @identifier.qualified'), model, textTokens: new Set(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY });
		expect(model.get('_inner_word')).toMatchObject({ splitFrom: 'inner', shownAs: ['inner'] });
		expect(formsOf(model, 'inner')).toContain('_inner_word');
		expect(new Set((routes.readEntries.get('_inner_word') ?? []).map((entry) => entry.vocab))).toEqual(new Set(['identifier.qualified']));
	});
});

describe('a copy with no display of its own', () => {
	it('is recorded hidden and is a form of its source', async () => {
		const upstream = {
			extras: '/\\s/',
			supertypes: '$._entry',
			rules: ['source: ($) => repeat(choice($.holder, $._entry))', "holder: ($) => seq('h', $._entry)", '_entry: ($) => choice($.object, $.word)', "object: ($) => seq('{', $.word, '}')", 'word: () => /[a-z]+/'].join(', ')
		};
		const raw = await evaluateTempGrammar(upstream, "rules: { holder: ($) => seq('h', copy.base('_entry', { name: '_entry_holder' })) }");
		const { nodeMap, generatedIdTables } = assemblePredicted(raw);
		const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw);
		expect(model.get('_entry_holder')).toMatchObject({ splitFrom: '_entry', hidden: true, shownAs: [] });
		expect(formsOf(model, '_entry')).toContain('_entry_holder');
	});
});
