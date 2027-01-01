import { describe, expect, it } from 'vitest';
import { ALIAS, CHOICE, FIELD, PATTERN, REPEAT, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types';
import { assemblePredicted } from '../../../../__tests__/helpers/linked.ts';
import { buildNodeMap } from '../../../../__tests__/helpers/synth-node-map.ts';
import { evaluateTempGrammar } from '../../../../__tests__/helpers/temp-grammar.ts';
import { EMPTY_VOCABULARY, modifierVocabulary } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, resolveModifiers, slotModelOf } from '../../../../bindings/index.ts';
import { hydrateSlotRefs } from '../../../../compiler/assemble.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitPortable } from '../index.ts';

const sym = (name: string) => ({ type: SYMBOL, name });
const str = (value: string) => ({ type: STRING, value });
const seq = (...members: readonly unknown[]) => ({ type: SEQ, members });
const field = (name: string, content: unknown) => ({ type: FIELD, name, content });
const choice = (...members: readonly unknown[]) => ({ type: CHOICE, members });
const repeat = (content: unknown) => ({ type: REPEAT, content });
const optional = (content: unknown) => choice(content, { type: 'BLANK' });

const rulesWith = (binding: unknown) =>
	({
		program: repeat(choice(sym('lets'), sym('vars'), sym('fors'), sym('loops'))),
		lets: seq(str('let'), field('items', sym('declarator'))),
		vars: seq(str('var'), field('items', sym('declarator'))),
		fors: seq(str('for'), field('items', sym('binding'))),
		loops: seq(str('loop'), field('items', sym('binding'))),
		declarator: seq(field('name', sym('identifier')), optional(seq(str('='), field('value', sym('identifier'))))),
		binding,
		identifier: { type: PATTERN, value: '[a-z]+' }
	}) as never;

const HOLDERS = ['lets', 'vars', 'fors', 'loops'].flatMap((holder) => [`(${holder}) @statement.${holder}`, `(${holder} items: (_) @declarators)`]);
const DECLARATOR = ['(declarator) @declaration.variable', '(declarator name: (_) @name)', '(declarator value: (_) @value)'];

const pathOf = (binding: unknown, claims: readonly string[]) => pathIn(rulesWith(binding), claims);

const pathIn = async (rules: never, claims: readonly string[]) => {
	const { nodeMap, generatedIdTables } = buildNodeMap(rules);
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), { rules, supertypes: [] });
	const input = { grammar: 'g', bindings: await readBindings([...HOLDERS, ...DECLARATOR, ...claims].join('\n')), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY };
	const path = emitPortable(input, nodeMap, kindEntries, new Map()).emit.table.paths['declaration.variable']!;
	const armOf = (builder: string) => path.arms.find((arm) => arm.builder === builder);
	return { root: path.root, declarator: armOf('declarator'), binding: armOf('binding') };
};

const armsAt = async (path: string, rules: never, holders: readonly string[], claims: readonly string[], vocabulary = EMPTY_VOCABULARY) => {
	const { nodeMap, generatedIdTables } = buildNodeMap(rules);
	const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), { rules, supertypes: [] });
	const bindings = resolveModifiers(await readBindings([...holders.flatMap((holder) => [`(${holder}) @statement.${holder}`, `(${holder} item: (_) @item)`]), ...claims].join('\n')), vocabulary, model);
	const { root, arms } = emitPortable({ grammar: 'g', bindings, model, textTokens: new Set<string>(), layoutSlots: [], vocabulary }, nodeMap, collectKindEntries(nodeMap, generatedIdTables), new Map()).emit.table.paths[path]!;
	return { root, armOf: (kind: string) => arms.find((arm) => arm.kind === nodeMap.nodes.get(kind)!.kindId)! };
};

describe('a path whose arms no pick test tells apart, each taken by several seats', () => {
	it('builds at the root through the arm whose built slots include every other arm\'s', async () => {
		const { root, declarator, binding } = await pathOf(seq(str('@'), field('name', sym('identifier'))), ['(binding) @declaration.variable', '(binding name: (_) @name)']);
		expect(root).toBe(true);
		expect(declarator?.holders).toBeUndefined();
		expect(binding?.holders?.length).toBe(2);
	});

	it('has no root build when no arm\'s built slots include every other arm\'s', async () => {
		const { root, declarator, binding } = await pathOf(seq(str('@'), field('name', sym('identifier')), optional(seq(str(':'), field('mark', sym('identifier'))))), [
			'(binding) @declaration.variable',
			'(binding name: (_) @name)',
			'(binding mark: (_) @mark)'
		]);
		expect(root).toBe(false);
		expect(declarator?.holders?.length).toBe(2);
		expect(binding?.holders?.length).toBe(2);
	});
});

