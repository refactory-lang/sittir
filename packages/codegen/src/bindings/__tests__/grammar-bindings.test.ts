import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { ModelSlot } from '@semmetree/model/node-model-portable';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { evaluateSemmetreeGrammar, writeSemmetreeGrammarPackage } from '../../__tests__/helpers/semmetree-grammar.ts';
import { runTreeSitterCliCapturing } from '../../transpile/tree-sitter-cli.ts';
import { evaluate } from '../../dsl/evaluate.ts';
import type { RawGrammar } from '../../compiler/types.ts';
import type { GrammarBindingsInput } from '../grammar-bindings.ts';
import { refineClaims } from '../facts.ts';
import { formsOf, mountHoldersOf } from '../routes.ts';
import { vocabularyShortened } from '../vocabulary.ts';
import { compileWordMatcher } from '../../util/word-matcher.ts';
import { NO_FILE_TYPES } from '@semmetree/model/upstream-file-types';
import { lead, type Split } from '../../dsl/bind.ts';
import { match } from '../../dsl/primitives/narrow.ts';
import { grammarPackageDir, layerPath } from '../../grammars.ts';
import { BINDINGS_MODULE } from '@semmetree/model/grammars';
import { slotModelOf } from '../input.ts';
import { type BindingFacts, type ClaimFact, type GrammarBindings, type SlotRoute, type ModelNode, type SlotModel, deriveGrammarBindings, loadBindingsHash, printBindingsModule } from '../index.ts';
import { REGENERATE_BINDINGS_COMMAND } from '@semmetree/model/hash';

const claim = (vocab: string, kind: string, extra: Partial<ClaimFact> = {}): ClaimFact => ({
	vocab,
	kind,
	field: null,
	predicates: [],
	toplevel: true,
	within: [],
	fieldLiterals: {},
	absent: [],
	tokens: [],
	children: [],
	line: 1,
	...extra
});

const FACTS: BindingFacts = {
	claims: [
		claim('declaration.variable', 'let_item'),
		claim('expression.call', 'call'),
		claim('expression.call.method', 'call', { tokens: ['.'] }),
		claim('type.expression.unit', 'nope')
	],
	slots: [{ route: 'rename', owner: 'let_item', name: 'name', field: 'left', kind: null, after: null, anchor: null }],
	containers: [],
	templates: [],
	unclaimed: []
};
const FILE = 'packages/bindtest/bindings.scm';
const LEADS = [lead('parameters_elements', 'item', 'receiver', match('required_parameter', { pattern: [match('this')] }, 'this_parameter'), match('attributed_parameter', [match('self_parameter')]))];
const named = (...names: string[]): SlotRoute[] => names.map((name) => ({ route: 'kind', name, kind: name, path: undefined }));
const NO_MEMBERS: ReadonlyMap<string, readonly SlotRoute[]> = new Map();
const NO_MODEL: SlotModel = new Map();
const node = (kind: string, extra: Partial<ModelNode> = {}): ModelNode => ({
	kind,
	modelType: 'branch',
	unit: false,
	layout: false,
	seated: false,
	anon: false,
	hidden: false,
	clone: false,
	slots: [],
	subtypes: [],
	defaultSubtype: null,
	elementKinds: [],
	enumMembers: [],
	text: null,
	pattern: null,
	variantOf: null,
	splitFrom: null,
	aliasStorage: null,
	interiorPart: null,
	textLeavesThrough: [],
	shownAs: [],
	spells: [],
	templateLayout: { SEQ: [] },
	...extra
});
const RELAXING_MODEL: SlotModel = new Map([
	['meth_plain', node('meth_plain', { slots: [{ name: 'name', propertyName: 'name', required: true, multiple: false, storage: 'verbatim', kinds: ['identifier'], terminals: [], contextualKeywords: { identifier: ['get'] } }] })]
]);
const MODEL: SlotModel = new Map([
	['let_item', node('let_item')],
	['call', node('call')]
]);
const ROUTES = {
	slots: NO_MEMBERS,
	vocabOf: new Map([
		['let_item', 'declaration.variable'],
		['call', 'expression.call'],
		['nope', 'type.expression.unit']
	])
};
const VOCABULARY = new Map([
	['declaration.variable', new Set(['name'])],
	['expression.call', new Set<string>()]
]);

let dir: string;
let baseModule: string;
let base: RawGrammar;

// The fixture's layer is its own evaluated rules; a case that needs a different layer passes `layerRules` itself.
const bind = (
	input: Omit<GrammarBindingsInput, 'layerRules' | 'wordMatcher' | 'routes' | 'naming'> & { readonly routes: Omit<GrammarBindingsInput['routes'], 'claims'> } & Partial<Pick<GrammarBindingsInput, 'layerRules' | 'wordMatcher' | 'naming'>>
) =>
	deriveGrammarBindings({
		layerRules: input.base.rules,
		wordMatcher: compileWordMatcher(input.base.word, input.base.rules),
		naming: { shortened: new Set<string>(), subNamespaces: new Set<string>() },
		...input,
		routes: { ...input.routes, claims: refineClaims(input.facts.claims, (kind) => formsOf(input.model, kind), (kind) => mountHoldersOf(input.model, kind).map(({ holder }) => holder), new Set<string>()) }
	} as GrammarBindingsInput);

