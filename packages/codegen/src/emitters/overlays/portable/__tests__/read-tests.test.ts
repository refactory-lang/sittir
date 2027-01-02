import { describe, expect, it } from 'vitest';
import type { SlotSubject } from '@semmetree/types';
import { type GrammarInput, readBindings, resolveRoutes } from '../../../../bindings/index.ts';
import { distinctReadEntries, loweredPlan, portableFactOf, readTestOf, tableReadEntries } from '../read-tests.ts';
import { testedFormsOf } from '../tested-forms.ts';
import { makeMinimalNodeMap } from '../../../../__tests__/helpers/node-map-fixtures.ts';
import { modelNode as node, modelSlot as slot } from '../../../../__tests__/helpers/slot-model.ts';
import { EMPTY_VOCABULARY } from '../../../../__tests__/helpers/vocabulary.ts';

const MODEL = new Map(
	[
		node('function_definition', [slot('name', ['identifier']), slot('body', ['block'])]),
		node('decorated_definition', [slot('decorators', ['decorator'], { multiple: true }), slot('definition', ['function_definition'])]),
		node('decorator', [slot('expression', ['identifier']), slot('arguments', ['args'], { required: false })]),
		node('string', [slot('start', ['string_start']), slot('content', ['string_content'], { multiple: true })]),
		node('binary', [slot('left', ['identifier']), slot('operator', [], { terminals: ['+', '-'] }), slot('right', ['identifier'])]),
		node('identifier'),
		node('boolean'),
		{ ...node('type_identifier', [slot('content', ['identifier'])]), modelType: 'supertypeEnvelope' },
		node('fn', [slot('params', ['params'])]),
		node('params', [slot('items', ['param'], { multiple: true })]),
		node('param', [slot('element', ['self', 'plain'])]),
		node('self'),
		node('plain'),
		node('annotated', [slot('type', ['type_identifier', 'identifier'])]),
		node('cmp', [slot('left', ['identifier']), slot('ops', ['cmp_op'], { multiple: true })]),
		node('cmp_op', [slot('operators', [], { terminals: ['==', '<'] }), slot('right', ['identifier'])]),
		node('field_def', [slot('accessor', [], { required: false, storage: 'boolean', terminals: ['accessor'] }), slot('name', ['identifier'])]),
		node('member', [slot('modifier', ['modifier'], { required: false })]),
		{ ...node('args', [slot('items', ['identifier'], { multiple: true })]), modelType: 'list', list: { trailing: 'optional' as const, separator: ',' } },
		{ ...node('modifier'), modelType: 'enum', enumMembers: [{ kind: 'private_keyword', text: 'private' }, { kind: 'public_keyword', text: 'public' }] }
	].map((n) => [n.kind, n])
);

const SLOTS = {
	'function_definition.name': { slots: { 100: 0 } },
	'decorated_definition.decorators': { slots: { 101: 1 } },
	'decorator.expression': { slots: { 102: 2 } },
	'decorator.arguments': { slots: { 102: 3 } },
	'string.start': { slots: { 103: 0 } },
	'binary.operator': { slots: { 104: 1 } },
	'type_identifier.content': { slots: { 105: 2 } },
	'fn.params': { slots: { 106: 0 } },
	'params.items': { slots: { 107: 1 } },
	'param.element': { slots: { 108: 2 } },
	'annotated.type': { slots: { 109: 0 } },
	'cmp.ops': { slots: { 110: 1 } },
	'cmp_op.operators': { slots: { 111: 2 } },
	'field_def.accessor': { slots: { 112: 0 } },
	'member.modifier': { slots: { 113: 1 } },
	'args.items': { slots: { 114: 0 } }
} as const satisfies Readonly<Record<string, SlotSubject>>;
const BY_KEY: Readonly<Record<string, SlotSubject>> = SLOTS;

const PRESENCE: Readonly<Record<string, string>> = { 'field_def.accessor': 'accessor' };

const presenceKeywordOf = (owner: string, name: string): string | undefined => PRESENCE[`${owner}.${name}`];

const TYPES: Readonly<Record<string, number>> = { param: 30, self: 31, plain: 32, type_identifier: 33, cmp_op: 34, modifier: 35, private_keyword: 36, public_keyword: 37 };

