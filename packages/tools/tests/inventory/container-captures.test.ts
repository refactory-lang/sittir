import { describe, expect, it } from 'vitest';
import type { ModelSlot } from '@semmetree/model/node-model-portable';
import { type GrammarInput, type ModelNode, type Vocabulary, canonicalFacts, derive, readBindings, resolveModifiers } from '@semmetree/codegen/bindings';
import { EMPTY_VOCABULARY } from '../../../codegen/src/__tests__/helpers/vocabulary.ts';

const slot = (name: string, kinds: readonly string[], multiple = false): ModelSlot => ({
	name,
	propertyName: name,
	required: true,
	multiple,
	storage: 'verbatim',
	kinds,
	terminals: []
});

const flag = (name: string, text: string): ModelSlot => ({
	name,
	propertyName: name,
	required: false,
	multiple: false,
	storage: 'boolean',
	kinds: [],
	terminals: [text]
});

const node = (kind: string, slots: readonly ModelSlot[] = [], subtypes: readonly string[] = []): ModelNode => ({
	kind,
	modelType: 'branch',
	unit: false,
	layout: false,
	seated: false,
	anon: false,
	hidden: false,
	clone: false,
	defaultSubtype: null,
	slots,
	subtypes,
	elementKinds: [],
	enumMembers: [],
	text: null,
	pattern: null,
	variantOf: null,
	aliasStorage: null,
	splitFrom: null,
	interiorPart: null,
	textLeavesThrough: [],
	shownAs: [],
	spells: []
});

const grammar = async (bindings: string): Promise<GrammarInput> => ({
	grammar: 'g',
	bindings: await readBindings(bindings),
	model: new Map(
		[
			node('decorated', [slot('decorators', ['decorator'], true), slot('body', ['_definition', 'leaf_b'])]),
			{ ...node('declared', [slot('content', ['_definition'])]), spells: ['declare'] },
			node('marked', [slot('marks', ['mark'], true), flag('async', 'async'), slot('body', ['leaf_b'])]),
			node('mark'),
			node('_definition', [], ['leaf_a']),
			node('leaf_a'),
			node('leaf_b'),
			node('decorator')
		].map((n) => [n.kind, n])
	),
	textTokens: new Set(),
	layoutSlots: [], vocabulary: EMPTY_VOCABULARY
});

const CLAIMS = ['(leaf_a) @declaration.a', '(leaf_b) @declaration.b', '(decorator) @attribute.decorator'];