beforeAll(async () => {
	dir = mkdtempSync(join(tmpdir(), 'bindings-derive-'));
	baseModule = join(dir, 'base.mjs');
	writeFileSync(
		baseModule,
		`export default grammar({
	name: 'bindtest',
	rules: {
		source_file: $ => repeat($._item),
		_item: $ => choice($.let_item, $.call),
		let_item: $ => seq('let', field('left', $.identifier), ';'),
		call: $ => seq($.identifier, '(', ')', ';'),
		identifier: _ => /[a-z]+/
	}
});
`
	);
	base = await evaluateSemmetreeGrammar(baseModule, 'bindtest');
}, 120_000);

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('deriveGrammarBindings', () => {
	it("renames each plain claimed kind to its path's bound name, subkind first", () => {
		const { bindings } = bind({ file: FILE, facts: FACTS, base, vocabSlots: VOCABULARY, routes: ROUTES, model: NO_MODEL });
		expect(bindings.renames).toEqual({ let_item: 'variable_declaration', call: 'call_expression' });
	});

	it('makes no grammar change for a slot a claim drops', () => {
		const facts: BindingFacts = {
			...FACTS,
			slots: [{ route: 'dropped', owner: 'let_item', field: 'left', kind: null, after: null, anchor: null }]
		};
		const { bindings, report } = bind({ file: FILE, facts, base, vocabSlots: VOCABULARY, routes: ROUTES, model: NO_MODEL });
		expect(bindings.patches).toEqual(new Map());
		expect(report.residue.filter((r) => r.row.startsWith('let_item.'))).toEqual([]);
	});

	it('lands a field patch on the layer rule index when a blank() member sits before the field', () => {
		const layerRules = {
			...base.rules,
			let_item: {
				type: 'SEQ',
				members: [{ type: 'BLANK' }, { type: 'STRING', value: 'let' }, { type: 'FIELD', name: 'left', content: { type: 'SYMBOL', name: 'identifier' } }, { type: 'STRING', value: ';' }]
			}
		};
		const { bindings } = bind({ layerRules, file: FILE, facts: FACTS, base, vocabSlots: VOCABULARY, routes: ROUTES, model: NO_MODEL } as never);
		expect(bindings.patches).toEqual(new Map([['let_item', [[{ path: '2', edit: { field: 'name' } }]]]]));
	});

	it('leaves a field its name when the slot also reads through a form the field holds', () => {
		const facts: BindingFacts = {
			...FACTS,
			slots: [
				...FACTS.slots,
				{ route: 'nested', owner: 'let_item', name: 'name', parent: 'identifier', multiple: false, via: [{ field: 'left', kind: 'identifier', after: null, anchor: null }], field: null, kind: null, after: null, anchor: null }
			]
		};
		const { bindings, report } = bind({ file: FILE, facts, base, vocabSlots: VOCABULARY, routes: ROUTES, model: NO_MODEL });
		expect(bindings.patches).toEqual(new Map());
		expect(report.residue.filter((r) => r.row === 'let_item.name').map((r) => r.cause)).toContain('the slot reads through a form the field holds');
	});

	it("patches a slot routed to a field of another name into a field of the slot's name", () => {
		const { bindings } = bind({ file: FILE, facts: FACTS, base, vocabSlots: VOCABULARY, routes: ROUTES, model: NO_MODEL });
		expect(bindings.patches).toEqual(new Map([['let_item', [[{ path: '1', edit: { field: 'name' } }]]]]));
	});

	it("patches no field for a claim's capture that another claim on its kind neither inherits nor declares, and patches it once that claim declares the slot", () => {
		const facts: BindingFacts = {
			...FACTS,
			claims: [...FACTS.claims, claim('declaration.constant', 'let_item')],
			slots: [{ route: 'rename', owner: 'let_item', name: 'name', field: 'left', kind: null, after: null, anchor: null, claims: [0] }]
		};
		const patches = (constant: ReadonlySet<string>) =>
			bind({ file: FILE, facts, base, vocabSlots: new Map([...VOCABULARY, ['declaration.constant', constant]]), routes: ROUTES, model: NO_MODEL }).bindings.patches;
		expect(patches(new Set())).toEqual(new Map());
		expect(patches(new Set(['name']))).toEqual(new Map([['let_item', [[{ path: '1', edit: { field: 'name' } }]]]]));
	});

	it('patches no field for a slot an anchor ties to its neighbour: its grammar slot is a position, not a field', () => {
		const left = { route: 'rename', owner: 'let_item', name: 'name', field: 'left', kind: null, after: null, anchor: null } as const;
		const facts = { ...FACTS, slots: [{ ...left, adjacent: { previous: { field: null, kind: 'identifier', after: null, anchor: null } } }] };
		const { bindings, report } = bind({ file: FILE, facts, base, vocabSlots: VOCABULARY, routes: ROUTES, model: NO_MODEL });
		expect(bindings.patches).toEqual(new Map());
		expect(report.residue).toContainEqual({ cause: 'positional child', row: 'let_item.name' });
	});

	it('leaves each claim it does not turn into a grammar change in the residue, with the reason', () => {
		const { report } = bind({ file: FILE, facts: FACTS, base, vocabSlots: VOCABULARY, routes: ROUTES, model: NO_MODEL });
		expect(report.residue).toEqual([
			{ cause: 'token refinement', row: 'call → expression.call.method' },
			{ cause: 'not a base rule', row: 'nope → type.expression.unit' }
		]);
	});

	it('names a kind claimed plainly twice by its first claim, and checks its slots against the paths of the claims they attach to', () => {
		const facts: BindingFacts = {
			...FACTS,
			claims: [claim('expression.call', 'call'), claim('expression.invocation', 'call')],
			slots: [{ route: 'rename', owner: 'call', name: 'callee', field: null, kind: 'identifier', after: null, anchor: null }]
		};
		const { bindings, report } = bind({
			file: FILE,
			facts,
			base,
			vocabSlots: new Map([...VOCABULARY, ['expression.invocation', new Set<string>()]]),
			routes: ROUTES,
			model: MODEL
		});
		expect(bindings.renames).toEqual({ call: 'call_expression' });
		expect(report.residue).toEqual([
			{ cause: 'kind named by an earlier claim', row: 'call → expression.invocation' },
			{ cause: 'slot not in the vocabulary', row: 'call.callee' }
		]);
	});

	it("names no form by a claim that refines its supertype's claim with a test of its own, and still names a form by a plain claim", () => {
		const form = (kind: string, extra: Partial<ModelNode> = {}): ModelNode => ({
			kind,
			modelType: 'branch',
			unit: false,
			layout: false,
			seated: false,
			anon: false,
			hidden: false,
			clone: false,
			slots: [],
			subtypes: [],
			defaultSubtype: null,
			elementKinds: [],
			enumMembers: [],
			text: null,
			pattern: null,
			variantOf: '_item',
			splitFrom: null,
			aliasStorage: null,
			interiorPart: null,
			textLeavesThrough: [],
			shownAs: [],
			spells: [],
			...extra
		});
		const model: SlotModel = new Map([
			['_item', form('_item', { modelType: 'supertype', subtypes: ['let_item', 'call'], variantOf: null })],
			['let_item', form('let_item')],
			['call', form('call')]
		]);
		const parenthesized = { subject: { up: 0, down: [] }, kinds: ['identifier'], captured: false };
		const facts: BindingFacts = {
			...FACTS,
			claims: [claim('expression', '_item'), claim('expression.let', 'let_item'), claim('expression.call', 'call', { children: [parenthesized] })],
			slots: []
		};
		const { bindings, report } = bind({ file: FILE, facts, base, vocabSlots: VOCABULARY, routes: ROUTES, model });
		expect(bindings.renames.let_item).toBe('let_expression');
		expect(bindings.renames).not.toHaveProperty('call');
		expect(report.residue).toContainEqual({ cause: 'child-pattern refinement', row: 'call → expression.call' });
	});

	it("checks a form's slots against every claim path they attach to, its supertype's among them", () => {
		const form = (kind: string, extra: Partial<ModelNode> = {}): ModelNode => ({
			kind,
			modelType: 'branch',
			unit: false,
			layout: false,
			seated: false,
			anon: false,
			hidden: false,
			clone: false,
			slots: [],
			subtypes: [],
			defaultSubtype: null,
			elementKinds: [],
			enumMembers: [],
			text: null,
			pattern: null,
			variantOf: '_item',
			splitFrom: null,
			aliasStorage: null,
			interiorPart: null,
			textLeavesThrough: [],
			shownAs: [],
			spells: [],
			...extra
		});
		const model: SlotModel = new Map([
			['_item', form('_item', { modelType: 'supertype', subtypes: ['let_item', 'call'], variantOf: null })],
			['let_item', form('let_item')],
			['call', form('call')]
		]);
		const parenthesized = { subject: { up: 0, down: [] }, kinds: ['identifier'], captured: false };
		const facts: BindingFacts = { ...FACTS, claims: [claim('expression', '_item'), claim('expression.call', 'call', { children: [parenthesized] })], slots: [{ route: 'rename', owner: 'call', name: 'callee', field: null, kind: 'identifier', after: null, anchor: null }] };
		const routes = { slots: NO_MEMBERS, vocabOf: new Map([['_item', 'expression'], ['call', 'expression']]) };
		const { report } = bind({ file: FILE, facts, base, vocabSlots: new Map([['expression', new Set(['identifier'])], ['expression.call', new Set<string>()]]), routes, model });
		expect(report.residue).toContainEqual({ cause: 'slot not in the vocabulary', row: 'call.callee' });
		const declared = bind({ file: FILE, facts, base, vocabSlots: new Map([['expression', new Set(['identifier'])], ['expression.call', new Set(['callee'])]]), routes, model });
		expect(declared.report.residue).not.toContainEqual({ cause: 'slot not in the vocabulary', row: 'call.callee' });
	});

	describe('two kinds claiming one path', () => {
		const sharing = (slots: BindingFacts['slots']): BindingFacts => ({
			...FACTS,
			claims: [claim('expression.call', 'call'), claim('expression.call', 'let_item')],
			slots
		});
		const vocab = new Map([['expression.call', new Set(['name', 'callee', 'private', 'key'])]]);
		const routed = (call: readonly string[], letItem: readonly string[]): ReadonlyMap<string, readonly SlotRoute[]> =>
			new Map([
				['call', named(...call)],
				['let_item', named(...letItem)]
			]);
		const derive = (facts: BindingFacts, routedSlots: ReadonlyMap<string, readonly SlotRoute[]>, model: SlotModel = new Map([['call', node('call')], ['let_item', node('let_item')]])) =>
			bind({ file: FILE, facts, base, vocabSlots: vocab, routes: { slots: routedSlots, vocabOf: new Map([['call', 'expression.call'], ['let_item', 'expression.call']]) }, model });

		it("merges both under the path's name when they supply the same slots, as a form restricted to a context does", () => {
			const { bindings, report } = derive(sharing([]), routed(['parameters', 'body'], ['body', 'parameters']));
			expect(report.aliases).toEqual({ call: 'call_expression', let_item: 'call_expression' });
			expect(bindings.merges).toEqual([{ name: 'call_expression', kinds: ['call', 'let_item'] }]);
			expect(bindings.renames).toEqual({});
			expect([...bindings.patches.values()].flat(2).filter((patch) => 'alias' in patch.edit)).toEqual([]);
		});

		it('gives the merge the narrowing each claim names, and refuses a name on a kind no merge holds', () => {
			const placed = (path: string): BindingFacts => ({ ...FACTS, claims: [claim('expression.call', 'call', { place: 'Value' }), claim(path, 'let_item', { place: 'Statement' })], slots: [] });
			const merged = derive(placed('expression.call'), routed([], []));
			expect(merged.bindings.merges).toEqual([{ name: 'call_expression', kinds: ['call', 'let_item'], places: { call: 'Value', let_item: 'Statement' } }]);
			expect(merged.diagnostics).toEqual([]);
			const apart = derive(placed('expression.let'), routed([], []));
			expect(apart.bindings.merges).toEqual([]);
			expect(apart.diagnostics.map(({ code, ownerKind, canProceed }) => [code, ownerKind, canProceed])).toEqual([
				['place-without-merge', 'call', false],
				['place-without-merge', 'let_item', false]
			]);
		});

		it('refuses a kind whose claims name two narrowings, and takes one name stated twice', () => {
			const named = (second: string): BindingFacts => ({
				...FACTS,
				claims: [claim('expression.call', 'call', { place: 'Value' }), claim('expression.call', 'call', { place: second }), claim('expression.call', 'let_item')],
				slots: []
			});
			expect(derive(named('Statement'), routed([], [])).diagnostics.map(({ code, ownerKind, canProceed, message }) => [code, ownerKind, canProceed, message])).toEqual([
				['place-ambiguous', 'call', false, 'the claims of call name its narrowing Value and Statement; a kind has one']
			]);
			expect(derive(named('Value'), routed([], [])).diagnostics).toEqual([]);
		});

		it('keeps both kinds under their own grammar names, neither renamed nor merged, when their slots differ only in requiredness or arity', () => {
			const slot = (required: boolean, multiple: boolean): ModelSlot => ({ name: 'x', propertyName: 'x', required, multiple, storage: 'verbatim', kinds: [], terminals: [] });
			const listed: ModelSlot = { ...slot(true, false), chain: { storage: ['items'], slots: ['item'], list: true } };
			for (const [first, second] of [
				[slot(false, false), slot(true, false)],
				[slot(false, true), slot(true, false)],
				[listed, slot(true, false)]
			] as const) {
				const model: SlotModel = new Map([
					['call', node('call', { slots: [first] })],
					['let_item', node('let_item', { slots: [second] })]
				]);
				const { bindings, report } = derive(sharing([]), routed([], []), model);
				expect(bindings.merges).toEqual([]);
				expect(bindings.renames).toEqual({});
				expect(report.residue).toContainEqual({ cause: 'kinds of one path differ in shape, so each keeps its grammar name', row: 'call → expression.call' });
			}
		});

		it("keeps both kinds under their own grammar names when their template layouts differ, and folds them when the layouts differ only in a slot name the derivation's own edit makes one", () => {
			const slots = (name: string): ModelSlot[] => ['qualifier', name].map((each) => ({ name: each, propertyName: each, required: true, multiple: false, storage: 'verbatim', kinds: [], terminals: [] }));
			const layout = (separator: string, name: string) => ({ SEQ: [{ slot: 'qualifier', multiplicity: 'one' }, { STRING: separator }, { slot: name, multiplicity: 'one' }] });
			const modelOf = (call: unknown, letItem: unknown, letName = 'name'): SlotModel =>
				new Map([
					['call', node('call', { slots: slots('name'), templateLayout: call })],
					['let_item', node('let_item', { slots: slots(letName), templateLayout: letItem })]
				]);
			const apart = derive(sharing([]), routed([], []), modelOf(layout('::', 'name'), layout('.', 'name')));
			expect(apart.bindings.merges).toEqual([]);
			expect(apart.report.residue).toContainEqual({ cause: 'kinds of one path differ in shape, so each keeps its grammar name', row: 'call → expression.call' });
			const renamed = sharing([{ route: 'rename', owner: 'let_item', name: 'name', field: 'left', kind: null, after: null, anchor: null }]);
			expect(derive(renamed, routed([], []), modelOf(layout('::', 'name'), layout('::', 'left'), 'left')).report.aliases).toEqual({ call: 'call_expression', let_item: 'call_expression' });
			expect(derive(sharing([]), routed([], []), modelOf(layout('::', 'name'), layout('::', 'left'), 'left')).bindings.merges).toEqual([]);
		});

		it('keeps apart two kinds whose lists sit in swapped slots, as the compile does', () => {
			const items = (name: string): ModelSlot => ({ name, propertyName: name, required: true, multiple: true, storage: 'verbatim', kinds: ['word'], terminals: [] });
			const list = (slot: string, separator: string, modes: Readonly<Record<string, string>> = {}) => ({ slot, multiplicity: 'nonEmptyArray', separator: { STRING: separator }, ...modes });
			const model: SlotModel = new Map([
				['call', node('call', { slots: [items('left'), items('right')], templateLayout: { SEQ: [list('left', '|'), { STRING: ';' }, list('right', ',')] } })],
				['let_item', node('let_item', { slots: [items('left'), items('right')], templateLayout: { SEQ: [list('right', '|', { leading: 'mandatory' }), { STRING: ';' }, list('left', ',')] } })]
			]);
			expect(derive(sharing([]), routed([], []), model).bindings.merges).toEqual([]);
		});

		it('folds two kinds whose lists differ only in a separator one leads with, over the same kinds, and keeps them apart over other kinds or a separator one ends with', () => {
			const items = (kinds: readonly string[], minimum: 1 | 2): ModelSlot => ({ name: 'items', propertyName: 'items', required: true, multiple: true, minimum, storage: 'verbatim', kinds, terminals: [] });
			const list = (modes: Readonly<Record<string, string>> = {}) => ({ slot: 'items', multiplicity: 'nonEmptyArray', separator: { STRING: '|' }, ...modes });
			const modelOf = (letKinds: readonly string[], letModes: Readonly<Record<string, string>>): SlotModel =>
				new Map([
					['call', node('call', { slots: [items(['word'], 2)], templateLayout: list() })],
					['let_item', node('let_item', { slots: [items(letKinds, 1)], templateLayout: list(letModes) })]
				]);
			expect(derive(sharing([]), routed([], []), modelOf(['word'], { leading: 'mandatory' })).report.aliases).toEqual({ call: 'call_expression', let_item: 'call_expression' });
			expect(derive(sharing([]), routed([], []), modelOf(['digit'], { leading: 'mandatory' })).bindings.merges).toEqual([]);
			expect(derive(sharing([]), routed([], []), modelOf(['word'], { leading: 'mandatory', trailing: 'mandatory' })).bindings.merges).toEqual([]);
		});

		it('folds a kind into a group only when it agrees with every kind already there, as the compile checks every pair', () => {
			const items = (kinds: readonly string[], minimum: 1 | 2): ModelSlot => ({ name: 'items', propertyName: 'items', required: true, multiple: true, minimum, storage: 'verbatim', kinds, terminals: [] });
			const list = (modes: Readonly<Record<string, string>> = {}) => ({ slot: 'items', multiplicity: 'nonEmptyArray', separator: { STRING: '|' }, ...modes });
			const KINDS = ['call', 'let_item', 'new_item'];
			const model: SlotModel = new Map([
				['call', node('call', { slots: [items(['word'], 2)], templateLayout: list() })],
				['let_item', node('let_item', { slots: [items(['word'], 1)], templateLayout: list({ leading: 'mandatory' }) })],
				['new_item', node('new_item', { slots: [items(['digit'], 2)], templateLayout: list() })]
			]);
			const facts: BindingFacts = { ...FACTS, claims: KINDS.map((kind) => claim('expression.call', kind)), slots: [] };
			const routes = { slots: new Map(KINDS.map((kind) => [kind, named()] as const)), vocabOf: new Map(KINDS.map((kind) => [kind, 'expression.call'] as const)) };
			const withNewItem: RawGrammar = { ...base, rules: { ...base.rules, new_item: base.rules.let_item! } };
			expect(bind({ file: FILE, facts, base: withNewItem, vocabSlots: vocab, routes, model }).bindings.merges).toEqual([{ name: 'call_expression', kinds: ['call', 'let_item'] }]);
		});

		describe('and a slot of theirs holds kinds of a merge', () => {
			type Held = Readonly<Record<string, readonly string[]>>;
			const pair = (kind: string, held: Held) =>
				node(kind, {
					slots: Object.entries(held).map(([name, kinds]): ModelSlot => ({ name, propertyName: name, required: true, multiple: false, storage: 'verbatim', kinds, terminals: [] })),
					templateLayout: { SEQ: Object.keys(held).map((slot) => ({ slot, multiplicity: 'one' })) }
				});
			const mergesOf = (paths: Readonly<Record<string, Readonly<Record<string, Held>>>>, supertypes: Held = {}) => {
				const kinds = Object.entries(paths).flatMap(([path, held]) => Object.entries(held).map(([kind, slots]) => ({ path, kind, slots })));
				const model: SlotModel = new Map([
					...kinds.map(({ kind, slots }) => [kind, pair(kind, slots)] as const),
					...Object.entries(supertypes).map(([kind, subtypes]) => [kind, node(kind, { modelType: 'supertype', hidden: true, subtypes })] as const),
					['word', node('word', { modelType: 'pattern' })] as const
				]);
				const facts: BindingFacts = { ...FACTS, claims: kinds.map(({ path, kind }) => claim(path, kind)), slots: [] };
				const routes = { slots: new Map(kinds.map(({ kind, slots }) => [kind, named(...Object.keys(slots))] as const)), vocabOf: new Map(kinds.map(({ kind, path }) => [kind, path] as const)) };
				const rules = { ...base.rules, ...Object.fromEntries(kinds.map(({ kind }) => [kind, base.rules.let_item!])) };
				const vocabSlots = new Map(Object.keys(paths).map((path) => [path, new Set<string>()] as const));
				const { bindings } = bind({ file: FILE, facts, base: { ...base, rules }, vocabSlots, routes, model });
				return bindings.merges.map(({ kinds: merged }) => merged);
			};

			it('keeps them apart when each holds itself there, since a node of the merge carries one kind id', () => {
				expect(mergesOf({ 'expression.call': { name_path: { qualifier: ['word', 'name_path'], name: ['word'] }, type_path: { qualifier: ['word', 'type_path'], name: ['word'] } } })).toEqual([]);
			});

			it('merges them when both hold the same one there, or only one holds any', () => {
				expect(mergesOf({ 'expression.call': { name_path: { qualifier: ['word', 'name_path'], name: ['word'] }, type_path: { qualifier: ['word', 'name_path'], name: ['word'] } } })).toEqual([['name_path', 'type_path']]);
				expect(mergesOf({ 'expression.call': { name_path: { qualifier: ['word', 'name_path'], name: ['word'] }, type_path: { qualifier: ['word'], name: ['word'] } } })).toEqual([['name_path', 'type_path']]);
			});

			it('merges them when they reach different kinds of the merge through a supertype, as the generator does', () => {
				const through = { 'expression.call': { name_path: { body: ['names'] }, type_path: { body: ['types'] } } };
				const supertypes = { names: ['word', 'name_path'], types: ['word', 'type_path'] };
				expect(mergesOf(through, supertypes)).toEqual([['name_path', 'type_path']]);
			});

			it('keeps apart what holds different kinds of another merge, and merges it once that merge has come apart itself', () => {
				const outer = { outer_a: { item: ['inner_a'] }, outer_b: { item: ['inner_b'] } };
				expect(mergesOf({ 'expression.call': outer, 'expression.member': { inner_a: { value: ['word'] }, inner_b: { value: ['word'] } } })).toEqual([['inner_a', 'inner_b']]);
				expect(mergesOf({ 'expression.call': outer, 'expression.member': { inner_a: { value: ['word'] }, inner_b: { other: ['word'] } } })).toEqual([['outer_a', 'outer_b']]);
			});
		});

		it('keeps apart kinds whose field edits split a slot, since no name the bound grammar gives says what the split slot holds', () => {
			type GrammarRule = RawGrammar['rules'][string];
			const symbol = (name: string): GrammarRule => ({ type: 'SYMBOL', name });
			const body: GrammarRule = { type: 'SEQ', members: [{ type: 'STRING', value: '(' }, { type: 'CHOICE', members: [symbol('word'), symbol('digit')] }, { type: 'STRING', value: ')' }] };
			const pattern = (value: string): GrammarRule => ({ type: 'PATTERN', value });
			const withPair: RawGrammar = { ...base, rules: { ...base.rules, a: body, b: body, word: pattern('[a-z]+'), digit: pattern('[0-9]+') } };
			const content = (): ModelSlot => ({ name: 'content', propertyName: 'content', required: true, multiple: false, storage: 'verbatim', kinds: ['word', 'digit'], terminals: [] });
			const layout = { SEQ: [{ STRING: '(' }, { slot: 'content', multiplicity: 'one' }, { STRING: ')' }] };
			const model: SlotModel = new Map([
				['a', node('a', { slots: [content()], templateLayout: layout })],
				['b', node('b', { slots: [content()], templateLayout: layout })]
			]);
			const capture = (owner: string, name: string, kind: string) => ({ route: 'rename', owner, name, field: null, kind, after: null, anchor: null }) as const;
			const facts: BindingFacts = { ...FACTS, claims: [claim('expression.call', 'a'), claim('expression.call', 'b')], slots: [capture('a', 'content', 'digit'), capture('b', 'word', 'word'), capture('b', 'content', 'digit')] };
			const routes = { slots: new Map([['a', named()], ['b', named()]] as const), vocabOf: new Map([['a', 'expression.call'], ['b', 'expression.call']]) };
			const { bindings, report } = bind({ file: FILE, facts, base: withPair, vocabSlots: new Map([['expression.call', new Set(['word', 'digit', 'content'])]]), routes, model });
			expect(report.fieldWraps.map(({ owner, field }) => `${owner}.${field}`).sort()).toEqual(['a.digit', 'a.word', 'b.digit']);
			expect(bindings.merges).toEqual([]);
		});

		it('keeps apart a kind one of whose field edits wraps a child two of its slots hold, since the edit splits both', () => {
			type GrammarRule = RawGrammar['rules'][string];
			const symbol = (name: string): GrammarRule => ({ type: 'SYMBOL', name });
			const string = (value: string): GrammarRule => ({ type: 'STRING', value });
			const body: GrammarRule = { type: 'SEQ', members: [string('('), symbol('digit'), string(':'), { type: 'CHOICE', members: [symbol('digit'), symbol('word')] }, string(')')] };
			const pattern = (value: string): GrammarRule => ({ type: 'PATTERN', value });
			const withPair: RawGrammar = { ...base, rules: { ...base.rules, a: body, b: body, word: pattern('[a-z]+'), digit: pattern('[0-9]+') } };
			const slots = (): ModelSlot[] => [
				{ name: 'digit', propertyName: 'digit', required: true, multiple: false, storage: 'verbatim', kinds: ['digit'], terminals: [] },
				{ name: 'content', propertyName: 'content', required: true, multiple: false, storage: 'verbatim', kinds: ['digit', 'word'], terminals: [] }
			];
			const layout = { SEQ: [{ STRING: '(' }, { slot: 'digit', multiplicity: 'one' }, { STRING: ':' }, { slot: 'content', multiplicity: 'one' }, { STRING: ')' }] };
			const model: SlotModel = new Map([
				['a', node('a', { slots: slots(), templateLayout: layout })],
				['b', node('b', { slots: slots(), templateLayout: layout })]
			]);
			const facts: BindingFacts = { ...FACTS, claims: [claim('expression.call', 'a'), claim('expression.call', 'b')], slots: [{ route: 'rename', owner: 'b', name: 'digit', field: null, kind: 'digit', after: null, anchor: null }] };
			const routes = { slots: new Map([['a', named()], ['b', named()]] as const), vocabOf: new Map([['a', 'expression.call'], ['b', 'expression.call']]) };
			const { bindings, report } = bind({ file: FILE, facts, base: withPair, vocabSlots: new Map([['expression.call', new Set(['digit'])]]), routes, model });
			expect(report.fieldWraps.map(({ owner, field }) => `${owner}.${field}`)).toEqual(['a.digit']);
			expect(bindings.merges).toEqual([]);
		});

		it('keeps both kinds under their own grammar names when the model holds no template layout for one: no record of it, or a kind that is not a compound', () => {
			const slot: ModelSlot = { name: 'x', propertyName: 'x', required: true, multiple: false, storage: 'verbatim', kinds: [], terminals: [] };
			const compound = (kind: string) => node(kind, { slots: [slot], templateLayout: { SEQ: [{ slot: 'x', multiplicity: 'one' }] } });
			const supertype = (kind: string) => node(kind, { modelType: 'supertype', templateLayout: undefined });
			for (const model of [
				new Map([['call', compound('call')]]),
				new Map([['call', compound('call')], ['let_item', supertype('let_item')]]),
				new Map([['call', supertype('call')], ['let_item', supertype('let_item')]])
			]) {
				const { bindings, report } = derive(sharing([]), routed([], []), model);
				expect(bindings.merges).toEqual([]);
				expect(report.residue).toContainEqual({ cause: 'the model holds no template layout for a kind of one path, so each keeps its grammar name', row: 'call → expression.call' });
			}
			expect(derive(sharing([]), routed([], []), new Map([['call', compound('call')], ['let_item', compound('let_item')]])).bindings.merges).toEqual([{ name: 'call_expression', kinds: ['call', 'let_item'] }]);
		});

		it('keeps the further kind apart when it supplies a slot the first does not, captured or not', () => {
			const { bindings, report } = derive(sharing([]), routed(['name', 'value'], ['name', 'type', 'value']));
			expect(report.aliases).toEqual({});
			expect(bindings.renames).toEqual({ call: 'call_expression' });
			expect(report.residue).toContainEqual({ cause: 'kind kept apart by its shape', row: 'let_item → expression.call' });
		});

		it('keeps the further kind apart when only an option differs, though no route reads it', () => {
			const slot = (propertyName: string, extra: Partial<ModelSlot> = {}): ModelSlot => ({ name: propertyName, propertyName, required: true, multiple: false, storage: 'verbatim', kinds: [], terminals: [], ...extra });
			const option = (propertyName: string) => slot(propertyName, { registered: true });
			const digits = slot('content', { valueSource: true });
			const model: SlotModel = new Map([
				['call', node('call', { slots: [option('radix_prefix'), digits] })],
				['let_item', node('let_item', { slots: [digits] })]
			]);
			const { bindings, report } = derive(sharing([]), routed([], []), model);
			expect(report.aliases).toEqual({});
			expect(bindings.renames).toEqual({ call: 'call_expression' });
			expect(report.residue).toContainEqual({ cause: 'kind kept apart by its shape', row: 'let_item → expression.call' });
			const sameOptions: SlotModel = new Map([
				['call', node('call', { slots: [option('radix_prefix'), digits] })],
				['let_item', node('let_item', { slots: [option('radix_prefix'), digits] })]
			]);
			expect(derive(sharing([]), routed([], []), sameOptions).report.aliases).toEqual({ call: 'call_expression', let_item: 'call_expression' });
		});

		it('keeps a header kind that lacks the statement kind\'s terminator option under its own name, and names the partition', () => {
			const slot = (propertyName: string, extra: Partial<ModelSlot> = {}): ModelSlot => ({ name: propertyName, propertyName, required: true, multiple: false, storage: 'verbatim', kinds: [], terminals: [], ...extra });
			const statement = node('call', { slots: [slot('kind'), slot('declarators'), slot('terminator', { registered: true })] });
			const header = node('let_item', { slots: [slot('kind'), slot('declarators')] });
			const { bindings, report } = derive(sharing([]), routed([], []), new Map([['call', statement], ['let_item', header]]));
			expect(report.aliases).toEqual({});
			expect(bindings.renames).toEqual({ call: 'call_expression' });
			expect(report.residue).toContainEqual({ cause: 'claimed kinds not merged', row: 'expression.call: call | let_item' });
			expect(report.residue).toContainEqual({ cause: 'kind kept apart by its shape', row: 'let_item → expression.call' });
		});

		it('folds two kinds whose slots and options both agree onto the path\'s name', () => {
			const slot = (propertyName: string, extra: Partial<ModelSlot> = {}): ModelSlot => ({ name: propertyName, propertyName, required: true, multiple: false, storage: 'verbatim', kinds: [], terminals: [], ...extra });
			const shape = (): ModelSlot[] => [slot('kind'), slot('declarators'), slot('terminator', { registered: true })];
			const { report } = derive(sharing([]), routed([], []), new Map([['call', node('call', { slots: shape() })], ['let_item', node('let_item', { slots: shape() })]]));
			expect(report.aliases).toEqual({ call: 'call_expression', let_item: 'call_expression' });
			expect(report.residue.filter((r) => r.cause === 'claimed kinds not merged')).toEqual([]);
		});

		it('keeps the further kind apart when its form spells, as one fixed word, a member the first holds as a slot', () => {
			const spelled: SlotRoute = { route: 'kind', name: 'callee', kind: 'super_kw', path: undefined, spelled: true };
			const { bindings, report } = derive(sharing([]), new Map([['call', named('name', 'callee')], ['let_item', [...named('name'), spelled]]]));
			expect(report.aliases).toEqual({});
			expect(bindings.renames).toEqual({ call: 'call_expression' });
			expect(report.residue).toContainEqual({ cause: 'kind kept apart by its shape', row: 'let_item → expression.call' });
			expect(derive(sharing([]), new Map([['call', [...named('name'), spelled]], ['let_item', [...named('name'), spelled]]])).report.aliases).toEqual({ call: 'call_expression', let_item: 'call_expression' });
		});

		it('keeps the further kind apart when it holds a slot its claim drops and the first holds no such slot', () => {
			const slot = (propertyName: string): ModelSlot => ({ name: propertyName, propertyName, required: false, multiple: false, storage: 'verbatim', kinds: [], terminals: [] });
			const model: SlotModel = new Map([
				['call', node('call', { slots: [slot('name'), slot('callee')] })],
				['let_item', node('let_item', { slots: [slot('name'), slot('type_arguments'), slot('callee')] })]
			]);
			const dropped = { route: 'dropped', owner: 'let_item', field: 'type_arguments', kind: null, after: null, anchor: null } as const;
			const { bindings, report } = derive(sharing([dropped]), routed(['name', 'callee'], ['name', 'callee']), model);
			expect(report.aliases).toEqual({});
			expect(bindings.renames).toEqual({ call: 'call_expression' });
			expect(report.residue).toContainEqual({ cause: 'kind kept apart by its shape', row: 'let_item → expression.call' });
			const bothDrop: SlotModel = new Map([...model, ['call', node('call', { slots: [slot('name'), slot('type_arguments'), slot('callee')] })]]);
			expect(derive(sharing([dropped, { ...dropped, owner: 'call' }]), routed(['name', 'callee'], ['name', 'callee']), bothDrop).report.aliases).toEqual({ call: 'call_expression', let_item: 'call_expression' });
		});

		it('keeps a terminal and a nonterminal apart even when both supply no portable slots', () => {
			const facts = {
				...FACTS,
				claims: [claim('expression.call', 'call'), claim('expression.call', 'identifier')],
				slots: []
			};
			const { bindings, report } = derive(facts, NO_MEMBERS);
			expect(report.aliases).toEqual({});
			expect(bindings.renames).toEqual({ call: 'call_expression' });
			expect(report.residue).toContainEqual({
				cause: 'kind kept apart by its shape',
				row: 'identifier → expression.call'
			});
		});

		it('merges only base rules, so a claim whose one other kind is no base rule renames its kind, and the report names the partition', () => {
			const facts = {
				...FACTS,
				claims: [claim('expression.call', 'nope'), claim('expression.call', 'call'), claim('expression.call', 'let_item')],
				slots: []
			};
			const { bindings, report } = derive(facts, routed([], ['name']));
			expect(report.aliases).toEqual({});
			expect(bindings.patches.size).toBe(0);
			expect(bindings.renames).toEqual({ call: 'call_expression' });
			expect(report.residue).toContainEqual({
				cause: 'claimed kinds not merged',
				row: 'expression.call: call | let_item; not a base rule: nope'
			});
		});

		it('keeps the further kind apart when a modifier reads it', () => {
			const facts = sharing([{ route: 'kind', owner: 'call', name: 'private', slot: 'callee', kind: 'let_item' }]);
			const { bindings, report } = derive(facts, routed([], []));
			expect(report.aliases).toEqual({});
			expect(bindings.renames).toEqual({ call: 'call_expression' });
			expect(report.residue).toContainEqual({
				cause: 'kind kept apart by its shape',
				row: 'let_item → expression.call'
			});
		});

		it('realizes a modifier without a field edit', () => {
			const facts = sharing([{ route: 'kind', owner: 'call', name: 'private', slot: 'callee', kind: 'let_item' }]);
			const { bindings, report } = derive(facts, routed([], []));
			expect(bindings.patches.size).toBe(0);
			expect(report.residue.filter((r) => r.row === 'call.private')).toEqual([]);
		});
	});

	it('keeps a renamed kind visible when its rule name is, though the catalog stamps it hidden in the parse tree', () => {
		const predictedKinds = base.predictedKinds;
		if (predictedKinds === undefined || !('entries' in predictedKinds)) throw new Error('fixture grammar carries a predicted catalog');
		const stamped = { ...base, predictedKinds: { ...predictedKinds, entries: predictedKinds.entries.map((e) => (e.kind === 'let_item' ? { ...e, hidden: true } : e)) } };
		const { bindings } = bind({ file: FILE, facts: FACTS, base: stamped, vocabSlots: VOCABULARY, routes: ROUTES, model: NO_MODEL });
		expect(bindings.renames).toMatchObject({ let_item: 'variable_declaration' });
	});

	it('refuses a kind whose shortened name another kind already has, naming both', () => {
		const kinds = ['declaration', 'declaration.variable', 'declaration.type.method', 'declaration.member.method', 'expression', 'expression.call'];
		const vocabSlots = new Map(kinds.map((path) => [path, VOCABULARY.get(path) ?? new Set<string>()]));
		const { diagnostics } = bind({ file: FILE, facts: FACTS, base, vocabSlots, naming: { shortened: vocabularyShortened(kinds), subNamespaces: new Set() }, routes: ROUTES, model: NO_MODEL });
		expect(diagnostics).toContainEqual(
			expect.objectContaining({ code: 'bound-name-collision', canProceed: false, ownerKind: 'declaration.member.method', details: { name: 'method_declaration', kind: 'declaration.member.method', other: 'declaration.type.method' } })
		);
	});

	it('derives the leads and their refusals beside the other bindings', () => {
		const { bindings, diagnostics } = bind({ file: FILE, facts: FACTS, base, vocabSlots: VOCABULARY, routes: ROUTES, model: NO_MODEL });
		expect(bindings.leads).toEqual([]);
		expect(diagnostics).toEqual([]);
	});

	it('leaves a slot its vocabulary kind does not declare in the residue', () => {
		const { bindings, report } = bind({ file: FILE, facts: FACTS, base, vocabSlots: new Map([['declaration.variable', new Set<string>()]]), routes: ROUTES, model: MODEL });
		expect(bindings.patches.size).toBe(0);
		expect(report.residue).toContainEqual({ cause: 'slot not in the vocabulary', row: 'let_item.name' });
	});

	it("places a split through the owner's field that reaches its container, names each visible clone by its place, and steps each holder's authored field on the way", () => {
		const symbol = (name: string) => ({ type: 'SYMBOL', name });
		const rules = {
			...base.rules,
			trait_x: { type: 'SEQ', members: [{ type: 'STRING', value: 'trait' }, { type: 'FIELD', name: 'body', content: symbol('list_x') }] },
			class_x: { type: 'SEQ', members: [{ type: 'STRING', value: 'class' }, { type: 'FIELD', name: 'body', content: symbol('_suite_x') }] },
			_suite_x: { type: 'CHOICE', members: [symbol('block_x'), symbol('identifier')] },
			list_x: { type: 'REPEAT', content: symbol('fn_x') },
			block_x: {
				type: 'FIELD',
				name: 'statements',
				annotations: { fieldSource: 'enriched' },
				content: { type: 'REPEAT', content: { type: 'CHOICE', members: [symbol('fn_x'), symbol('deco_x')] } }
			},
			deco_x: { type: 'SEQ', members: [symbol('identifier'), { type: 'FIELD', name: 'definition', content: symbol('fn_x') }] },
			fn_x: { type: 'SEQ', members: [{ type: 'STRING', value: 'fn' }, symbol('identifier')] }
		};
		const facts: BindingFacts = {
			...FACTS,
			claims: [
				claim('declaration.method', 'fn_x', { toplevel: false, within: ['list_x', 'trait_x'] }),
				claim('declaration.method', 'fn_x', { toplevel: false, within: ['block_x', 'class_x'] }),
				claim('declaration.method', 'fn_x', { toplevel: false, within: ['deco_x', 'block_x', 'class_x'] })
			],
			slots: []
		};
		const { bindings } = bind({ file: FILE, facts, base: { ...base, rules }, vocabSlots: VOCABULARY, routes: ROUTES, model: NO_MODEL } as never);
		const body = { field: 'body', kind: 'block_x', as: 'block_x_class_x' };
		expect(bindings.splits).toEqual([
			{ owner: 'trait_x', path: [{ field: 'body', kind: 'list_x', as: 'trait_x_body' }, { field: null, kind: 'fn_x', as: null }], as: 'method_declaration' },
			{ owner: 'class_x', path: [body, { field: null, kind: 'fn_x', as: null }], as: 'method_declaration' },
			{
				owner: 'class_x',
				path: [body, { field: null, kind: 'deco_x', as: 'deco_x_class_x' }, { field: 'definition', kind: 'fn_x', as: null }],
				as: 'method_declaration'
			}
		]);
	});

	it('names a step through a kind a merge shows under its path by the name the merge shows it as, keeping the clone named by the kind', () => {
		const symbol = (name: string) => ({ type: 'SYMBOL', name });
		const rules = {
			...base.rules,
			trait_x: { type: 'SEQ', members: [{ type: 'STRING', value: 'trait' }, { type: 'FIELD', name: 'body', content: symbol('list_x') }] },
			list_x: { type: 'REPEAT', content: symbol('fn_x') },
			inline_x: { type: 'SEQ', members: [{ type: 'STRING', value: ':' }, symbol('fn_x')] },
			fn_x: { type: 'SEQ', members: [{ type: 'STRING', value: 'fn' }, symbol('identifier')] }
		};
		const facts: BindingFacts = {
			...FACTS,
			claims: [claim('statement.block', 'list_x'), claim('statement.block', 'inline_x'), claim('declaration.method', 'fn_x', { toplevel: false, within: ['list_x', 'trait_x'] })],
			slots: []
		};
		const model: SlotModel = new Map([['list_x', node('list_x')], ['inline_x', node('inline_x')]]);
		const { bindings, report } = bind({ file: FILE, facts, base: { ...base, rules }, vocabSlots: VOCABULARY, routes: ROUTES, model } as never);
		expect(report.aliases).toEqual({ list_x: 'block_statement', inline_x: 'block_statement' });
		expect(bindings.splits).toEqual([
			{ owner: 'trait_x', path: [{ field: 'body', kind: 'block_statement', as: 'trait_x_body' }, { field: null, kind: 'fn_x', as: null }], as: 'method_declaration' }
		]);
	});

	it('places a split at a site that shows a hidden rule as a copy of that rule, stepping over the group lift that holds the site', () => {
		const symbol = (name: string) => ({ type: 'SYMBOL', name });
		const shown = { type: 'ALIAS', named: true, value: 'arg_z', content: symbol('_arg_z') };
		const rules = {
			...base.rules,
			call_z: { type: 'SEQ', members: [{ type: 'STRING', value: '(' }, { type: 'SYMBOL', name: 'call_z_elements', annotations: { symbolSource: 'group-lift' } }, { type: 'STRING', value: ')' }] },
			call_z_elements: { type: 'REPEAT', content: shown },
			list_z: { type: 'SEQ', members: [{ type: 'STRING', value: '[' }, { type: 'REPEAT', content: shown }, { type: 'STRING', value: ']' }] },
			_arg_z: { type: 'SEQ', members: [{ type: 'STRING', value: '#' }, symbol('identifier')] }
		};
		const facts: BindingFacts = { ...FACTS, claims: [claim('declaration.method', 'arg_z', { toplevel: false, within: ['call_z_elements', 'call_z'] })], slots: [] };
		const { bindings } = bind({ file: FILE, facts, base: { ...base, rules }, vocabSlots: VOCABULARY, routes: ROUTES, model: NO_MODEL } as never);
		expect(bindings.splits).toEqual([{ owner: 'call_z', path: [{ field: null, kind: 'arg_z', as: null }], as: 'method_declaration', copies: '_arg_z' }]);
	});

	it('places a split through a step that shows a hidden rule, reading the step through the rule it shows', () => {
		const symbol = (name: string) => ({ type: 'SYMBOL', name });
		const rules = {
			...base.rules,
			class_w: { type: 'SEQ', members: [{ type: 'STRING', value: 'class' }, { type: 'FIELD', name: 'body', content: symbol('block_w') }] },
			block_w: { type: 'FIELD', name: 'statements', annotations: { fieldSource: 'enriched' }, content: { type: 'REPEAT', content: symbol('_stmt_w') } },
			_stmt_w: { type: 'CHOICE', members: [{ type: 'ALIAS', named: true, value: 'simple_w', content: symbol('_simple_w') }, symbol('identifier')] },
			_simple_w: { type: 'SEQ', members: [{ type: 'FIELD', name: 'items', content: { type: 'REPEAT', content: symbol('assign_w') } }, { type: 'STRING', value: ';' }] },
			assign_w: { type: 'SEQ', members: [symbol('identifier'), { type: 'STRING', value: '=' }, symbol('identifier')] }
		};
		const facts: BindingFacts = { ...FACTS, claims: [claim('declaration.field', 'assign_w', { toplevel: false, within: ['simple_w', 'block_w', 'class_w'] })], slots: [] };
		const { bindings, report } = bind({ file: FILE, facts, base: { ...base, rules }, vocabSlots: VOCABULARY, routes: ROUTES, model: NO_MODEL } as never);
		expect(report.residue).toEqual([]);
		expect(bindings.splits).toEqual([
			{
				owner: 'class_w',
				path: [
					{ field: 'body', kind: 'block_w', as: 'class_w_body' },
					{ field: null, kind: 'simple_w', as: 'simple_w_class_w' },
					{ field: 'items', kind: 'assign_w', as: null }
				],
				as: 'field_declaration'
			}
		]);
	});

	it('leaves a supertype a split path enters unnamed, so its clone stays hidden', () => {
		const symbol = (name: string) => ({ type: 'SYMBOL', name });
		const rules = {
			...base.rules,
			class_y: { type: 'SEQ', members: [{ type: 'STRING', value: 'class' }, { type: 'FIELD', name: 'body', content: symbol('block_y') }] },
			block_y: { type: 'REPEAT', content: symbol('stmt_y') },
			stmt_y: { type: 'CHOICE', members: [symbol('fn_y'), symbol('identifier')] },
			fn_y: { type: 'SEQ', members: [{ type: 'STRING', value: 'fn' }, symbol('identifier')] }
		};
		const facts: BindingFacts = {
			...FACTS,
			claims: [claim('declaration.method', 'fn_y', { toplevel: false, within: ['stmt_y', 'block_y', 'class_y'] })],
			slots: []
		};
		const grammar = { ...base, rules, supertypes: [symbol('stmt_y')] };
		const { bindings } = bind({ file: FILE, facts, base: grammar, vocabSlots: VOCABULARY, routes: ROUTES, model: NO_MODEL } as never);
		expect(bindings.splits).toEqual([
			{
				owner: 'class_y',
				path: [
					{ field: 'body', kind: 'block_y', as: 'class_y_body' },
					{ field: null, kind: 'stmt_y', as: null },
					{ field: null, kind: 'fn_y', as: null }
				],
				as: 'method_declaration'
			}
		]);
	});

	describe("a claim on a word's text", () => {
		const symbol = (name: string) => ({ type: 'SYMBOL', name });
		const optionalField = (name: string, text: string) => ({ type: 'CHOICE', members: [{ type: 'FIELD', name, content: { type: 'STRING', value: text } }, { type: 'BLANK' }] });
		const literalGrammar = (): RawGrammar => {
			const rules = {
				...base.rules,
				class_m: { type: 'SEQ', members: [{ type: 'STRING', value: 'class' }, { type: 'FIELD', name: 'body', content: { type: 'REPEAT', content: symbol('member_m') } }] },
				member_m: { type: 'SEQ', members: [symbol('meth'), { type: 'STRING', value: ';' }] },
				object_m: { type: 'SEQ', members: [{ type: 'STRING', value: '{' }, symbol('meth'), { type: 'STRING', value: '}' }] },
				meth: { type: 'CHOICE', members: [symbol('meth_plain'), symbol('meth_get')] },
				meth_plain: { type: 'SEQ', members: [optionalField('static', 'static'), { type: 'FIELD', name: 'name', content: symbol('identifier') }, symbol('_sig')] },
				_sig: { type: 'SEQ', members: [optionalField('type_parameters', '<T>'), { type: 'STRING', value: '()' }] },
				meth_get: { type: 'SEQ', members: [{ type: 'STRING', value: 'get' }, { type: 'FIELD', name: 'name', content: symbol('identifier') }] },
				text_m: { type: 'SEQ', members: [{ type: 'FIELD', name: 'name', content: symbol('string_m') }] },
				string_m: { type: 'PATTERN', value: '"[a-z]*"' }
			};
			return { ...base, rules, word: 'identifier', supertypes: [symbol('meth')] } as never;
		};
		const literalClaim = (kind: string, within: readonly string[], leaf: string, text: string, absent: readonly string[] = []): ClaimFact => {
			const subject = { up: 0, down: [{ field: 'name', kind: leaf, after: null, anchor: null }] };
			return claim('declaration.constructor', kind, {
				toplevel: within.length === 0,
				within,
				absent,
				predicates: [{ operator: 'eq', capture: 'name', arguments: [{ text }], subject }],
				children: [{ subject, kinds: [leaf], captured: true }]
			});
		};
		const derive = (claims: readonly ClaimFact[]) =>
			bind({ file: FILE, facts: { ...FACTS, claims, slots: [] }, base: literalGrammar(), vocabSlots: VOCABULARY, routes: ROUTES, model: NO_MODEL } as never);

		it('splits beside its source at the site it names, through a supertype the path has to name', () => {
			const { bindings, diagnostics } = derive([literalClaim('meth_plain', ['member_m'], 'identifier', 'constructor')]);
			expect(diagnostics).toEqual([]);
			expect(bindings.splits).toEqual([
				{
					owner: 'member_m',
					path: [
						{ field: null, kind: 'meth', as: null },
						{ field: null, kind: 'meth_plain', as: null }
					],
					as: 'constructor_declaration',
					literal: { field: 'name', leaf: 'identifier', texts: ['constructor'], absent: [], relax: [] }
				}
			]);
		});

		it('mints the copy at a place a tested claim alone names, since the test only picks which entry reads it', () => {
			const tested = (within: readonly string[]) =>
				claim('declaration.method', 'meth_plain', { toplevel: false, within, predicates: [{ operator: 'match', capture: '_first', arguments: [{ text: '^self$' }], subject: { up: 0, down: [] } }] });
			const { bindings, diagnostics, report } = derive([tested(['member_m', 'class_m'])]);
			expect(diagnostics).toEqual([]);
			expect(report.residue).toEqual([]);
			expect(bindings.splits.map((split) => [split.owner, split.as])).toEqual([['class_m', 'method_declaration']]);
		});

		it('leaves a tested claim a refinement where an untested claim already mints its place', () => {
			const plain = claim('declaration.method', 'meth_plain', { toplevel: false, within: ['member_m', 'class_m'] });
			const tested = claim('declaration.method.static', 'meth_plain', { toplevel: false, within: ['member_m', 'class_m'], predicates: [{ operator: 'match', capture: '_first', arguments: [{ text: '^s' }], subject: { up: 0, down: [] } }] });
			const { bindings } = derive([plain, tested]);
			expect(bindings.splits.map((split) => [split.owner, split.as])).toEqual([['class_m', 'method_declaration']]);
		});

		it('splits a kind the placed claims mint at each site they mint it, checked against the rule it is minted from', () => {
			const grammar = literalGrammar();
			const rules = { ...grammar.rules, trait_m: { type: 'SEQ', members: [{ type: 'STRING', value: 'trait' }, { type: 'FIELD', name: 'body', content: { type: 'REPEAT', content: symbol('member_m') } }] } };
			const minting = (owner: string) => claim('declaration.method', 'meth_plain', { toplevel: false, within: ['member_m', owner] });
			const claims = [minting('class_m'), minting('trait_m'), literalClaim('method_declaration', [], 'identifier', 'constructor')];
			const { bindings, diagnostics, report } = bind({ file: FILE, facts: { ...FACTS, claims, slots: [] }, base: { ...grammar, rules }, vocabSlots: VOCABULARY, routes: ROUTES, model: NO_MODEL } as never);
			expect(diagnostics).toEqual([]);
			expect(report.residue).toEqual([]);
			const literal = { field: 'name', leaf: 'identifier', texts: ['constructor'], absent: [], relax: [] };
			const [classMethod, traitMethod, classInit, traitInit] = bindings.splits;
			expect(bindings.splits).toHaveLength(4);
			expect([classMethod, traitMethod].map((split) => [split!.owner, split!.as, split!.literal])).toEqual([
				['class_m', 'method_declaration', undefined],
				['trait_m', 'method_declaration', undefined]
			]);
			expect(classInit).toEqual({ ...classMethod, as: 'constructor_declaration', literal });
			expect(traitInit).toEqual({ ...traitMethod, as: 'constructor_declaration', literal });
			expect(derive([literalClaim('method_declaration', [], 'identifier', 'constructor')]).report.residue).toContainEqual({ cause: 'literal split names no site', row: 'method_declaration → declaration.constructor' });
		});

		it('relaxes the literal back into each display at every site that relaxes the keywords its own site does and admits the display, on the outermost choice a nested one sits in, an optional starting a site of its own', () => {
			const relaxed = (leaf: string, text: string) => ({ type: 'ALIAS', named: true, value: leaf, content: { type: 'STRING', value: text } });
			const word = (leaf: string) => ({ type: 'ALIAS', named: true, value: leaf, content: symbol('identifier') });
			const grammar = literalGrammar();
			const rules = {
				...grammar.rules,
				meth_plain: { type: 'SEQ', members: [optionalField('static', 'static'), { type: 'FIELD', name: 'name', content: { type: 'CHOICE', members: [word('identifier'), relaxed('identifier', 'get')] } }, symbol('_sig')] },
				pair_m: { type: 'SEQ', members: [{ type: 'FIELD', name: 'key', content: { type: 'CHOICE', members: [word('identifier'), relaxed('identifier', 'get')] } }, { type: 'STRING', value: ':' }] },
				expr_m: { type: 'CHOICE', members: [symbol('identifier'), relaxed('identifier', 'get')] },
				let_m: { type: 'CHOICE', members: [symbol('identifier'), relaxed('identifier', 'let')] },
				nested_m: { type: 'CHOICE', members: [{ type: 'CHOICE', members: [symbol('identifier'), relaxed('identifier', 'get')] }, symbol('string_m')] },
				hidden_m: { type: 'CHOICE', members: [{ type: 'CHOICE', members: [relaxed('identifier', 'get'), symbol('string_m')] }, { type: 'PREC', value: 1, content: symbol('_ident') }] },
				_ident: { type: 'CHOICE', members: [symbol('string_m'), symbol('identifier')] },
				closed_m: { type: 'CHOICE', members: [relaxed('identifier', 'get'), relaxed('identifier', 'set')] },
				seq_m: { type: 'CHOICE', members: [{ type: 'SEQ', members: [{ type: 'STRING', value: '(' }, symbol('identifier'), { type: 'STRING', value: ')' }] }, relaxed('identifier', 'get')] },
				optional_one_m: { type: 'CHOICE', members: [{ type: 'CHOICE', members: [{ type: 'CHOICE', members: [symbol('identifier'), relaxed('identifier', 'get')] }, { type: 'BLANK' }] }, symbol('string_m')] },
				optional_many_m: { type: 'CHOICE', members: [{ type: 'CHOICE', members: [relaxed('identifier', 'get'), symbol('string_m'), { type: 'BLANK' }] }, symbol('identifier')] }
			};
			const { bindings, diagnostics } = bind({ file: FILE, facts: { ...FACTS, claims: [literalClaim('meth_plain', ['member_m'], 'identifier', 'constructor')], slots: [] }, base: { ...grammar, rules }, vocabSlots: VOCABULARY, routes: ROUTES, model: RELAXING_MODEL } as never);
			expect(diagnostics).toEqual([]);
			expect(bindings.splits.map((split) => split.literal?.relax)).toEqual([
				[
					{ kind: 'meth_plain', path: '1/name:', display: 'identifier' },
					{ kind: 'pair_m', path: '0/key:', display: 'identifier' },
					{ kind: 'expr_m', path: '.', display: 'identifier' },
					{ kind: 'nested_m', path: '.', display: 'identifier' },
					{ kind: 'hidden_m', path: '.', display: 'identifier' },
					{ kind: 'optional_one_m', path: '0/0', display: 'identifier' }
				]
			]);
		});

		it.each([
			['OPTIONAL', { type: 'OPTIONAL', content: symbol('identifier') }],
			['a choice of its content and a blank', { type: 'CHOICE', members: [symbol('identifier'), { type: 'BLANK' }] }],
			['a choice of its arms and a blank', { type: 'CHOICE', members: [symbol('identifier'), symbol('string_m'), { type: 'BLANK' }] }]
		])('admits the display through a hidden optional helper written as %s', (_, optional) => {
			const relaxed = (leaf: string, text: string) => ({ type: 'ALIAS', named: true, value: leaf, content: { type: 'STRING', value: text } });
			const word = (leaf: string) => ({ type: 'ALIAS', named: true, value: leaf, content: symbol('identifier') });
			const grammar = literalGrammar();
			const rules = {
				...grammar.rules,
				meth_plain: { type: 'SEQ', members: [optionalField('static', 'static'), { type: 'FIELD', name: 'name', content: { type: 'CHOICE', members: [word('identifier'), relaxed('identifier', 'get')] } }, symbol('_sig')] },
				_maybe: optional,
				expr_m: { type: 'CHOICE', members: [symbol('_maybe'), relaxed('identifier', 'get')] }
			};
			const { bindings, diagnostics } = bind({ file: FILE, facts: { ...FACTS, claims: [literalClaim('meth_plain', ['member_m'], 'identifier', 'constructor')], slots: [] }, base: { ...grammar, rules }, vocabSlots: VOCABULARY, routes: ROUTES, model: RELAXING_MODEL } as never);
			expect(diagnostics).toEqual([]);
			expect(bindings.splits.map((split) => split.literal?.relax)).toEqual([
				[
					{ kind: 'meth_plain', path: '1/name:', display: 'identifier' },
					{ kind: 'expr_m', path: '.', display: 'identifier' }
				]
			]);
		});

		it('refuses a placement whose container reaches a kind on its path through several fields', () => {
			const grammar = literalGrammar();
			const both = (child: string) => ({ type: 'SEQ', members: [{ type: 'FIELD', name: 'left', content: symbol(child) }, { type: 'STRING', value: '=' }, { type: 'FIELD', name: 'right', content: symbol(child) }] });
			const rules = { ...grammar.rules, assign_m: both('meth_plain'), texts_m: both('text_m') };
			const claims = [literalClaim('meth_plain', ['assign_m'], 'identifier', 'constructor'), claim('declaration.method', 'text_m', { toplevel: false, within: ['texts_m'] })];
			const { bindings, report } = bind({ file: FILE, facts: { ...FACTS, claims, slots: [] }, base: { ...grammar, rules }, vocabSlots: VOCABULARY, routes: ROUTES, model: NO_MODEL } as never);
			expect(bindings.splits).toEqual([]);
			expect(report.residue).toEqual([
				{ cause: 'placement reaches a kind through several fields', row: 'meth_plain → declaration.constructor' },
				{ cause: 'placement reaches a kind through several fields', row: 'text_m → declaration.method' }
			]);
		});

		it('blanks each field the claim negates in its copy, through the hidden rule that holds it', () => {
			const { bindings, diagnostics } = derive([literalClaim('meth_plain', ['member_m'], 'identifier', 'constructor', ['static', 'type_parameters'])]);
			expect(diagnostics).toEqual([]);
			expect(bindings.splits.map((split) => split.literal?.absent)).toEqual([
				[
					{ field: 'static', through: [] },
					{ field: 'type_parameters', through: ['_sig'] }
				]
			]);
		});

		it('leaves the claim in the residue when a field it negates is no field of its kind', () => {
			const { bindings, report } = derive([literalClaim('meth_plain', ['member_m'], 'identifier', 'constructor', ['nope'])]);
			expect(bindings.splits).toEqual([]);
			expect(report.residue).toContainEqual({ cause: 'negated field is not a field of the split kind', row: 'meth_plain → declaration.constructor' });
		});

		it("refuses the split when the leaf is not the grammar's word or an alias of it", () => {
			const { bindings, diagnostics } = derive([literalClaim('text_m', ['member_m'], 'string_m', 'abc')]);
			expect(bindings.splits).toEqual([]);
			expect(diagnostics).toMatchObject([
				{ code: 'literal-split-not-keyword', canProceed: false, details: { leaf: 'string_m', reason: "string_m is not the grammar's word or an alias of it" } }
			]);
		});

		it('refuses the split when the word does not match the literal', () => {
			const { bindings, diagnostics } = derive([literalClaim('meth_plain', ['member_m'], 'identifier', 'Not-A-Word')]);
			expect(bindings.splits).toEqual([]);
			expect(diagnostics).toMatchObject([{ code: 'literal-split-not-keyword', details: { texts: ['Not-A-Word'], reason: 'Not-A-Word is not word-shaped' } }]);
		});

		it("refuses a placed claim on the grammar's word, naming the claim", () => {
			const { bindings, diagnostics } = derive([claim('identifier.label', 'identifier', { toplevel: false, within: ['member_m'] })]);
			expect(bindings.splits).toEqual([]);
			expect(diagnostics).toMatchObject([
				{ code: 'placed-claim-on-word', canProceed: false, details: { claim: 'identifier → identifier.label', word: 'identifier' } }
			]);
		});

		it('leaves the claim in the residue when it names no site', () => {
			const { bindings, report } = derive([literalClaim('meth_plain', [], 'identifier', 'constructor')]);
			expect(bindings.splits).toEqual([]);
			expect(report.residue).toContainEqual({ cause: 'literal split names no site', row: 'meth_plain → declaration.constructor' });
		});
	});
});