describe('a path two of whose arms state the same slots, each taken by several seats', () => {
	const NAME_AND_VALUE = seq(str('@'), field('name', sym('identifier')), optional(seq(str(':'), field('value', sym('identifier')))));
	const SLOTS = ['(binding) @declaration.variable', '(binding name: (_) @name)', '(binding value: (_) @value)'];

	it("builds at the root through the kind itself, when the other shows that kind under another name", async () => {
		const shown = { type: ALIAS, content: sym('declarator'), named: true, value: 'binding' };
		const rules = {
			...(rulesWith(NAME_AND_VALUE) as Record<string, unknown>),
			fors: seq(str('for'), field('items', shown)),
			loops: seq(str('loop'), field('items', shown))
		};
		delete (rules as { binding?: unknown }).binding;
		const { root, declarator, binding } = await pathIn(rules as never, SLOTS);
		expect(root).toBe(true);
		expect(declarator?.holders).toBeUndefined();
		expect(binding?.holders?.length).toBe(2);
	});

	it('builds at the root through the kind the bindings mark as the default, and keeps the other to its holders', async () => {
		const { root, declarator, binding } = await pathOf(NAME_AND_VALUE, ['((binding) @declaration.variable (#set! default))', ...SLOTS.slice(1)]);
		expect(root).toBe(true);
		expect(binding?.holders).toBeUndefined();
		expect(declarator?.holders?.length).toBe(2);
	});

	it('refuses two defaults on it, and a default on a path one kind claims, naming the line', async () => {
		const marked = '((binding) @declaration.variable (#set! default))';
		await expect(pathOf(NAME_AND_VALUE, [marked, ...SLOTS.slice(1), '((declarator) @declaration.variable (#set! default))'])).rejects.toThrow(
			'bindings.scm line 15: #set! default marks declarator, but line 12 marks binding as the default of declaration.variable already'
		);
		await expect(pathOf(NAME_AND_VALUE, ['((binding) @declaration.constant (#set! default))', '(binding name: (_) @name)', '(binding value: (_) @value)'])).rejects.toThrow(
			'bindings.scm line 12: #set! default marks binding, the only kind that claims declaration.constant'
		);
	});

	it('has no root build when they are two kinds', async () => {
		const { root, declarator, binding } = await pathOf(NAME_AND_VALUE, SLOTS);
		expect(root).toBe(false);
		expect(declarator?.holders?.length).toBe(2);
		expect(binding?.holders?.length).toBe(2);
	});
});

describe('a path one of whose arms is a copy that shows the other\'s kind without one of its slots', () => {
	const held = (content: unknown) => field('item', content);
	const bare = { type: ALIAS, content: sym('_bare'), named: true, value: 'param' };
	const rules = {
		program: repeat(choice(sym('lists'), sym('results'))),
		lists: seq(str('('), held(sym('param')), str(')')),
		results: seq(str('to'), held(bare)),
		param: seq(field('names', repeat(sym('identifier'))), str(':'), field('type', sym('identifier'))),
		_bare: seq(str(':'), field('type', sym('identifier'))),
		identifier: { type: PATTERN, value: '[a-z]+' }
	} as never;
	const arms = () => armsAt('declaration.parameter', rules, ['lists', 'results'], ['(param) @declaration.parameter', '(param names: (_) @names)', '(param type: (_) @type)']);

	it('builds at the root through the kind itself, and keeps the copy to its holders', async () => {
		const { root, armOf } = await arms();
		expect(root).toBe(true);
		expect(armOf('param').holders).toBeUndefined();
		expect(armOf('_bare').holders?.length).toBe(1);
	});

	it('takes the list the copy lacks where it is empty, as the read of the copy states it', async () => {
		const { armOf } = await arms();
		expect(armOf('_bare').when).toContainEqual({ empty: ['names'] });
	});
});

