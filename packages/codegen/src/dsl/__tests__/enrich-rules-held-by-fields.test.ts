import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Rule } from '@semmetree/model/rule';
import { ALIAS, CHOICE, FIELD, OPTIONAL, REPEAT, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { isFieldType } from '../../types/runtime-shapes.ts';
import { enrich } from '../enrich.ts';
import { RuleWalker } from '../rule-walker.ts';
import { installFakeDsl, restoreFakeDsl } from './_test-helpers.ts';

beforeAll(() => installFakeDsl());
afterAll(() => restoreFakeDsl());

const rule = (shape: object) => shape as Rule;
const sym = (name: string) => rule({ type: SYMBOL, name });
const str = (value: string) => rule({ type: STRING, value });
const seq = (...members: Rule[]) => rule({ type: SEQ, members });
const choice = (...members: Rule[]) => rule({ type: CHOICE, members });
const optional = (content: Rule) => rule({ type: OPTIONAL, content });
const repeat = (content: Rule) => rule({ type: REPEAT, content });
const field = (name: string, content: Rule) => rule({ type: FIELD, name, content });
const alias = (content: Rule, value: string) => rule({ type: ALIAS, named: true, value, content });

const items = () => seq(sym('item'), repeat(seq(str(','), sym('item'))));

function enriched(rules: Record<string, Rule>, inline: readonly string[] = []): Record<string, Rule> {
	const result = enrich({ grammar: { name: 'test', inline: inline.map(sym), rules: { ...rules, item: str('x') } } });
	expect(JSON.stringify(enrich(result))).toBe(JSON.stringify(result));
	return result.grammar.rules;
}

const fieldsIn = (held: Rule | undefined): string[] =>
	new RuleWalker<Rule>().fold(held!, [] as string[], (names, node) => (isFieldType(node.type) ? [...names, (node as unknown as { name: string }).name] : names));

describe('enrich labels nothing inside what a field holds', () => {
	it('leaves the items of a list lifted out of a field to that field', () => {
		const rules = enriched({ loop: seq(str('('), field('update', optional(items())), str(')')) });
		expect(fieldsIn(rules.loop)).toEqual(['update']);
		expect(rules._loop_optional1).toMatchObject(items());
		expect(fieldsIn(rules._loop_optional1)).toEqual([]);
	});

	it('labels the items of the same list where no field holds it', () => {
		const rules = enriched({ loop: seq(str('('), optional(items()), str(')')) });
		expect(fieldsIn(rules._loop_optional1)).toEqual(['item', 'item']);
	});

	it("leaves a hidden rule's list to the field that holds it, directly or through another hidden rule", () => {
		const rules = enriched({
			loop: seq(str('('), field('update', sym('_updates')), str(')')),
			_updates: seq(str('<'), sym('_items'), str('>')),
			_items: items()
		});
		expect(fieldsIn(rules._updates)).toEqual([]);
		expect(fieldsIn(rules._items)).toEqual([]);
	});

	it('labels the list of a rule that is a node of its own under the field, visible or aliased', () => {
		const rules = enriched({
			loop: seq(str('('), field('update', sym('updates')), str(';'), field('other', alias(sym('_others'), 'others')), str(')'), sym('plain')),
			plain: seq(str('{'), sym('_others'), str('}')),
			updates: seq(str('<'), items(), str('>')),
			_others: seq(str('['), items(), str(']'))
		});
		expect(fieldsIn(rules.updates)).toEqual(['item', 'item']);
		expect(Object.entries(rules).filter(([name]) => name.endsWith('others')).map(([, held]) => fieldsIn(held))).toContainEqual(['item', 'item']);
	});

	it.each<[string, Record<string, Rule>]>([
		['a repeated union', { _updates: seq(str('<'), repeat(sym('_one')), str('>')), _one: choice(sym('item'), sym('other')) }],
		['a list whose items may be left out', { _updates: seq(str('<'), seq(optional(sym('item')), repeat(seq(str(','), optional(sym('item'))))), str('>')) }],
		['a list kind named for its owner', { _updates: seq(str('<'), items(), optional(str(',')), str('>')), more: seq(str('{'), sym('item'), repeat(seq(str(';'), sym('item'))), optional(str(';')), str('}')) }]
	])('leaves %s in a hidden rule to the field that holds the rule', (_, held) => {
		const rules = { ...held, other: str('y') };
		expect(fieldsIn(enriched({ loop: seq(str('('), field('update', sym('_updates')), str(')')), ...rules })._updates)).toEqual([]);
		expect(fieldsIn(enriched({ loop: seq(str('('), sym('_updates'), str(')')), ...rules })._updates)).not.toEqual([]);
	});

	it('labels the list of a hidden rule that a field holds only inside an alias, which makes a node of the rule there', () => {
		const rules = enriched({
			loop: seq(str('('), alias(field('update', sym('_u')), 'updates'), str(')'), sym('plain')),
			plain: seq(str('{'), sym('_u'), str('}')),
			_u: seq(str('<'), items(), str('>'))
		});
		expect(fieldsIn(rules._u)).toEqual(['item', 'item']);
	});

	it('keeps the label of a list that no field holds beside the same list under a field', () => {
		const loop = seq(str('('), field('update', optional(items())), str(')'));
		const plain = seq(str('['), optional(items()), str(']'));
		for (const rules of [enriched({ loop, plain }), enriched({ plain, loop })]) {
			expect(fieldsIn(rules._loop_optional1)).toEqual([]);
			expect(fieldsIn(rules._plain_optional1)).toEqual(['item', 'item']);
		}
	});

	it('keeps the label of a list that no field holds beside the same list in a hidden rule under a field', () => {
		const rules = enriched({
			loop: seq(str('('), field('update', sym('_updates')), str(')')),
			_updates: seq(str('<'), optional(items()), str('>')),
			plain: seq(str('['), optional(items()), str(']'))
		});
		expect(fieldsIn(rules.__updates_optional1)).toEqual([]);
		expect(fieldsIn(rules._plain_optional1)).toEqual(['item', 'item']);
	});

	it.each<[string, Rule, string[]]>([
		['a repeated union', repeat(sym('_one')), ['ones']],
		['a list whose items may be left out', seq(optional(sym('item')), repeat(seq(str(','), optional(sym('item'))))), ['items']]
	])('labels %s in a hidden rule that ends up in a kind of its own under the field', (_, held, labels) => {
		const rules = enriched({
			loop: seq(str('('), field('update', optional(seq(str('<'), sym('_inner'), str('>'), sym('other')))), str(')')),
			_inner: seq(str('['), held, str(']')),
			_one: choice(sym('item'), seq(str('!'), sym('other'))),
			other: str('y')
		});
		expect(Object.keys(rules)).toContain('loop_update');
		expect(fieldsIn(rules._inner)).toEqual(labels);
	});

	it('leaves the list of a hidden rule to a label that its holder gets there', () => {
		const rules = enriched({
			loop: seq(str('('), field('update', optional(seq(str('<'), sym('_inner'), str('>'), sym('other')))), str(')')),
			_inner: seq(str('['), repeat(sym('_one')), str(']')),
			_one: choice(sym('other'), seq(str('!'), items())),
			other: str('y')
		});
		expect(fieldsIn(rules._inner)).toEqual(['ones']);
		expect(fieldsIn(rules._one)).toEqual([]);
	});

	it.each<[string, Rule, string[]]>([
		['a sequence', seq(str('<'), sym('item'), str('>')), ['item']],
		['the arms of a choice', choice(seq(str('<'), sym('item'), str('>')), seq(str('['), sym('other'), str(']'))), ['item', 'other']]
	])('leaves %s in an inlined rule without a leading underscore to the field that holds the rule', (_, updates, labels) => {
		const rules = { updates, other: str('y') };
		expect(fieldsIn(enriched({ loop: seq(str('('), field('update', sym('updates')), str(')')), ...rules }, ['updates']).updates)).toEqual([]);
		expect(fieldsIn(enriched({ loop: seq(str('('), sym('_held'), str(')')), _held: seq(str('{'), sym('updates'), str('}')), ...rules }, ['updates']).updates)).toEqual(labels);
	});

	it('leaves a repeated union lifted out of a field to that field', () => {
		const rules = enriched({
			loop: seq(str('('), field('update', optional(seq(str('<'), repeat(sym('_one')), str('>')))), str(')')),
			_one: choice(sym('item'), sym('other')),
			other: str('y')
		});
		expect(fieldsIn(rules._loop_optional1)).toEqual([]);
	});

	it('leaves the nodes of a hidden rule to the field that enrich itself puts around the rule', () => {
		const rules = enriched({
			loop: seq(str('{'), repeat(sym('_member')), str('}')),
			_member: choice(sym('item'), seq(str('!'), repeat(sym('_one')))),
			_one: choice(sym('item'), sym('other')),
			other: str('y')
		});
		expect(fieldsIn(rules.loop)).toEqual(['members']);
		expect(fieldsIn(rules._member)).toEqual([]);
	});

	describe('under a field that enrich puts around the elements of a list', () => {
		const element = () => choice(sym('other'), sym('_b'));
		const list = seq(str('('), element(), repeat(seq(str(','), element())), str(')'));

		it.each<[string, Rule, string[]]>([
			['leaves the nodes of a hidden element to that field', seq(str('['), items(), str(']')), []],
			['leaves them to it beside a field of a node of its own', seq(str('['), items(), alias(sym('_named'), 'named'), str(']')), []],
			["labels them beside a field of the grammar inside an alias, whose node that field can't hold", seq(str('['), items(), alias(field('name', sym('other')), 'named'), str(']')), ['item', 'item', 'name']],
			["labels them beside a field of the grammar, whose nodes that field can't hold", seq(str('['), items(), field('name', sym('other')), str(']')), ['item', 'item', 'name']]
		])('%s', (_, hidden, labels) => {
			const rules = enriched({ loop: list, _b: hidden, _named: seq(str('<'), field('name', sym('other')), str('>')), other: str('y') });
			expect(fieldsIn(rules.loop)).toEqual(['element', 'element']);
			expect(fieldsIn(rules._b)).toEqual(labels);
		});
	});

	it("keeps a hidden rule's label around itself, which is the same for the nodes at every depth", () => {
		const rules = enriched({
			loop: seq(str('('), sym('_one'), str(')')),
			_one: choice(sym('item'), seq(str('['), repeat(sym('_one')), str(']')))
		});
		expect(fieldsIn(rules._one)).toEqual(['ones']);
	});

	it('takes the other labels off such a rule, which nodes at the next depth would carry instead', () => {
		const rules = enriched({
			loop: seq(str('('), sym('_one'), str(')')),
			_one: choice(sym('item'), seq(str('['), repeat(sym('_one')), str(']')), seq(str('<'), repeat(sym('_other')), str('>'))),
			_other: choice(sym('item'), sym('other')),
			other: str('y')
		});
		expect(fieldsIn(rules._one)).toEqual(['ones']);
	});

	it('labels an optional keyword there, which is no item of what the field holds', () => {
		const rules = enriched({
			loop: seq(str('('), field('update', sym('_updates')), str(')')),
			_updates: seq(optional(str('static')), sym('item'))
		});
		expect(fieldsIn(rules._updates)).toEqual(['static']);
	});
});