const EDITS: GrammarBindings['patches'] = new Map([
	['let_item', [[{ path: '1', edit: { field: 'name' } }]]],
	['call', [[{ path: '0/0', edit: { field: 'callee' } }]]]
]);

describe('a modifier claimed by its token on a field that holds only the token', () => {
	let flagBase: RawGrammar;
	beforeAll(async () => {
		const module = join(dir, 'flagged.mjs');
		writeFileSync(
			module,
			`export default grammar({
	name: 'flagtest',
	rules: {
		source_file: $ => repeat(choice($.fn_item, $.fn_kw, $.param)),
		fn_item: $ => seq(optional(field('defaultness', 'default')), 'fn', field('name', $.identifier), ';'),
		fn_kw: $ => seq(optional(field('defaultness', $._kw_defaultness)), 'fn', field('name', $.identifier), ';'),
		_kw_defaultness: _ => 'default',
		param: $ => seq(field('name', $.identifier), optional(seq('=', field('value', $.identifier))), ','),
		identifier: _ => /[a-z]+/
	}
});
`
		);
		flagBase = await evaluateSemmetreeGrammar(module, 'flagtest');
	}, 120_000);
	const slot = (name: string, storage: string, extra: Partial<ModelSlot> = {}): ModelSlot => ({ name, propertyName: name, required: false, multiple: false, storage, kinds: [], terminals: [], ...extra });
	const fnItem = node('fn_item', { slots: [slot('defaultness', 'boolean', { terminals: ['default'] }), slot('name', 'verbatim', { kinds: ['identifier'] })] });
	const fnKw = node('fn_kw', { slots: fnItem.slots });
	const param = node('param', { slots: [slot('name', 'verbatim', { kinds: ['identifier'] }), slot('default', 'verbatim', { kinds: ['identifier'] })] });
	const patchesOf = (owner: string, model: SlotModel) =>
		bind({
			file: FILE,
			facts: { claims: [claim('declaration.function', owner)], slots: [{ route: 'presence', owner, name: 'default', token: 'default', via: [], modifier: true }], containers: [], templates: [], unclaimed: [] },
			base: flagBase,
			vocabSlots: new Map([['declaration.function', new Set(['default'])]]),
			routes: { slots: NO_MEMBERS, vocabOf: new Map([[owner, 'declaration.function']]) },
			model
		}).bindings.patches;

	it("names the field by the modifier when no slot holds the modifier's name", () => {
		expect(patchesOf('fn_item', new Map([['fn_item', fnItem]])).get('fn_item')).toEqual([[{ path: '0/0', edit: { field: 'default' } }]]);
	});

	it("keeps the layer's name for the field when a slot of another value class holds the modifier's name", () => {
		expect(patchesOf('fn_item', new Map([['fn_item', fnItem], ['param', param]])).get('fn_item')).toBeUndefined();
	});

	it("keeps the layer's name for a field holding the token through a hidden keyword rule, when a slot of another value class holds the modifier's name", () => {
		expect(patchesOf('fn_kw', new Map([['fn_kw', fnKw]])).get('_kw_defaultness')).toEqual([[{ path: '.', edit: { field: 'default' } }]]);
		expect(patchesOf('fn_kw', new Map([['fn_kw', fnKw], ['param', param]])).get('_kw_defaultness')).toBeUndefined();
	});

	it("keeps the committed modifier renames that make no clash, and leaves rust's defaultness the layer's name beside the parameters' default", () => {
		const bindingsOf = (grammar: string): string => readFileSync(join(grammarPackageDir(grammar), BINDINGS_MODULE), 'utf-8');
		expect(bindingsOf('typescript')).toContain("method_definition_plain: { '5/0': field('generator') }");
		expect(bindingsOf('rust')).not.toContain('_kw_defaultness');
		expect(bindingsOf('rust')).toContain("type_parameter: { '2/0/1': field('default') }");
	});
});