describe('a path whose arms their slots tell apart, each missing from a seat that takes the other', () => {
	it("has no root build, though one arm's built slots include the other's", async () => {
		const held = (content: unknown) => field('item', content);
		const rules = {
			program: repeat(choice(sym('lets'), sym('vars'), sym('shorts'), sym('longs'))),
			lets: seq(str('let'), held(choice(sym('short'), sym('long')))),
			vars: seq(str('var'), held(choice(sym('short'), sym('long')))),
			shorts: seq(str('s'), held(choice(sym('short'), sym('identifier')))),
			longs: seq(str('l'), held(choice(sym('long'), sym('identifier')))),
			short: seq(str('-'), field('name', sym('identifier'))),
			long: seq(str('+'), field('name', sym('identifier')), str(':'), field('mark', sym('identifier'))),
			identifier: { type: PATTERN, value: '[a-z]+' }
		} as never;
		const { root, armOf } = await armsAt('clause.arm', rules, ['lets', 'vars', 'shorts', 'longs'], ['(short) @clause.arm', '(short name: (_) @name)', '(long) @clause.arm', '(long name: (_) @name)', '(long mark: (_) @mark)']);
		expect(root).toBe(false);
		expect(armOf('short').holders?.length).toBe(3);
		expect(armOf('long').holders?.length).toBe(3);
	});
});

describe('a path one of whose arms every seat takes, their slots telling the others apart', () => {
	it('builds each of them at the root, one missing from a seat included', async () => {
		const held = (content: unknown) => field('item', content);
		const rules = {
			program: repeat(choice(sym('lets'), sym('vars'), sym('longs'))),
			lets: seq(str('let'), held(choice(sym('short'), sym('long')))),
			vars: seq(str('var'), held(choice(sym('short'), sym('long')))),
			longs: seq(str('l'), held(choice(sym('long'), sym('identifier')))),
			short: seq(str('-'), field('name', sym('identifier'))),
			long: seq(str('+'), field('name', sym('identifier')), str(':'), field('mark', sym('identifier'))),
			identifier: { type: PATTERN, value: '[a-z]+' }
		} as never;
		const { root, armOf } = await armsAt('clause.arm', rules, ['lets', 'vars', 'longs'], ['(short) @clause.arm', '(short name: (_) @name)', '(long) @clause.arm', '(long name: (_) @name)', '(long mark: (_) @mark)']);
		expect(root).toBe(true);
		expect(armOf('long').holders).toBeUndefined();
		expect(armOf('short').holders).toBeUndefined();
	});
});

describe('a path one of whose arms every seat takes, the other told from it by what its slot holds', () => {
	it('keeps the other to its holders, since a structure states neither', async () => {
		const held = (content: unknown) => field('item', content);
		const rules = {
			program: repeat(choice(sym('lets'), sym('vars'), sym('longs'))),
			lets: seq(str('let'), held(choice(sym('words'), sym('wides')))),
			vars: seq(str('var'), held(choice(sym('words'), sym('wides')))),
			longs: seq(str('l'), held(choice(sym('words'), sym('identifier')))),
			words: seq(str('-'), field('body', sym('call'))),
			wides: seq(str('-'), field('body', choice(sym('call'), sym('group')))),
			call: seq(str('c'), field('name', sym('identifier'))),
			group: seq(str('('), field('name', sym('identifier')), str(')')),
			identifier: { type: PATTERN, value: '[a-z]+' }
		} as never;
		const { root, armOf } = await armsAt('clause.arm', rules, ['lets', 'vars', 'longs'], ['(words) @clause.arm', '(words body: (_) @body)', '(wides) @clause.arm', '(wides body: (_) @body)', '(call) @expression.call', '(call name: (_) @name)', '(group) @expression.group', '(group name: (_) @name)']);
		expect(root).toBe(true);
		expect(armOf('words').holders).toBeUndefined();
		expect(armOf('wides').holders?.length).toBe(2);
	});
});