const testsOf = async (bindings: string, kind: string) => {
	const input: GrammarInput = { grammar: 'g', bindings: await readBindings(bindings), model: MODEL, textTokens: new Set(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY };
	const entries = resolveRoutes(input).readEntries.get(kind) ?? [];
	return entries.map((entry) => [entry.vocab, readTestOf(entry, MODEL, (owner, name) => BY_KEY[`${owner}.${name}`], presenceKeywordOf, (kind) => TYPES[kind])]);
};

const NEGATED_SITE = '((decorated_definition (decorator !arguments (identifier) @_d) (function_definition) @declaration.method.static) (#eq? @_d "staticmethod"))';

describe('readTestOf', () => {
	it('tests a claim on a list\'s own separator as two items or a trailing one', async () => {
		expect(await testsOf('(args ",") @expression.tuple', 'args')).toEqual([
			['expression.tuple', [{ up: 0, via: [], plan: { op: 'or', of: [{ op: 'count', min: 2, ...SLOTS['args.items'] }, { op: 'delimiter', delimiter: 2 }] } }]]
		]);
	});

	it('tests a plain claim by nothing', async () => {
		expect(await testsOf('(boolean) @literal.boolean', 'boolean')).toEqual([['literal.boolean', []]]);
	});

	it("tests a literal claim's split by its own claim alone, though the split has no slot for the literal", async () => {
		const split = { ...node('constructor_declaration', [slot('body', ['block'])]), splitFrom: 'function_definition' };
		const model = new Map([...MODEL, [split.kind, split]]);
		const bindings = await readBindings(['((function_definition name: (identifier) @name) @declaration.constructor (#eq? @name "__init__"))', '(constructor_declaration) @declaration.constructor'].join('\n'));
		const entries = resolveRoutes({ grammar: 'g', bindings, model, textTokens: new Set(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY }).readEntries;
		const testOf = (kind: string) =>
			entries.get(kind)!.map((entry) => readTestOf(entry, model, (owner, name) => BY_KEY[`${owner}.${name}`], presenceKeywordOf, (k) => TYPES[k]));
		expect(testOf('constructor_declaration')).toEqual([[]]);
		expect(testOf('function_definition')).toEqual([[{ up: 0, via: [], plan: { op: 'eq', text: '__init__', ...SLOTS['function_definition.name'] } }]]);
	});

	it('compares the claimed node\'s own text when the predicate tests the claim\'s capture', async () => {
		expect(await testsOf('((boolean) @literal.boolean.true (#eq? @literal.boolean.true "true"))', 'boolean')).toEqual([
			['literal.boolean.true', [{ up: 0, via: [], plan: { op: 'eq', text: 'true', self: true } }]]
		]);
	});

	it('compares an alias\'s own text through the content it wraps', async () => {
		expect(await testsOf('((type_identifier) @type.primitive (#match? @type.primitive "^u8$"))', 'type_identifier')).toEqual([
			['type.primitive', [{ up: 0, via: [SLOTS['type_identifier.content']], plan: { op: 'match', pattern: '^u8$', self: true } }]]
		]);
	});

	it('tests an alias child\'s own kind, not the content it wraps', async () => {
		expect(await testsOf('(annotated type: (type_identifier)) @type.annotated.named', 'annotated')).toEqual([
			['type.annotated.named', [{ up: 0, via: [], plan: { op: 'is', types: [33], ...SLOTS['annotated.type'] } }]]
		]);
	});

	it('compares a slot by its parser routes, and a pin by its grammar slot\'s', async () => {
		expect(
			await testsOf(
				[
					'((function_definition name: (identifier) @name) @declaration.method.special (#match? @name "^__(?<stem>.*)__$"))',
					'(binary operator: "+") @expression.binary.add'
				].join('\n'),
				'function_definition'
			)
		).toEqual([
			['declaration.method.special', [{ up: 0, via: [], plan: { op: 'match', pattern: '^__(?<stem>.*)__$', ...SLOTS['function_definition.name'] } }]]
		]);
		expect(await testsOf('(binary operator: "+") @expression.binary.add', 'binary')).toEqual([
			['expression.binary.add', [{ up: 0, via: [], plan: { op: 'eq', text: '+', ...SLOTS['binary.operator'] } }]]
		]);
	});

	it('compares a hidden capture under the claimed node through the slot that holds it', async () => {
		expect(await testsOf('((string (string_start) @_p) @literal.string.interpolated (#match? @_p "^[a-zA-Z]*[fFtT]"))', 'string')).toEqual([
			['literal.string.interpolated', [{ up: 0, via: [], plan: { op: 'match', pattern: '^[a-zA-Z]*[fFtT]', ...SLOTS['string.start'] } }]]
		]);
	});

	it('runs a placed predicate on the enclosing node that holds its capture, stepping down to the compared slot', async () => {
		expect(
			await testsOf(
				'((decorated_definition (decorator (identifier) @_d) (function_definition) @declaration.method.static) (#eq? @_d "staticmethod"))',
				'function_definition'
			)
		).toEqual([
			[
				'declaration.method.static',
				[
					{
						up: 1,
						via: [SLOTS['decorated_definition.decorators']],
						plan: { op: 'eq', text: 'staticmethod', ...SLOTS['decorator.expression'] }
					}
				]
			]
		]);
	});

	it('tests a field a placed predicate\'s site negates as absent from the node that holds the capture', async () => {
		const [[, test] = []] = await testsOf(NEGATED_SITE, 'function_definition');
		expect(test).toEqual([
			{ up: 1, via: [SLOTS['decorated_definition.decorators']], plan: { op: 'absent', ...SLOTS['decorator.arguments'] } },
			{ up: 1, via: [SLOTS['decorated_definition.decorators']], plan: { op: 'eq', text: 'staticmethod', ...SLOTS['decorator.expression'] } }
		]);
	});

	it('tests a field a node below the claimed one negates as absent from that node', async () => {
		expect(await testsOf('(decorated_definition decorators: (decorator !arguments)) @declaration.method', 'decorated_definition')).toEqual([
			['declaration.method', [{ up: 0, via: [SLOTS['decorated_definition.decorators']], plan: { op: 'absent', ...SLOTS['decorator.arguments'] } }]]
		]);
	});

	it('tests nothing for a negated field below the claimed node that the node it stands on never holds', async () => {
		expect(await testsOf('(decorated_definition definition: (function_definition !arguments)) @declaration.method', 'decorated_definition')).toEqual([['declaration.method', []]]);
	});

	it('refuses a negated field at a placed predicate\'s site whose node has no slot for it, naming the node and the field', async () => {
		await expect(testsOf(NEGATED_SITE.replace('!arguments', '!missing'), 'function_definition')).rejects.toThrow('no slot of decorator holds {"field":"missing"');
	});

	it('tests the type of a captured node, stepping through the anchored first child of a list', async () => {
		expect(await testsOf('((fn (params . (param (self) @r))) @declaration.method (#kind-eq? @r "self"))', 'fn')).toEqual([
			[
				'declaration.method',
				[{ up: 0, via: [SLOTS['fn.params'], { ...SLOTS['params.items'], anchor: 'first' }], plan: { op: 'is', types: [31], ...SLOTS['param.element'] } }]
			]
		]);
	});

	it('negates a type test over every node a list step reaches', async () => {
		expect(await testsOf('((fn (params (param (_) @_r))) @declaration.method.static (#not-kind-eq? @_r "self" "plain"))', 'fn')).toEqual([
			[
				'declaration.method.static',
				[{ up: 0, via: [SLOTS['fn.params'], SLOTS['params.items']], plan: { op: 'not', of: { op: 'is', types: [31, 32], ...SLOTS['param.element'] } } }]
			]
		]);
	});

	it('steps to a slot\'s only node when the anchors place it after a node of another slot and last', async () => {
		expect(await testsOf('(cmp . (_) . (cmp_op operators: "<") .) @expression.binary.less', 'cmp')).toEqual([
			['expression.binary.less', [{ up: 0, via: [{ ...SLOTS['cmp.ops'], anchor: 'only' }], plan: { op: 'eq', text: '<', ...SLOTS['cmp_op.operators'] } }]]
		]);
	});

	it('tests two adjacent nodes of one slot as the slot not holding exactly one', async () => {
		expect(await testsOf('(cmp (cmp_op) . (cmp_op)) @expression.binary.chain', 'cmp')).toEqual([
			['expression.binary.chain', [{ up: 0, via: [{ ...SLOTS['cmp.ops'], anchor: 'only' }], plan: { op: 'not', of: { op: 'is', types: [34], self: true } } }]]
		]);
	});

	it('keeps an anchored last step as a step, and tests the node it reaches', async () => {
		expect(await testsOf('((params . (param) @p) @list.parameters (#kind-eq? @p "param"))', 'params')).toEqual([
			['list.parameters', [{ up: 0, via: [{ ...SLOTS['params.items'], anchor: 'first' }], plan: { op: 'is', types: [30], self: true } }]]
		]);
	});

	it('tests a child the pattern names by the type of its kind, once though a predicate restates it', async () => {
		expect(await testsOf('(param (self)) @declaration.parameter.receiver', 'param')).toEqual([
			['declaration.parameter.receiver', [{ up: 0, via: [], plan: { op: 'is', types: [31], ...SLOTS['param.element'] } }]]
		]);
		expect(await testsOf('((param (self) @r) @declaration.parameter.receiver (#kind-eq? @r "self"))', 'param')).toEqual([
			['declaration.parameter.receiver', [{ up: 0, via: [], plan: { op: 'is', types: [31], ...SLOTS['param.element'] } }]]
		]);
	});

	it('tests a slot capture on an optional grammar slot as holding no node of another kind', async () => {
		const model = new Map([...MODEL, ['opt', node('opt', [slot('element', ['self', 'plain'], { required: false })])]]);
		const input: GrammarInput = { grammar: 'g', bindings: await readBindings('(opt (self) @receiver) @declaration.parameter.receiver'), model, textTokens: new Set(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY };
		const [entry] = resolveRoutes(input).readEntries.get('opt') ?? [];
		expect(readTestOf(entry!, model, (owner, name) => (owner === 'opt' ? SLOTS['param.element'] : BY_KEY[`${owner}.${name}`]), presenceKeywordOf, (kind) => TYPES[kind])).toEqual([
			{ up: 0, via: [], plan: { op: 'not', of: { op: 'is', types: [32], ...SLOTS['param.element'] } } }
		]);
	});

	it('tests an enum kind\'s child by the kind and every member kind, since the reader holds the node as its member', async () => {
		expect(await testsOf('(member (modifier "private")) @declaration.member.private', 'member')).toEqual([
			[
				'declaration.member.private',
				[
					{ up: 0, via: [], plan: { op: 'is', types: [35, 36, 37], ...SLOTS['member.modifier'] } },
					{ up: 0, via: [], plan: { op: 'eq', text: 'private', ...SLOTS['member.modifier'] } }
				]
			]
		]);
	});

	it('tests a pin on a boolean slot by the keyword\'s presence, since the slot holds true, not the keyword\'s text', async () => {
		expect(await testsOf('(field_def accessor: "accessor") @declaration.property', 'field_def')).toEqual([
			['declaration.property', [{ up: 0, via: [], plan: { op: 'present', ...SLOTS['field_def.accessor'] } }]]
		]);
	});

	it('leaves out a comparison of an enum member\'s own text its fixed text decides', async () => {
		expect(await testsOf('((modifier) @access.private (#eq? @access.private "private"))', 'private_keyword')).toEqual([['access.private', []]]);
		expect(await testsOf('((modifier) @access.private (#eq? @access.private "private"))', 'public_keyword')).toEqual([]);
	});

	it('refuses a pin on a boolean slot whose text is not the slot\'s keyword, which no node could hold', async () => {
		await expect(testsOf('(field_def accessor: "readonly") @declaration.property', 'field_def')).rejects.toThrow(
			/declaration\.property.*accessor.*keyword 'accessor'/
		);
	});

	it('refuses a type test that names a kind with no type', async () => {
		await expect(testsOf('((fn (params (param (self) @_r))) @declaration.method (#kind-eq? @_r "nope"))', 'fn')).rejects.toThrow(
			/declaration\.method.*nope/
		);
	});

	it('refuses a pattern no native evaluator can answer, naming the claim and the construct', async () => {
		await expect(testsOf('((boolean) @literal.boolean.x (#match? @literal.boolean.x "^t(?=rue)"))', 'boolean')).rejects.toThrow(
			/literal\.boolean\.x.*the look-ahead \(\?=/
		);
	});

	it('refuses a predicate it cannot compile, naming the claim', async () => {
		await expect(testsOf('((boolean) @literal.boolean.x (#not-eq? @literal.boolean.x "x"))', 'boolean')).rejects.toThrow(
			/literal\.boolean\.x.*not-eq/
		);
	});
});

const routesOf = async (bindings: string) =>
	resolveRoutes({ grammar: 'g', bindings: await readBindings(bindings), model: MODEL, textTokens: new Set(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY });

describe('loweredPlan', () => {
	it('keeps a negation outside the steps, since a condition speaks of all the nodes they reach together', () => {
		const step = { slots: { 7: 1 }, anchor: 'only' } as const;
		const is = { op: 'is', types: [9], self: true } as const;
		expect(loweredPlan([step], { op: 'not', of: is })).toEqual({ op: 'not', of: { op: 'child', ...step, of: is } });
		expect(loweredPlan([step], { op: 'or', of: [is, { op: 'not', of: is }] })).toEqual({ op: 'or', of: [{ op: 'child', ...step, of: is }, { op: 'not', of: { op: 'child', ...step, of: is } }] });
	});
});

describe('portableFactOf', () => {
	const factsOf = async (bindings: string) => {
		const input: GrammarInput = { grammar: 'g', bindings: await readBindings(bindings), model: MODEL, textTokens: new Set(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY };
		const subjectOf = (owner: string, name: string): SlotSubject | undefined => BY_KEY[`${owner}.${name}`];
		return (resolveRoutes(input).readEntries.get('function_definition') ?? []).map((entry) => portableFactOf(entry, readTestOf(entry, MODEL, subjectOf, presenceKeywordOf, (kind) => TYPES[kind]), MODEL, subjectOf, (_, name) => name));
	};

	it('tests one item for the text it holds and the field it leaves out, and records the text alone as what the item spells', async () => {
		const [plain] = await factsOf(NEGATED_SITE.replace('!arguments ', ''));
		const equal = { op: 'eq', text: 'staticmethod', ...SLOTS['decorator.expression'] };
		expect(plain).toMatchObject({ container: 'decorated_definition', slot: 'decorators', test: equal, spelled: SLOTS['decorator.expression'] });
		expect(await factsOf(NEGATED_SITE)).toEqual([{ ...plain, test: { op: 'and', of: [{ op: 'absent', ...SLOTS['decorator.arguments'] }, equal] } }]);
	});
});

describe('tableReadEntries', () => {
	it('rows each kind\'s read entries under its kind id', async () => {
		const routes = await routesOf(['(binary) @expression.binary', '(cmp) @expression.compare'].join('\n'));
		const rows = tableReadEntries(routes.readEntries, () => undefined, (kind) => TYPES[kind] ?? kind.length);
		expect([...rows.values()].map((read) => read.map(({ vocab }) => vocab))).toEqual([['expression.binary'], ['expression.compare']]);
	});

	it('refuses two kinds read under one kind id, since a read entry stamps only what it refines among its own kind\'s', async () => {
		const routes = await routesOf(['(binary) @expression.binary', '(cmp) @expression.binary.compare'].join('\n'));
		expect(() => tableReadEntries(routes.readEntries, () => undefined, () => 1)).toThrow(/binary and cmp read under one kind id/);
	});
});

describe('the form a refinement tests beyond its base path', () => {
	const beyond = async (kind: string, refinement: string) => {
		const entries = (await routesOf([`(${kind}) @declaration`, refinement].join('\n'))).readEntries.get(kind)!;
		return testedFormsOf(MODEL, makeMinimalNodeMap([])).formsReadBefore(kind, entries.find((entry) => entry.vocab === 'declaration')!, entries)[0];
	};

	it('is the slot it tests and the kinds it takes there', async () => {
		expect(await beyond('param', '(param (self)) @declaration.receiver')).toEqual({ path: [{ owner: 'param', slot: 'element' }], kinds: ['self'] });
	});

	it('is the deepest slot alone where it tests a kind further down, since the base path still reads the other nodes of the kinds on the way', async () => {
		expect(await beyond('params', '(params (param (self))) @declaration.receiver')).toEqual({ path: [{ owner: 'params', slot: 'items' }, { owner: 'param', slot: 'element' }], kinds: ['self'] });
	});

	it('is none where it tests a text or only counts values, since the base path still reads those kinds', async () => {
		expect(await beyond('cmp', '(cmp (cmp_op operators: "==")) @declaration.equal')).toBeUndefined();
		expect(await beyond('params', '(params . (_) . (_) .) @declaration.pair')).toBeUndefined();
	});
});

describe('distinctReadEntries', () => {
	it('writes a read once, refining every path any entry it stands for refines', async () => {
		const [entry] = (await routesOf('(binary) @expression.binary')).readEntries.get('binary')!;
		const read = distinctReadEntries([
			{ ...entry!, refines: ['expression'] },
			{ ...entry!, refines: ['expression.operation'] }
		]);
		expect(read.map(({ vocab, refines }) => [vocab, refines])).toEqual([['expression.binary', ['expression', 'expression.operation']]]);
	});
});