const squash = (text: string): string => text.replace(/\s+/g, '');

const squashed = async (bindings: GrammarBindings): Promise<string> => squash(await printBindingsModule('probe', bindings, 'h'));

describe('printBindingsModule', () => {
	it('prints a layer over grammar.smtree.ts: the hash and the renames as data, then each edit and lead as an entry', async () => {
		const text = await printBindingsModule('probe', { patches: EDITS, renames: { let_item: 'variable_declaration' }, merges: [], leads: LEADS, splits: [] }, 'h');
		expect(text).toBe(`// Generated from bindings.scm and the vocabulary by \`${REGENERATE_BINDINGS_COMMAND}\`. Do not edit.
/// <reference path="../codegen/src/dsl/authoring-globals.d.ts" />
import semmetree from './grammar.smtree.ts';
import { enrich, field, lead, match, wire } from '../codegen/src/dsl/dsl-authoring.ts';
export const hash = 'h';

export const renames = { let_item: 'variable_declaration' };

export default grammar(
	enrich(semmetree),
	wire({
		generated: true,
		edits: {
			let_item: { '1': field('name') },
			call: { '0/0': field('callee') },
			parameters_elements: {
				'.': lead(
					'item',
					'receiver',
					match('required_parameter', { pattern: [match('this')] }, 'this_parameter'),
					match('attributed_parameter', [match('self_parameter')])
				)
			}
		}
	})
);
`);
	});

	it('prints the derived bindings with the hash of the sources they came from, and nothing else', async () => {
		const { bindings } = bind({
			file: FILE,
			facts: FACTS,
			base,
			vocabSlots: VOCABULARY,
			routes: ROUTES,
			model: NO_MODEL
		});
		const text = await squashed(bindings);
		expect(text).toContain(squash("export const hash = 'h';"));
		expect(text).toContain(squash("let_item: 'variable_declaration'"));
		expect(text).toContain(squash("let_item: { '1': field('name') }"));
		expect(text).not.toContain(squash("facts"));
	});

	it('prints each merge as an entry at the first kind, importing merge and no alias', async () => {
		const merges = [{ name: 'qualified_identifier', kinds: ['scoped_identifier', 'scoped_type_identifier'] }];
		const text = await squashed({ patches: new Map([['scoped_identifier', [[{ path: '0', edit: { field: 'qualifier' } }]]]]), renames: {}, merges, leads: [], splits: [] });
		expect(text).toContain(squash("import { enrich, field, merge, wire } from '../codegen/src/dsl/dsl-authoring.ts';"));
		expect(text).toContain(squash("scoped_identifier: [{ '0': field('qualifier') }, { '.': merge('qualified_identifier', ['scoped_identifier', 'scoped_type_identifier']) }]"));
		expect(text).not.toContain(squash("alias("));
	});

	it('prints each split as an alias at its path under its owner, and imports lead and match only beside a lead', async () => {
		const split: Split = {
			owner: 'trait_item',
			path: [
				{ field: 'body', kind: 'declaration_list', as: 'trait_body' },
				{ field: null, kind: 'function_item', as: null }
			],
			as: 'method_declaration'
		};
		const text = await squashed({ patches: new Map([['let_item', [[{ path: '1', edit: { field: 'name' } }]]]]), renames: {}, merges: [], leads: [], splits: [split] });
		expect(text).toContain(squash("import { alias, enrich, field, wire } from '../codegen/src/dsl/dsl-authoring.ts';"));
		expect(text).toContain(squash("export const renames = {};"));
		expect(text).toContain(squash("trait_item: { 'body:/(declaration_list as trait_body)/(function_item)': alias('method_declaration') }"));
	});

	it('prints a split at a site that shows a hidden rule as an alias of a copy of the rule', async () => {
		const split: Split = { owner: 'arguments', path: [{ field: null, kind: 'attributed_argument', as: null }], as: 'argument', copies: '_attributed_argument' };
		const text = await squashed({ patches: new Map(), renames: {}, merges: [], leads: [], splits: [split] });
		expect(text).toContain(squash("import { alias, copy, enrich, wire } from '../codegen/src/dsl/dsl-authoring.ts';"));
		expect(text).toContain(squash("arguments: { '(attributed_argument)': ($) => alias(copy('_attributed_argument'), $.argument) }"));
	});

	it('prints a split on a literal as a narrowed copy beside its source, nesting the copy of each hidden rule a blanked field sits in', async () => {
		const split: Split = {
			owner: 'member_m',
			path: [{ field: null, kind: 'meth_plain', as: null }],
			as: 'constructor_declaration',
			literal: { field: 'name', leaf: 'prop_id', texts: ['constructor'], absent: [{ field: 'static', through: [] }, { field: 'type_parameters', through: ['_sig'] }], relax: [] }
		};
		const text = await squashed({ patches: new Map(), renames: {}, merges: [], leads: [], splits: [split] });
		expect(text).toContain(squash("import { alias, copy, edit, enrich, wire } from '../codegen/src/dsl/dsl-authoring.ts';"));
		expect(text).toContain(
			squash("member_m: { '(meth_plain)': ($, member) => choice(member, alias(edit(copy('meth_plain'), { 'name:': alias('constructor', $.prop_id), 'static:': blank(), '(_sig)': edit(copy('_sig'), { 'type_parameters:': blank() }) }), $.constructor_declaration)) }"));
	});

	it('prints a split on a literal at a site a placed claim aliases as one edit that aliases the member beside the copy', async () => {
		const path = [
			{ field: 'body', kind: 'block_m', as: 'block_class_m' },
			{ field: null, kind: 'meth_plain', as: null }
		];
		const literal = { field: 'name', leaf: 'prop_id', texts: ['__init__'], absent: [], relax: [] };
		const splits: Split[] = [
			{ owner: 'class_m', path, as: 'constructor_declaration', literal },
			{ owner: 'class_m', path, as: 'method_declaration' }
		];
		const text = await squashed({ patches: new Map(), renames: {}, merges: [], leads: [], splits });
		expect(text).toContain(
			squash("class_m: { 'body:/(block_m as block_class_m)/(meth_plain)': ($, member) => choice(alias(member, $.method_declaration), alias(edit(copy('meth_plain'), { 'name:': alias('__init__', $.prop_id) }), $.constructor_declaration)) }"));
	});

	it('prints the edit inside a copy two routes reach once, and the later route only as far as the copy', async () => {
		const splits: Split[] = [
			{ owner: 'outer', path: [{ field: 'body', kind: 'blk', as: 'outer_blk' }, { field: null, kind: 'stmt', as: 'outer_stmt' }, { field: null, kind: 'pair', as: null }], as: 'w' },
			{ owner: 'outer', path: [{ field: 'body', kind: 'inl', as: 'outer_inl' }, { field: 'stmt', kind: 'stmt', as: 'outer_stmt' }, { field: null, kind: 'pair', as: null }], as: 'w' }
		];
		const text = await squashed({ patches: new Map(), renames: {}, merges: [], leads: [], splits });
		expect(text).toContain(squash("outer: { 'body:/(blk as outer_blk)/(stmt as outer_stmt)/(pair)': alias('w'), 'body:/(inl as outer_inl)/stmt:/(stmt as outer_stmt)': ($, member) => member }"));
	});

	it('prefers a split that relaxes its literal elsewhere, and adds the literal to the choice of keywords each site relaxes', async () => {
		const split: Split = {
			owner: 'member_m',
			path: [{ field: null, kind: 'meth_plain', as: null }],
			as: 'constructor_declaration',
			literal: {
				field: 'name',
				leaf: 'prop_id',
				texts: ['constructor'],
				absent: [],
				relax: [
					{ kind: 'pair_m', path: '0/key:', display: 'prop_id' },
					{ kind: 'expr_m', path: '.', display: 'identifier' }
				]
			}
		};
		const text = await squashed({ patches: new Map(), renames: {}, merges: [], leads: [], splits: [split] });
		expect(text).toContain(
			squash("member_m: { '(meth_plain)': ($, member) => choice(member, prec.dynamic(1, alias(edit(copy('meth_plain'), { 'name:': alias('constructor', $.prop_id) }), $.constructor_declaration))) }"));
		expect(text).toContain(squash("pair_m: { '0/key:': ($, member) => ({ ...member, members: [...member.members, alias('constructor', $.prop_id)] }) }"));
		expect(text).toContain(squash("expr_m: { '.': ($, member) => ({ ...member, members: [...member.members, alias('constructor', $.identifier)] }) }"));
	});

	it('offers each text of a literal in one alias, and names a lead by its kind alone', async () => {
		const split: Split = {
			owner: 'member_m',
			path: [{ field: null, kind: 'meth_plain', as: null }],
			as: 'constructor_declaration',
			literal: { field: 'name', leaf: 'prop_id', texts: ['init', 'new'], absent: [], relax: [] }
		};
		const lead: GrammarBindings['leads'][number] = { list: 'params_m', item: 'item', field: 'receiver', admits: [{ kind: 'self_m', as: 'receiver_m' }] };
		const text = await squashed({ patches: new Map(), renames: {}, merges: [], leads: [lead], splits: [split] });
		expect(text).toContain(squash("edit(copy('meth_plain'), { 'name:': alias(choice('init', 'new'), $.prop_id) })"));
		expect(text).toContain(squash("params_m: { '.': lead('item', 'receiver', match('self_m', undefined, 'receiver_m')) }"));
	});

	it('gives a kind its patch sets first, then one set per lead on it', async () => {
		const text = await squashed({ patches: new Map([['parameters_elements', [[{ path: '0', edit: { field: 'item' } }]]]]), renames: {}, merges: [], leads: LEADS, splits: [] });
		expect(text).toContain(squash("parameters_elements: [{ '0': field('item') }, { '.': lead('item', 'receiver',"));
	});
});