describe('a path whose arms a modifier tells apart', () => {
	const held = (content: unknown) => field('item', content);
	const rules = {
		program: repeat(choice(sym('lets'), sym('vars'), sym('shorts'), sym('longs'))),
		lets: seq(str('let'), held(choice(sym('short'), sym('long')))),
		vars: seq(str('var'), held(choice(sym('short'), sym('long')))),
		shorts: seq(str('s'), held(choice(sym('short'), sym('identifier')))),
		longs: seq(str('l'), held(choice(sym('long'), sym('identifier')))),
		short: seq(str('-'), field('name', sym('identifier'))),
		long: seq(str('asserts'), field('name', sym('identifier'))),
		identifier: { type: PATTERN, value: '[a-z]+' }
	};
	const claims = ['(short) @clause.arm', '(short name: (_) @name)', '(long) @clause.arm', '(long name: (_) @name)'];

	it.each([
		{ missing: 'each missing from a seat that takes the other', holders: ['lets', 'shorts', 'longs'] },
		{ missing: 'one of them missing from a seat', holders: ['lets', 'vars', 'shorts'] }
	])('builds at the root through each of them, since the modifier a structure states or leaves out names its arm, $missing', async ({ holders }) => {
		const { program: _, lets, vars, shorts, longs, ...kinds } = rules;
		const taken = Object.fromEntries(Object.entries({ lets, vars, shorts, longs }).filter(([name]) => holders.includes(name)));
		const { root, armOf } = await armsAt('clause.arm', { program: repeat(choice(...holders.map(sym))), ...taken, ...kinds } as never, holders, [...claims, '(long "asserts" @asserts)'], modifierVocabulary('asserts'));
		expect(armOf('long').when).toContainEqual({ modifier: 'asserts', set: true });
		expect(armOf('short').when).toContainEqual({ modifier: 'asserts', set: false });
		expect(root).toBe(true);
		expect(armOf('short').holders).toBeUndefined();
		expect(armOf('long').holders).toBeUndefined();
	});
});

describe('a path whose arms the kind of a required slot tells apart, each missing from a seat that takes the other', () => {
	const held = (content: unknown) => field('item', content);
	const body = (content: unknown) => field('body', content);
	const rulesOf = (short: unknown, long: unknown) =>
		({
			program: repeat(choice(sym('lets'), sym('shorts'), sym('longs'))),
			lets: seq(str('let'), held(choice(sym('short'), sym('long')))),
			shorts: seq(str('s'), held(choice(sym('short'), sym('identifier')))),
			longs: seq(str('l'), held(choice(sym('long'), sym('identifier')))),
			short: seq(str('-'), short),
			long: seq(str('+'), long),
			call: seq(str('c'), field('name', sym('identifier'))),
			group: seq(str('('), field('name', sym('identifier')), str(')')),
			identifier: { type: PATTERN, value: '[a-z]+' }
		}) as never;
	const CLAIMS = [
		...['short', 'long'].flatMap((kind) => [`(${kind}) @clause.arm`, `(${kind} body: (_) @body)`]),
		'(call) @expression.call',
		'(call name: (_) @name)',
		'(group) @expression.group',
		'(group name: (_) @name)'
	];
	const arms = (short: unknown, long: unknown) => armsAt('clause.arm', rulesOf(short, long), ['lets', 'shorts', 'longs'], CLAIMS);

	it('builds at the root through each of them, since what a structure states there names its arm', async () => {
		const { root, armOf } = await arms(body(sym('call')), body(sym('group')));
		expect(root).toBe(true);
		expect(armOf('short').holders).toBeUndefined();
		expect(armOf('long').holders).toBeUndefined();
	});

	it.each([
		['one of them takes the kinds of the other too', body(sym('call')), body(choice(sym('call'), sym('group')))],
		['the slot may be left out', optional(body(sym('call'))), optional(body(sym('group')))]
	])('has no root build when %s', async (_, short, long) => {
		const { root, armOf } = await arms(short, long);
		expect(root).toBe(false);
		expect(armOf('short').holders?.length).toBe(2);
		expect(armOf('long').holders?.length).toBe(2);
	});
});

