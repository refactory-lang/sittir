import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { enrich } from '../enrich.ts';
import { isComplexBody } from '../rule-patterns.ts';
import { installFakeDsl, restoreFakeDsl } from './_test-helpers.ts';

beforeAll(() => installFakeDsl());
afterAll(() => restoreFakeDsl());

type Node = { type?: string; name?: string; value?: string; annotations?: { variantOf?: string; default?: true }; members?: Node[]; content?: Node };

const sym = (name: string): Node => ({ type: 'SYMBOL', name });
const str = (value: string): Node => ({ type: 'STRING', value });
const pattern = (value: string): Node => ({ type: 'PATTERN', value });
const seq = (...members: Node[]): Node => ({ type: 'SEQ', members });
const choice = (...members: Node[]): Node => ({ type: 'CHOICE', members });
const repeat = (content: Node): Node => ({ type: 'REPEAT', content });
const token = (content: Node): Node => ({ type: 'TOKEN', content });
const field = (name: string, content: Node): Node => ({ type: 'FIELD', name, content });
const blank: Node = { type: 'BLANK' };

const optionalForms = (...arms: Node[]): [string, Node][] => {
	const present = arms.length === 1 ? arms[0]! : choice(...arms);
	return [
		['OPTIONAL', { type: 'OPTIONAL', content: present }],
		['a choice of the content and a blank', choice(present, blank)],
		['a choice of the arms and a blank', choice(...arms, blank)]
	];
};

function run(rules: Record<string, Node>): Record<string, Node> {
	const out = enrich({ grammar: { name: 'test', rules, supertypes: [] } } as never) as unknown as { grammar: { rules: Record<string, Node> } };
	return out.grammar.rules;
}

function nodes(rule: Node | undefined, out: Node[] = []): Node[] {
	if (!rule || typeof rule !== 'object') return out;
	out.push(rule);
	for (const m of rule.members ?? []) nodes(m, out);
	nodes(rule.content, out);
	return out;
}

describe('an optional reads alike in either form', () => {
	it.each(optionalForms(sym('a'), sym('b')))('is no complex body as %s', (_, optional) => {
		expect(isComplexBody(optional as { type: string })).toBe(false);
	});

	it.each(optionalForms(field('a', sym('a')), sym('b')))('keeps its element choice in a repeat as %s', (_, optional) => {
		const rules = run({ root: repeat(seq(str('!'), optional)), a: seq(str('a'), str('!')), b: seq(str('b'), str('!')) });
		expect(Object.keys(rules)).toEqual(expect.arrayContaining(['_root_element', 'root_element_a']));
	});

	it.each(optionalForms(sym('a'), sym('b')))('leaves a hidden helper transparent to its host variants as %s', (_, optional) => {
		const rules = run({ root: seq(str('('), sym('_maybe'), str(')')), _maybe: optional, a: seq(str('a'), str('!')), b: seq(str('b'), str('!')) });
		const owners = nodes(rules['_maybe']).filter((n) => n.type === 'SYMBOL' && (n.name === 'a' || n.name === 'b')).map((n) => n.annotations?.variantOf);
		expect(owners).toEqual(['root', 'root']);
	});

	it.each(optionalForms(str('x'), str('y')))('measures a spelling inside a token form as %s', (_, optional) => {
		const rules = run({ text: token(choice(seq(str('A'), optional, pattern('[a-z]+')), seq(str('B'), str(':'), str(':'), str(':'), pattern('[a-z]+')))) });
		const arms = (rules['text']!.members ?? []).map((arm) => arm.annotations?.default === true);
		expect(arms).toEqual([false, true]);
	});
});