describe('loadBindingsHash', () => {
	it('reads the hash a printed layer exports, without evaluating the layer', async () => {
		const pkg = mkdtempSync(join(dir, 'pkg-'));
		writeFileSync(join(pkg, BINDINGS_MODULE), await printBindingsModule('probe', { patches: EDITS, renames: {}, merges: [], leads: LEADS, splits: [] }, 'h'));
		expect(await loadBindingsHash(pkg)).toBe('h');
	});

	it('finds no hash in a layer that exports none, nor where no layer is committed', async () => {
		const pkg = mkdtempSync(join(dir, 'pkg-'));
		writeFileSync(join(pkg, BINDINGS_MODULE), 'export const renames = {};\n');
		expect(await loadBindingsHash(pkg)).toBeUndefined();
		expect(await loadBindingsHash(mkdtempSync(join(dir, 'empty-')))).toBeUndefined();
	});
});

describe('the printed layer', () => {
	it('evaluates over the layer beside it, with its field edits applied', async () => {
		const pkg = mkdtempSync(join(dir, 'pkg-'));
		writeSemmetreeGrammarPackage(pkg, baseModule, 'bindtest');
		const printed = await printBindingsModule('probe', { patches: EDITS, renames: {}, merges: [], leads: [], splits: [] }, 'h');
		writeFileSync(
			join(pkg, BINDINGS_MODULE),
			printed.replace("'../codegen/src/dsl/dsl-authoring.ts'", JSON.stringify(join(__dirname, '../../dsl/dsl-authoring.ts'))).replace(/^\/\/\/ <reference.*\n/m, '')
		);
		const raw = await evaluate(layerPath({ dir: pkg }, 'top'), NO_FILE_TYPES);
		expect(JSON.stringify(raw.rules.let_item)).toContain('"name":"name"');
		expect(JSON.stringify(raw.rules.let_item)).not.toContain('"name":"left"');
		expect(JSON.stringify(raw.rules.call)).toContain('"name":"callee"');
	}, 60_000);

	it('splits a literal only at the site its placed claim aliases, not at an alias the grammar already shows by that name', async () => {
		const pkg = mkdtempSync(join(dir, 'pkg-'));
		const shownBase = join(dir, 'shown.mjs');
		writeFileSync(
			shownBase,
			`export default grammar({
	name: 'bindtest',
	word: $ => $.identifier,
	rules: {
		source_file: $ => repeat($.cls),
		cls: $ => seq('class', $.meth, alias($.meth, $.method_declaration)),
		meth: $ => seq('def', field('name', $.identifier)),
		identifier: _ => /[a-z_]+/
	}
});
`
		);
		writeSemmetreeGrammarPackage(pkg, shownBase, 'bindtest');
		const path = [{ field: null, kind: 'meth', as: null }];
		const literal = { field: 'name', leaf: 'identifier', texts: ['init'], absent: [], relax: [] };
		const splits: Split[] = [
			{ owner: 'cls', path, as: 'method_declaration' },
			{ owner: 'cls', path, as: 'constructor_declaration', literal }
		];
		const printed = await printBindingsModule('probe', { patches: new Map(), renames: {}, merges: [], leads: [], splits }, 'h');
		writeFileSync(
			join(pkg, BINDINGS_MODULE),
			printed.replace("'../codegen/src/dsl/dsl-authoring.ts'", JSON.stringify(join(__dirname, '../../dsl/dsl-authoring.ts'))).replace(/^\/\/\/ <reference.*\n/m, '')
		);
		const raw = await evaluate(layerPath({ dir: pkg }, 'top'), NO_FILE_TYPES);
		const [, enriched, shown] = (raw.rules.cls as unknown as { readonly members: readonly { readonly content?: unknown }[] }).members;
		expect(enriched).toMatchObject({ type: 'FIELD', annotations: { fieldSource: 'enriched' } });
		expect(enriched!.content).toMatchObject({ type: 'CHOICE', members: [{ type: 'ALIAS', value: 'method_declaration' }, { type: 'ALIAS', value: 'constructor_declaration' }] });
		expect(shown).toMatchObject({ type: 'ALIAS', value: 'method_declaration', content: { type: 'SYMBOL', name: 'meth' } });
		expect(raw.bindingEffects).toContainEqual({ kind: 'alias', from: 'meth', to: 'method_declaration', scope: 'cls' });
	}, 60_000);

	it('relaxes a slot before it renames the field that slot sits in', async () => {
		const pkg = mkdtempSync(join(dir, 'pkg-'));
		const relaxBase = join(dir, 'relax.mjs');
		writeFileSync(
			relaxBase,
			`export default grammar({
	name: 'bindtest',
	word: $ => $.identifier,
	rules: {
		source_file: $ => repeat(choice($.cls, $.oap)),
		cls: $ => seq('class', $.meth),
		meth: $ => seq('def', field('name', $.identifier)),
		oap: $ => seq(field('left', choice($.identifier, $.num)), '=', $.identifier),
		num: _ => /[0-9]+/,
		identifier: _ => /[a-z_]+/
	}
});
`
		);
		writeSemmetreeGrammarPackage(pkg, relaxBase, 'bindtest');
		const literal = { field: 'name', leaf: 'identifier', texts: ['init'], absent: [], relax: [{ kind: 'oap', path: '0/left:', display: 'identifier' }] };
		const splits: Split[] = [{ owner: 'cls', path: [{ field: null, kind: 'meth', as: null }], as: 'constructor_declaration', literal }];
		const patches: GrammarBindings['patches'] = new Map([['oap', [[{ path: '0', edit: { field: 'name' } }]]]]);
		const printed = await printBindingsModule('probe', { patches, renames: {}, merges: [], leads: [], splits }, 'h');
		writeFileSync(
			join(pkg, BINDINGS_MODULE),
			printed.replace("'../codegen/src/dsl/dsl-authoring.ts'", JSON.stringify(join(__dirname, '../../dsl/dsl-authoring.ts'))).replace(/^\/\/\/ <reference.*\n/m, '')
		);
		const raw = await evaluate(layerPath({ dir: pkg }, 'top'), NO_FILE_TYPES);
		const [held] = (raw.rules.oap as unknown as { readonly members: readonly unknown[] }).members;
		expect(held).toMatchObject({ type: 'FIELD', name: 'name' });
		expect(JSON.stringify(held)).toContain('"value":"init"');
	}, 60_000);

	it('edits a copy two routes reach once, and points both routes at it in the grammar tree-sitter generates', async () => {
		const pkg = mkdtempSync(join(dir, 'pkg-'));
		const routesBase = join(dir, 'routes.mjs');
		writeFileSync(
			routesBase,
			`export default grammar({
	name: 'bindtest',
	rules: {
		source_file: $ => repeat(choice($.outer, $.other)),
		outer: $ => seq('impl', field('body', $._suite)),
		other: $ => seq('def', field('body', $._suite)),
		_suite: $ => choice($.blk, $.inl),
		blk: $ => seq('{', repeat($.stmt), '}'),
		inl: $ => seq(':', $.stmt),
		stmt: $ => seq($.pair, ';'),
		pair: $ => seq($.word, '=', $.word),
		word: _ => /[a-z]+/
	}
});
`
		);
		writeSemmetreeGrammarPackage(pkg, routesBase, 'bindtest');
		const splits: Split[] = [
			{ owner: 'outer', path: [{ field: 'body', kind: 'blk', as: 'outer_blk' }, { field: null, kind: 'stmt', as: 'outer_stmt' }, { field: null, kind: 'pair', as: null }], as: 'w' },
			{ owner: 'outer', path: [{ field: 'body', kind: 'inl', as: 'outer_inl' }, { field: null, kind: 'stmt', as: 'outer_stmt' }, { field: null, kind: 'pair', as: null }], as: 'w' }
		];
		const printed = await printBindingsModule('probe', { patches: new Map(), renames: {}, merges: [], leads: [], splits }, 'h');
		writeFileSync(
			join(pkg, BINDINGS_MODULE),
			printed.replace("'../codegen/src/dsl/dsl-authoring.ts'", JSON.stringify(join(__dirname, '../../dsl/dsl-authoring.ts'))).replace(/^\/\/\/ <reference.*\n/m, '')
		);
		writeFileSync(join(pkg, '.smtree', 'grammar.js'), `export { default } from '../${BINDINGS_MODULE}';\n`);
		const run = runTreeSitterCliCapturing(['generate'], join(pkg, '.smtree'));
		expect(run.status, run.stderr).toBe(0);
		const rules = (JSON.parse(readFileSync(join(pkg, '.smtree', 'src', 'grammar.json'), 'utf8')) as { readonly rules: Readonly<Record<string, unknown>> }).rules;
		expect([JSON.stringify(rules._blk_outer), JSON.stringify(rules._inl_outer)].map((rule) => rule?.includes('"name":"_stmt_outer"'))).toEqual([true, true]);
		expect(JSON.stringify(rules._stmt_outer)).toContain('"value":"w"');
		expect(JSON.stringify(rules).split('"value":"w"').length - 1).toBe(1);
	}, 60_000);
});