describe("a path whose arms their texts tell apart, each missing from a seat that takes the other", () => {
	it("builds at the root through the arm that takes any text: a word's text arm stays in its holders", async () => {
		const held = (content: unknown) => field('item', content);
		const rules = {
			program: repeat(choice(sym('lets'), sym('vars'), sym('supers'), sym('names'))),
			lets: seq(str('let'), held(choice(sym('super'), sym('identifier')))),
			vars: seq(str('var'), held(choice(sym('super'), sym('identifier')))),
			supers: seq(str('up'), held(choice(sym('super'), sym('crate')))),
			names: seq(str('name'), held(sym('identifier'))),
			super: str('super'),
			crate: str('crate'),
			identifier: { type: PATTERN, value: '[a-z]+' }
		} as never;
		const { root, armOf } = await armsAt('identifier', rules, ['lets', 'vars', 'supers', 'names'], ['(super) @identifier', '(crate) @identifier', '(identifier) @identifier']);
		expect(armOf('super').when).toContainEqual({ text: 'super' });
		expect(root).toBe(true);
		expect(armOf('identifier').holders).toBeUndefined();
		expect(armOf('super').holders?.length).toBe(3);
	});
});

describe('an arm only the last position of a list takes', () => {
	it("is held at the list's slot under the name the slot has, not the name its last position would have alone", async () => {
		const raw = await evaluateTempGrammar(
			{
				extras: '/\\s/',
				rules: [
					'source: ($) => repeat(choice($.block, $.goto))',
					"block: ($) => seq('{', field('arm', repeat($.plain)), field('arm', choice($.plain, $.tail)), '}')",
					"goto: ($) => seq('goto', field('to', choice($.plain, $.num)))",
					"plain: ($) => seq('-', field('name', $.word))",
					"tail: ($) => seq('+', field('name', $.num))",
					'num: () => /[0-9]+/'
				].join(', ')
			},
			''
		);
		const claims = ['(block) @statement.block', '(block arm: (_) @arms)', '(goto) @statement.goto', '(goto to: (_) @to)', '(plain) @clause.arm', '(plain name: (_) @name)', '(tail) @clause.arm', '(tail name: (_) @name)'];
		const { nodeMap, generatedIdTables } = assemblePredicted(raw);
		hydrateSlotRefs(nodeMap);
		const input = { grammar: 'g', bindings: await readBindings(claims.join('\n')), model: slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw), textTokens: new Set<string>(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY };
		const { paths } = emitPortable(input, nodeMap, collectKindEntries(nodeMap, generatedIdTables), new Map()).emit.table;
		const tail = paths['clause.arm']!.arms.find((arm) => arm.kind === nodeMap.nodes.get('tail')!.kindId)!;
		const seats = paths['statement.block']!.arms[0]!.slots[0]!.seats;
		expect(tail.holders).toEqual([seats.find((seat) => seat.final === true)!.at]);
	});
});

describe('a path one of whose arms a list takes in every place, its last one included', () => {
	it('keeps that arm to the list, a slot of another holder taking the other arm only', async () => {
		const raw = await evaluateTempGrammar(
			{
				extras: '/\\s/',
				rules: [
					'source: ($) => repeat(choice($.block, $.goto))',
					"block: ($) => seq('{', field('arms', repeat($.plain)), field('arms', choice($.plain, $.tail)), '}')",
					"goto: ($) => seq('goto', field('to', choice($.tail, $.num)))",
					"plain: ($) => seq('-', field('name', $.word))",
					"tail: ($) => seq('+', field('name', $.num))",
					'num: () => /[0-9]+/'
				].join(', ')
			},
			''
		);
		const claims = ['(block) @statement.block', '(block arms: (_) @arms)', '(goto) @statement.goto', '(goto to: (_) @to)', '(plain) @clause.arm', '(plain name: (_) @name)', '(tail) @clause.arm', '(tail name: (_) @name)'];
		const { nodeMap, generatedIdTables } = assemblePredicted(raw);
		hydrateSlotRefs(nodeMap);
		const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw);
		const input = { grammar: 'g', bindings: await readBindings(claims.join('\n')), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY };
		const path = emitPortable(input, nodeMap, collectKindEntries(nodeMap, generatedIdTables), new Map()).emit.table.paths['clause.arm']!;
		const holdersOf = (kind: string) => path.arms.find((arm) => arm.kind === nodeMap.nodes.get(kind)!.kindId)!.holders;
		expect(holdersOf('plain')).toEqual([[nodeMap.nodes.get('block')!.kindId, 'arms']]);
		expect(holdersOf('tail')).toBeUndefined();
	});
});