describe('container captures', () => {
	it('land on the kinds the element slot names directly, not on kinds behind a supertype', async () => {
		const d = derive([await grammar([...CLAIMS, '(decorated (decorator)* @decorators body: (_) @element)'].join('\n'))]);
		expect(d.slots.get('declaration.b')?.get('decorators')?.kinds).toEqual(new Set(['attribute.decorator']));
		expect(d.slots.get('declaration.b')?.get('decorators')?.multiple).toBe(true);
		expect(d.slots.get('declaration.a')?.has('decorators') ?? false).toBe(false);
		expect(d.untargeted).toEqual([]);
	});

	const flagged = new Map([['async', { optional: true, modifier: true }]]);
	const vocabularyOf = (extra: readonly (readonly [string, ReadonlyMap<string, { optional: boolean; modifier: boolean }>])[] = []): Vocabulary => {
		const kinds = new Map(
			[['declaration.b', flagged] as const, ...extra].map(([name, own]) => [name, { name, own, parent: undefined, refines: undefined }])
		);
		const built: Vocabulary = {
			kinds,
			namespaces: new Set(), nestedValues: new Set(), aliases: [],
			shortened: new Set(),
			subNamespaces: new Set(),
			modifiers: new Set(['async']),
			synonyms: { levels: new Map(), modifiers: new Map([['async', ['concurrent']]]) },
			slots: (path) => kinds.get(path)?.own ?? new Map(),
			slotsOfEveryComposition: (path) => kinds.get(path)?.own ?? new Map(),
			emptyListsKeptApart: new Map(),
			featuresOf: () => new Set(),
			composedAs: () => built
		};
		return built;
	};
	const envelopeSlots = async (vocabulary: Vocabulary, claims: readonly string[], name: string) => {
		const input = await grammar([...CLAIMS, ...claims, `(marked (mark)* @marks "async" @${name} body: (_) @element)`].join('\n'));
		const bindings = resolveModifiers(canonicalFacts(input.bindings, vocabulary, input.model), vocabulary, input.model);
		return derive([{ ...input, bindings }]).slots.get('declaration.b');
	};

	it('derive a modifier captured on the envelope by its synonym as they derive the canonical modifier', async () => {
		const vocabulary = vocabularyOf();
		const canonical = await envelopeSlots(vocabulary, [], 'async');
		expect([...(canonical?.keys() ?? [])]).toContain('async');
		expect(await envelopeSlots(vocabulary, [], 'concurrent')).toEqual(canonical);
	});

	it("resolve an envelope's synonym against the path its element derives to, not another claim's data slot", async () => {
		const vocabulary = vocabularyOf([['declaration.alternate', new Map([['concurrent', { optional: true, modifier: false }]])]]);
		const placed = ['(marked body: (leaf_b) @declaration.alternate)'];
		const canonical = await envelopeSlots(vocabulary, placed, 'async');
		expect([...(canonical?.keys() ?? [])]).toContain('async');
		expect(await envelopeSlots(vocabulary, placed, 'concurrent')).toEqual(canonical);
	});

	it('are reported, not spread, when the element slot names no kind directly', async () => {
		const d = derive([await grammar([...CLAIMS, '(declared "declare" @declare (_) @element)'].join('\n'))]);
		expect(d.untargeted).toEqual(['g: declared (declare)']);
		for (const [v, slots] of d.slots) expect(slots.has('declare'), v).toBe(false);
	});

	it('leave no slot of the container behind unless the pattern drops it on purpose', async () => {
		const silent = derive([await grammar([...CLAIMS, '(marked body: (_) @element)'].join('\n'))]);
		expect(silent.uncaptured).toEqual([
			'g:4 (marked body: (_) @element) leaves async uncaptured',
			'g:4 (marked body: (_) @element) leaves marks uncaptured'
		]);
		const marked = derive([
			await grammar(
				[
					...CLAIMS,
					'((marked (mark)* @dropped "async" @async body: (_) @element) (#set! reason "marks carry nothing portable"))'
				].join('\n')
			)
		]);
		expect(marked.uncaptured).toEqual([]);
		expect(marked.slots.get('declaration.b')?.get('async')?.kinds).toEqual(new Set(['boolean']));
	});

	it('report a drop with no reason, and stop codegen at a drop that names no slot', async () => {
		const pattern = '(marked (mark)* @dropped "async" @async body: (_) @element)';
		expect(derive([await grammar([...CLAIMS, pattern].join('\n'))]).uncaptured).toEqual([
			`g:4 ${pattern} drops marks without a #set! reason`
		]);
		const blank = `(${pattern} (#set! reason " "))`;
		expect(derive([await grammar([...CLAIMS, blank].join('\n'))]).uncaptured).toEqual([
			`g:4 ${blank} drops marks without a #set! reason`
		]);
		const stray =
			'((marked (mark)* @dropped (leaf_a) @dropped "async" @async body: (_) @element) (#set! reason "marks carry nothing portable"))';
		const strayInput = await grammar([...CLAIMS, stray].join('\n'));
		expect(() => derive([strayInput])).toThrow(/marked's container selects a leaf_a child, which no form of marked holds/);
	});

	it('leave a claimed wrapper to its own slots', async () => {
		const d = derive([await grammar([...CLAIMS, '(declared) @declaration.declared'].join('\n'))]);
		expect(d.untargeted).toEqual([]);
		expect([...(d.slots.get('declaration.declared')?.keys() ?? [])]).toEqual(['content']);
	});
});

describe('derive: predicates', () => {
	it('reports a claim predicate whose operator the derivation does not know, and accepts the known ones', async () => {
		const d = derive([
			await grammar(
				'((mark) @identifier.mark (#lua-match? @identifier.mark "%a"))\n((mark) @identifier.other (#match? @identifier.other "^a$"))'
			)
		]);
		expect(d.unknownPredicates).toEqual(['g: #lua-match? on @identifier.mark (identifier.mark)']);
		expect(derive([await grammar('((mark) @identifier.mark (#is-not? local))')]).unknownPredicates).toEqual([
			'g: #is-not? (identifier.mark)'
		]);
	});
});

describe('derive: wildcard claims', () => {
	it('reports a wildcard claim that lands on a list kind, since the list stands between the holder and its members', async () => {
		const input = await grammar('(holder (_) @declaration.member)');
		const model = new Map(input.model);
		model.set('holder', node('holder', [slot('items', ['holder_items'])]));
		model.set('holder_items', { ...node('holder_items'), modelType: 'list', elementKinds: ['leaf_a'] });
		expect(derive([{ ...input, model }]).wildcardContainers).toEqual(['g: (holder (_) @declaration.member) lands on list holder_items']);
	});

	it('accepts a wildcard claim that lands on the members themselves', async () => {
		const input = await grammar('(declared (_) @declaration.member)');
		expect(derive([input]).wildcardContainers).toEqual([]);
	});
});

describe('derive: wildcard claims and slots', () => {
	const placedModel = async (bindings: string): Promise<GrammarInput> => {
		const input = await grammar(bindings);
		const model = new Map(input.model);
		model.set('holder', node('holder', [slot('items', ['shaped'], true)]));
		model.set('shaped', node('shaped', [slot('extra', ['leaf_a'])]));
		return { ...input, model };
	};

	it('folds no slots from a kind a wildcard claim reaches; the path keeps its explicit claims\' slots', async () => {
		const d = derive([await placedModel(['(declared) @declaration.d', '(holder (_) @declaration.d)'].join('\n'))]);
		expect([...(d.slots.get('declaration.d')?.keys() ?? [])]).toEqual(['content']);
	});

	it('records each required slot of the path a wildcard-reached kind has no route for', async () => {
		const d = derive([await placedModel(['(declared) @declaration.d', '(holder (_) @declaration.d)'].join('\n'))]);
		expect(d.wildcardUnrouted).toEqual(['g: shaped as declaration.d has no route for content']);
	});
});

describe('container captures through variant forms', () => {
	const withNodes = async (bindings: string, extra: readonly ModelNode[]): Promise<GrammarInput> => {
		const input = await grammar(bindings);
		const model = new Map(input.model);
		for (const n of extra) model.set(n.kind, n);
		return { ...input, model };
	};
	const wrap = (body: string): ModelNode => node('wrap', [slot('decorators', ['decorator'], true), slot('body', [body])]);

	it('places the capture on the direct claim of each variant of an element kind split into variants', async () => {
		const split: ModelNode = { ...node('split', [], ['split_a', 'split_b']), modelType: 'supertype' };
		const input = await withNodes(
			[...CLAIMS, '(split_a) @declaration.a', '(split_b) @declaration.b', '(wrap (decorator)* @decorators body: (_) @element)'].join('\n'),
			[
				split,
				{ ...node('split_a'), variantOf: 'split' },
				{ ...node('split_b'), variantOf: 'split' },
				wrap('split')
			]
		);
		const d = derive([input]);
		expect(d.slots.get('declaration.a')?.get('decorators')?.kinds).toEqual(new Set(['attribute.decorator']));
		expect(d.slots.get('declaration.b')?.get('decorators')?.kinds).toEqual(new Set(['attribute.decorator']));
		expect(d.untargeted).toEqual([]);
	});

	it('still reports the container untargeted when the element slot names an ordinary supertype', async () => {
		const plain: ModelNode = { ...node('plain', [], ['leaf_a']), modelType: 'supertype' };
		const d = derive([await withNodes([...CLAIMS, '(wrap (decorator)* @decorators body: (_) @element)'].join('\n'), [plain, wrap('plain')])]);
		expect(d.untargeted).toEqual(['g: wrap (decorators)']);
	});
});