describe('a child that shares a union slot', () => {
	const base = (call: string, extra: string): string => `export default grammar({
	name: 'bindtest',
	rules: {
		source_file: $ => repeat($._item),
		_item: $ => choice($.let_item, $.call),
		let_item: $ => seq('let', field('left', $.identifier), ';'),
		call: $ => ${call},
		identifier: _ => /[a-z]+/${extra}
	}
});
`;
	let union: RawGrammar;
	let lone: RawGrammar;

	beforeAll(async () => {
		const unionBase = join(dir, 'union.mjs');
		const loneBase = join(dir, 'lone.mjs');
		writeFileSync(unionBase, base("seq(choice($.identifier, $.number), '(', ')', ';')", ",\n\t\tnumber: _ => /[0-9]+/"));
		writeFileSync(loneBase, base("seq(choice($.identifier, 'x'), '(', ')', ';')", ""));
		union = await evaluateSemmetreeGrammar(unionBase, "bindtest");
		lone = await evaluateSemmetreeGrammar(loneBase, "bindtest");
	}, 120_000);

	const modelWith = (kinds: readonly string[]): SlotModel =>
		new Map([
			[
				"call",
				{
					kind: "call",
					modelType: "branch",
					unit: false,
					layout: false,
					seated: false,
					anon: false,
					hidden: false,
					clone: false,
					slots: [{ name: "content", propertyName: "content", required: true, multiple: false, storage: "verbatim", kinds, terminals: [] }],
					subtypes: [],
					defaultSubtype: null,
					elementKinds: [],
					enumMembers: [],
					text: null,
					pattern: null,
					variantOf: null,
					splitFrom: null,
					aliasStorage: null,
					interiorPart: null,
					textLeavesThrough: [],
					shownAs: [],
					spells: []
				} as ModelNode
			]
		]);
	const vocab = new Map([["expression.call", new Set(["callee"])]]);
	const facts: BindingFacts = {
		...FACTS,
		claims: [claim("expression.call", "call")],
		slots: [{ route: "rename", owner: "call", name: "callee", field: null, kind: "identifier", after: null, anchor: null }]
	};

	it("takes no field wrap and is realized as a slot when its grammar slot holds other kinds too", () => {
		const { bindings, report } = bind({ file: FILE, facts, base: union, vocabSlots: vocab, routes: ROUTES, model: modelWith(["identifier", "number"]) });
		expect(report.fieldWraps).toEqual([]);
		expect(report.fieldRenames).toEqual([]);
		expect(report.realizedSlots).toEqual(["call.callee"]);
		expect(bindings.patches.get("call")).toBeUndefined();
	});

	it("still wraps a child that sits alone in its slot", () => {
		const { bindings, report } = bind({ file: FILE, facts, base: lone, vocabSlots: vocab, routes: ROUTES, model: modelWith(["identifier"]) });
		expect(report.fieldWraps).toEqual([{ owner: "call", field: "callee", target: { symbol: "identifier" } }]);
		expect(bindings.patches.get("call")).toEqual([[{ path: "0/0", edit: { field: "callee" } }]]);
	});
});

