import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { canonicalRuleTree } from '../../compiler/canonical-rules.ts';
import { grammarPackage, stableGrammars, upstreamGrammarEntry } from '../../grammars.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { enrich } from '../enrich.ts';
import { factorSharedOptional } from '../transform/token-forms.ts';
import { makeRuleMetadata } from '../rule-metadata.ts';
import { isComplexBody, optionalContentOf } from '../rule-patterns.ts';
import { installFakeDsl, restoreFakeDsl } from './_test-helpers.ts';

beforeAll(() => installFakeDsl());
afterAll(() => restoreFakeDsl());

type Node = { type?: string; name?: string; value?: string; annotations?: { variant?: string; variantOf?: string; default?: true }; members?: Node[]; content?: Node };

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

describe('the layer reads an authored optional alike in the three forms', () => {
	const symbolsOf = (rule: unknown) => nodes(rule as Node).filter((n) => n.type === 'SYMBOL').map((n) => [n.name, n.annotations?.variant]);

	it.each([
		['OPTIONAL', 'optional(choice($.a, $.b))', "'1/0/0': variant('a'), '1/0/1': variant('b')"],
		['a choice of the content and a blank', 'choice(choice($.a, $.b), blank())', "'1/0/0': variant('a'), '1/0/1': variant('b')"],
		['a choice of the arms and a blank', 'choice($.a, $.b, blank())', "'1/0': variant('a'), '1/1': variant('b'), '1/2': variant('bare')"],
		['a choice of a blank and the arms', 'choice(blank(), $.a, $.b)', "'1/1': variant('a'), '1/2': variant('b'), '1/0': variant('bare')"]
	])('hoists sibling variants, the absent form included, as %s', async (_, optional, variants) => {
		const raw = await evaluateTempGrammar({ extras: '', rules: `root: ($) => seq('(', ${optional}, ')'), a: () => 'a', b: () => 'b'` }, '', { bindings: `edits: { root: { ${variants} } }` });
		expect(raw.layerDiagnostics ?? []).toEqual([]);
		expect(Object.fromEntries(['root_a', 'root_b', 'root_bare'].map((name) => [name, symbolsOf(raw.rules[name]).map(([n]) => n)]))).toEqual({ root_a: ['a'], root_b: ['b'], root_bare: [] });
	}, 60_000);

	it.each([
		['OPTIONAL', 'optional(choice($.a, $.b))', "'1/0/0'", "'1/0/1'"],
		['a choice of the content and a blank', 'choice(choice($.a, $.b), blank())', "'1/0/0'", "'1/0/1'"],
		['a choice of the arms and a blank', 'choice($.a, $.b, blank())', "'1/0'", "'1/1'"],
		['a choice of a blank and the arms', 'choice(blank(), $.a, $.b)', "'1/1'", "'1/2'"]
	])('names the absent form from variant(name, { absent: true }) beside its siblings, unnested, as %s', async (_, optional, a, b) => {
		const raw = await evaluateTempGrammar({ extras: '', rules: `root: ($) => seq('(', ${optional}, ')'), a: () => 'a', b: () => 'b'` }, '', {
			bindings: `edits: { root: { ${a}: variant('a'), ${b}: variant('b', { default: true }), '1': variant('none', { absent: true }) } }`
		});
		expect(raw.layerDiagnostics ?? []).toEqual([]);
		expect(Object.keys(raw.rules).filter((name) => name.startsWith('root_')).sort()).toEqual(['root_a', 'root_b', 'root_none']);
		expect(Object.fromEntries(['root_a', 'root_b', 'root_none'].map((name) => [name, symbolsOf(raw.rules[name]).map(([n]) => n)]))).toEqual({ root_a: ['a'], root_b: ['b'], root_none: [] });
	}, 60_000);

	it.each([
		['OPTIONAL', 'optional(choice(optional($.a), optional($.c)))'],
		['a choice of the content and a blank', 'choice(choice(optional($.a), optional($.c)), blank())'],
		['a choice of the arms and a blank', 'choice(optional($.a), optional($.c), blank())']
	])('names each optional arm of an optional as its variant child as %s', async (_, optional) => {
		const raw = await evaluateTempGrammar({ extras: '', rules: `root: ($) => seq('(', ${optional}, ')'), a: () => 'a', c: () => 'c'` }, '', {});
		expect(symbolsOf(raw.rules.root)).toEqual([
			['a', 'a'],
			['c', 'c']
		]);
	}, 60_000);
});

