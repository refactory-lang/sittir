import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Rule } from '@sittir/model/rule';
import { ALIAS, CHOICE, FIELD, OPTIONAL, REPEAT, SEQ, STRING, SYMBOL } from '@sittir/model/rule-types'; // @rule-type-consts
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

function enriched(rules: Record<string, Rule>): Record<string, Rule> {
	const result = enrich({ grammar: { name: 'test', rules: { ...rules, item: str('x') } } });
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
			loop: seq(str('('), field('update', sym('updates')), str(';'), field('other', alias(sym('_others'), 'others')), str(')')),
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

	it('labels an optional keyword there, which is no item of what the field holds', () => {
		const rules = enriched({
			loop: seq(str('('), field('update', sym('_updates')), str(')')),
			_updates: seq(optional(str('static')), sym('item'))
		});
		expect(fieldsIn(rules._updates)).toEqual(['static']);
	});
});