describe('a claim on a supertype owner', () => {
	const grammarOf = (armBlock: string): string => `export default grammar({
	name: 'bindtest',
	supertypes: $ => [$.arm, $.clause],
	rules: {
		source_file: $ => repeat(choice($.arm, $.clause)),
		arm: $ => choice($.arm_comma, $.arm_block, $.arm_else),
		arm_comma: $ => seq(field('pattern', $.identifier), '=>', $.identifier, ','),
		arm_block: $ => ${armBlock},
		arm_else: $ => seq('else', '=>', '{', '}'),
		clause: $ => choice($.clause_bare, $.clause_paren),
		clause_bare: $ => seq('with', $.item, repeat(seq(',', $.item))),
		clause_paren: $ => seq('with', '(', field('items_list', $.clause_items), ')'),
		clause_items: $ => seq($.item, repeat(seq(',', $.item))),
		item: _ => /[A-Z]+/,
		identifier: _ => /[a-z]+/
	}
});
`;
	let forms: RawGrammar;
	let taken: RawGrammar;
	let body: RawGrammar;

	beforeAll(async () => {
		const formsBase = join(dir, 'forms.mjs');
		const takenBase = join(dir, 'taken.mjs');
		const bodyBase = join(dir, 'body.mjs');
		writeFileSync(formsBase, grammarOf("seq(field('pattern', $.identifier), '=>', '{', '}')"));
		writeFileSync(takenBase, grammarOf("seq(field('pattern', $.identifier), '=>', field('match', $.identifier))"));
		writeFileSync(bodyBase, grammarOf("seq('{', field('body', $.identifier), '}')"));
		forms = await evaluateSemmetreeGrammar(formsBase, 'bindtest');
		taken = await evaluateSemmetreeGrammar(takenBase, 'bindtest');
		body = await evaluateSemmetreeGrammar(bodyBase, 'bindtest');
	}, 120_000);

	const slot = (name: string, kinds: readonly string[], multiple = false) => ({ name, propertyName: name, required: true, multiple, storage: 'verbatim', kinds, terminals: [] });
	const node = (kind: string, extra: Partial<ModelNode> = {}): ModelNode => ({
		kind,
		modelType: 'branch',
		unit: false,
		layout: false,
		seated: false,
		anon: false,
		hidden: false,
		clone: false,
		slots: [],
		subtypes: [],
		defaultSubtype: null,
		elementKinds: [],
		enumMembers: [],
		text: null,
		pattern: null,
		variantOf: null,
		splitFrom: null,
		aliasStorage: null,
		interiorPart: null,
		textLeavesThrough: [],
		shownAs: [],
		spells: [],
		...extra
	});
	const modelOf = ({ bareMultiple = true, armBlockSlots = [slot('pattern', ['identifier'])] } = {}): SlotModel =>
		new Map([
			['arm', node('arm', { modelType: 'supertype', subtypes: ['arm_comma', 'arm_block', 'arm_else'] })],
			['arm_comma', node('arm_comma', { variantOf: 'arm', slots: [slot('pattern', ['identifier'])] })],
			['arm_block', node('arm_block', { variantOf: 'arm', slots: armBlockSlots })],
			['arm_else', node('arm_else', { variantOf: 'arm' })],
			['clause', node('clause', { modelType: 'supertype', subtypes: ['clause_bare', 'clause_paren'] })],
			['clause_bare', node('clause_bare', { variantOf: 'clause', slots: [slot('item', ['item'], bareMultiple)] })],
			['clause_paren', node('clause_paren', { variantOf: 'clause', slots: [slot('items_list', ['clause_items'])] })],
			['clause_items', node('clause_items', { modelType: 'list', elementKinds: ['item'], slots: [slot('item', ['item'], true)] })]
		]);
	const rename = (owner: string, name: string, field: string) => ({ route: 'rename', owner, name, field, kind: null, after: null, anchor: null }) as const;
	const factsOf = (...slots: ReturnType<typeof rename>[]): BindingFacts => ({ ...FACTS, claims: [], slots });
	const routes = {
		slots: NO_MEMBERS,
		vocabOf: new Map([
			['arm', 'clause.arm'],
			['clause', 'clause.resource']
		])
	};
	const vocab = new Map([
		['clause.arm', new Set(['match', 'pattern'])],
		['clause.resource', new Set(['items'])]
	]);
	const derive = (base: RawGrammar, model: SlotModel, ...slots: ReturnType<typeof rename>[]) =>
		bind({ file: FILE, facts: factsOf(...slots), base, vocabSlots: vocab, routes, model });

	it("renames the field at each form that holds it, and leaves a form holding no such slot alone", () => {
		const { bindings, report } = derive(forms, modelOf(), rename('arm', 'match', 'pattern'));
		expect(report.fieldRenames).toEqual([
			{ owner: 'arm_comma', from: 'pattern', to: 'match' },
			{ owner: 'arm_block', from: 'pattern', to: 'match' }
		]);
		expect([...bindings.patches.keys()]).toEqual(['arm_block', 'arm_comma']);
		expect(report.realizedSlots).toEqual(['arm.match']);
		expect(report.residue).toEqual([]);
	});

	it("renames a field of another name at a form that holds the slot in the same shape: a list held directly or through a list kind", () => {
		const { report } = derive(forms, modelOf(), rename('clause', 'items', 'items_list'));
		expect(report.fieldRenames).toEqual([
			{ owner: 'clause_bare', from: 'item', to: 'items' },
			{ owner: 'clause_paren', from: 'items_list', to: 'items' }
		]);
		expect(report.realizedSlots).toEqual(['clause.items']);
	});

	it('refuses the row when a form holds the slot\'s kinds only under a field the grammar names otherwise', () => {
		const { bindings, report } = derive(body, modelOf({ armBlockSlots: [slot('body', ['identifier'])] }), rename('arm', 'match', 'pattern'));
		expect(report.fieldRenames).toEqual([]);
		expect(bindings.patches).toEqual(new Map());
		expect(report.residue).toEqual([{ cause: 'a form holds the slot only under a field the grammar names otherwise', row: 'arm.match' }]);
	});

	it('refuses the rename at every form when one form holds the slot in another shape', () => {
		const { bindings, report } = derive(forms, modelOf({ bareMultiple: false }), rename('clause', 'items', 'items_list'));
		expect(report.fieldRenames).toEqual([]);
		expect(bindings.patches).toEqual(new Map());
		expect(report.residue).toEqual([{ cause: 'a form holds the slot in another shape', row: 'clause.items' }]);
	});

	it("refuses the whole row once when one form's rename is refused", () => {
		const model = modelOf({ armBlockSlots: [slot('pattern', ['identifier']), slot('match', ['identifier'])] });
		const { bindings, report } = derive(taken, model, rename('arm', 'match', 'pattern'));
		expect(report.fieldRenames).toEqual([]);
		expect(bindings.patches).toEqual(new Map());
		expect(report.realizedSlots).toEqual([]);
		expect(report.residue).toEqual([{ cause: 'slot name is already a field of the owner', row: 'arm.match' }]);
	});

	it('realizes the slot with no edit when every form already spells it', () => {
		const { bindings, report } = derive(forms, modelOf(), rename('arm', 'pattern', 'pattern'));
		expect(report.fieldRenames).toEqual([]);
		expect(bindings.patches).toEqual(new Map());
		expect(report.realizedSlots).toEqual(['arm.pattern']);
	});
});

describe('slotModelOf', () => {
	it("holds a slot's contextual keywords: its relaxed words less the global reserved set", () => {
		const value = { kind: 'node-ref', parseKind: 'identifier', relaxedKeywords: ['get', 'for'] };
		const record = { reservedWordsets: { global: ['for'] }, nodes: [{ kind: 'meth_plain', modelType: 'branch', slots: [{ name: 'name', accessor: 'name', values: [value] }] }] };
		const [slot] = slotModelOf(record as never, { rules: {}, supertypes: [] }).get('meth_plain')!.slots;
		expect(slot!.contextualKeywords).toEqual({ identifier: ['get'] });
	});
});