describe('shared optionals factor to a fixed point in the three forms', () => {
	const doubled = (name: string): Node => choice(choice(sym(name), blank), blank);

	it.each([0, 1, 2] as const)('factors an optional of doubled optionals once, as form %s', (form) => {
		const once = factorSharedOptional(writtenAs(choice(doubled('a'), doubled('b'), blank), form) as never);
		expect(factorSharedOptional(once)).toBe(once);
	});

	it.each([
		['with no outer optional', "choice(optional('x'), optional(seq('y', 'z')))"],
		['OPTIONAL', "optional(choice(optional('x'), optional(seq('y', 'z'))))"],
		['a choice of the content and a blank', "choice(choice(optional('x'), optional(seq('y', 'z'))), blank())"],
		['a choice of the arms and a blank', "choice(optional('x'), optional(seq('y', 'z')), blank())"]
	])('raises no layer diagnostic for a visible token whose optional arms factor, %s', async (_, optional) => {
		const raw = await evaluateTempGrammar({ extras: '', rules: `root: ($) => repeat($.text), text: () => token(seq('[', ${optional}, ']'))` }, '', {});
		expect((raw.layerDiagnostics ?? []).map((d) => d.code)).toEqual([]);
	}, 60_000);

	it.each([
		['beside a blank', "choice(optional($.a), optional($.b), choice(), blank())"],
		['as the only other arm', "choice(optional($.a), optional($.b), choice())"]
	])('keeps an empty choice among optional arms for its diagnostic, %s', async (_, optional) => {
		const raw = await evaluateTempGrammar({ extras: '', rules: `root: ($) => seq('(', ${optional}, ')'), a: () => /[a-z]+/, b: () => /[0-9]+/` }, '', {});
		expect((raw.emptyChoices ?? []).map((site) => site.ownerKind)).toEqual(['root']);
	}, 60_000);

	it('factors a nested optional of optionals alike written flat or wrapped', async () => {
		const evaluated = (inner: string) =>
			evaluateTempGrammar({ extras: '', rules: `root: ($) => seq('(', choice(optional($.a), ${inner}), ')'), a: () => 'a', b: () => 'b', c: () => 'c'` }, '', {});
		const strip = (rules: Record<string, unknown>) => JSON.parse(JSON.stringify(rules, (key, value: unknown) => (key === 'id' || key === 'metadata' ? undefined : value)));
		const [flat, wrapped] = await Promise.all([evaluated('choice(optional($.b), optional($.c), blank())'), evaluated('optional(choice(optional($.b), optional($.c)))')]);
		expect(strip(flat.rules)).toEqual(strip(wrapped.rules));
	}, 60_000);

	it('factors deeply nested blank-bearing choices in time linear in their depth', () => {
		let nested: Node = sym('a');
		for (let depth = 0; depth < 30; depth++) nested = choice(sym('a'), nested, blank);
		const once = factorSharedOptional(seq(str('('), nested, str(')')) as never);
		expect(factorSharedOptional(once)).toBe(once);
	}, 5_000);

	it.each([seq(), blank, choice()])('reads the content of an optional over a blank %j', (content) => {
		expect(optionalContentOf(choice(content, blank) as never)).toBe(content);
	});

	it('leaves a doubled optional around a symbol as written, so the layer is its own fixed point', async () => {
		const raw = await evaluateTempGrammar({ extras: '', rules: "root: ($) => seq('(', optional(optional($.id)), ')'), id: () => /[a-z]+/" }, '', {});
		expect((raw.layerDiagnostics ?? []).map((d) => d.code)).toEqual([]);
	}, 60_000);

	it.each([0, 1] as const)('keeps the metadata of an inner optional, as the canonical fold does, as form %s', (form) => {
		const inner = { ...writtenAs(choice(sym('id'), blank), form), metadata: makeRuleMetadata({ reservedWordsets: ['words'] }) } as Node;
		const outer = writtenAs(choice(inner, blank), form);
		expect(canonicalRuleTree(factorSharedOptional(outer as never) as never)).toEqual(canonicalRuleTree(outer as never));
	});

	it.each([
		['OPTIONAL', 'optional(choice(optional(optional($.a)), optional(optional($.b))))'],
		['a choice of the arms and a blank', 'choice(optional(optional($.a)), optional(optional($.b)), blank())']
	])('raises no layer diagnostic for an optional of doubled optionals as %s', async (_, optional) => {
		const raw = await evaluateTempGrammar({ extras: '', rules: `root: ($) => seq('(', ${optional}, ')'), a: () => 'a', b: () => 'b'` }, '', {});
		expect((raw.layerDiagnostics ?? []).map((d) => d.code)).toEqual([]);
	}, 60_000);
});

type Form = 0 | 1 | 2;

function writtenAs(node: Node, form: Form): Node {
	if (!node || typeof node !== 'object') return node;
	const visited: Node = { ...node };
	if (node.members) visited.members = node.members.map((m) => writtenAs(m, form));
	if (node.content) visited.content = writtenAs(node.content, form);
	if (visited.type !== 'CHOICE' || !visited.members!.some((m) => m.type === 'BLANK')) return visited;
	const arms = visited.members!.filter((m) => m.type !== 'BLANK');
	if (arms.length === 0) return visited;
	const { members: _, ...attributes } = visited;
	const present = arms.length === 1 ? arms[0]! : choice(...arms);
	if (form === 0) return { ...attributes, type: 'OPTIONAL', content: present };
	return { ...attributes, members: form === 1 ? [present, blank] : [...arms, blank] };
}

function optionalsOf(node: Node, out: Map<string, Node>): Map<string, Node> {
	if (!node || typeof node !== 'object') return out;
	if (node.type === 'CHOICE' && node.members!.some((m) => m.type === 'BLANK') && node.members!.some((m) => m.type !== 'BLANK')) out.set(JSON.stringify(node), node);
	for (const m of node.members ?? []) optionalsOf(m, out);
	if (node.content) optionalsOf(node.content, out);
	return out;
}

type Seat = 'a rule' | 'a hidden helper' | 'a repeat element' | 'an optional of two optionals';

const SEATS: Readonly<Record<Seat, (optional: Node, i: number, next: Node | undefined) => [string, Node][]>> = {
	'a rule': (optional, i) => [[`seated_${i}`, optional]],
	'a hidden helper': (optional, i) => [
		[`_seated_${i}`, optional],
		[`seated_host_${i}`, seq(str('('), sym(`_seated_${i}`), str(')'))]
	],
	'a repeat element': (optional, i) => [[`seated_${i}`, repeat(seq(str('!'), optional))]],
	'an optional of two optionals': (optional, i, next) => (next === undefined ? [] : [[`seated_${i}`, seq(str('('), choice(optional, next, blank), str(')'))]])
};

function upstreamGrammarOf(name: string): { rules: Record<string, Node> } {
	const { entry, configPath } = upstreamGrammarEntry(grammarPackage(name));
	const path = (entry as { readonly path?: string }).path ?? '.';
	return JSON.parse(readFileSync(join(dirname(configPath), path, 'src', 'grammar.json'), 'utf8')) as { rules: Record<string, Node> };
}

function seated(grammar: { rules: Record<string, Node> }, seat: Seat | undefined): { rules: Record<string, Node> } {
	if (seat === undefined) return grammar;
	const optionals = [...Object.values(grammar.rules).reduce((out, rule) => optionalsOf(rule, out), new Map<string, Node>()).values()];
	return { ...grammar, rules: { ...grammar.rules, ...Object.fromEntries(optionals.flatMap((optional, i) => SEATS[seat](optional, i, optionals[i + 1]))) } };
}

function canonicalEnrich(grammar: { rules: Record<string, Node> }, form: Form): Record<string, unknown> {
	const rules = Object.fromEntries(Object.entries(grammar.rules).map(([name, rule]) => [name, writtenAs(rule, form)]));
	const out = enrich({ grammar: { ...structuredClone(grammar), rules } } as never) as unknown as { grammar: { rules: Record<string, Node> } };
	return Object.fromEntries(Object.entries(out.grammar.rules).map(([name, rule]) => [name, canonicalRuleTree(rule as never)]));
}

describe('enrich reads every optional of a stable grammar alike in the three forms', () => {
	const seats: (Seat | undefined)[] = [undefined, ...(Object.keys(SEATS) as Seat[])];
	it.each(stableGrammars().flatMap((name) => seats.map((seat) => [name, seat ?? 'where the grammar has it'])))('%s, seated %s', (name, seat) => {
		const grammar = seated(upstreamGrammarOf(name), seat === 'where the grammar has it' ? undefined : (seat as Seat));
		const [optional, contentChoice, armsChoice] = ([0, 1, 2] as const).map((form) => canonicalEnrich(grammar, form));
		const differing = (other: Record<string, unknown>) =>
			[...new Set([...Object.keys(optional!), ...Object.keys(other)])].filter((rule) => !isDeepStrictEqual(optional![rule], other[rule])).sort();
		expect({ contentChoice: differing(contentChoice!), armsChoice: differing(armsChoice!) }).toEqual({ contentChoice: [], armsChoice: [] });
	}, 120_000);
});
