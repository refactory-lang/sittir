import { describe, expect, it } from 'vitest';
import type { ModelSlot } from '@semmetree/model/node-model-portable';
import { type GrammarInput, type ModelNode, placeDiagnostics, type Vocabulary, type VocabularySlot, canonicalFacts, derive, envelopeTargets, formsOf, readBindings, resolveModifiers, resolveRoutes, uncapturedKinds, unreadTokens, unenteredForms, unreadClaims, vocabularyDiagnostics } from '../index.ts';
import { type ReadEntry, guardedOf, guaranteedBy } from '../routes.ts';
import { isNamedSlot } from '../facts.ts';
import { modifierSegment } from '../vocabulary.ts';
import { declaredVocabulary, EMPTY_VOCABULARY, modifierVocabulary, vocabularyWithDefault } from '../../__tests__/helpers/vocabulary.ts';

const slot = (name: string, kinds: readonly string[], extra: Partial<ModelSlot> = {}): ModelSlot => ({
	name,
	propertyName: name,
	required: true,
	multiple: false,
	storage: 'verbatim',
	kinds,
	terminals: [],
	...extra
});

const node = (kind: string, slots: readonly ModelSlot[] = [], extra: Partial<ModelNode> = {}): ModelNode => ({
	kind,
	modelType: 'branch',
	unit: false,
	layout: false,
	seated: false,
	anon: false,
	hidden: false,
	clone: false,
	slots,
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

const MODEL = [
	node('function_definition', [
		slot('name', ['identifier']),
		slot('modifiers', ['modifiers'], { required: false }),
		slot('body', ['block']),
		slot('comment', ['comment'], { required: false })
	]),
	node('modifiers', [slot('items', ['async_keyword', 'static_keyword'], { multiple: true, terminals: ['async', 'static'] })]),
	node('binary', [slot('left', ['expr']), slot('operator', [], { terminals: ['+', '-'] }), slot('right', ['expr'])]),
	node('list_of', [slot('items', ['identifier'], { multiple: true })]),
	node('wrapper', [slot('inner', ['identifier'])], { modelType: 'envelope' }),
	node('values', [slot('first', ['identifier']), slot('rest', ['identifier'], { multiple: true })], { modelType: 'list', elementKinds: ['identifier'] }),
	node('class_definition', [slot('body', ['block'])]),
	node('decorated', [slot('items', ['function_definition'], { multiple: true })]),
	node('block', [slot('statements', ['function_definition'], { multiple: true })]),
	node('comment'),
	node('outer', [slot('mid', ['middle'])]),
	node('holder', [slot('item', ['_operation'])]),
	node('_operation', [], { modelType: 'supertype', subtypes: ['binary'] }),
	node('middle', [slot('inner', ['binary'])]),
	node('identifier'),
	node('expr'),
	node('params', [slot('items', ['_param', 'parameter'], { multiple: true })]),
	node('_param', [], { modelType: 'supertype', subtypes: ['identifier', 'mut_pattern'] }),
	node('let_decl', [slot('pattern', ['_param']), slot('value', ['expr'])]),
	node('mut_pattern'),
	node('parameter'),
	node('members', [], { modelType: 'list', elementKinds: ['_param'] }),
	node('choice_holder', [slot('part', ['modifiers', 'identifier'])]),
	node('bool', [], {
		modelType: 'enum',
		enumMembers: [
			{ kind: 'true_keyword', text: 'true' },
			{ kind: 'false_keyword', text: 'false' }
		]
	}),
	node('true_keyword', [], { modelType: 'keyword', unit: true, text: 'true' }),
	node('predefined', [], {
		modelType: 'enum',
		enumMembers: [
			{ kind: 'unique_symbol', text: 'unique symbol' },
			{ kind: 'symbol_kw', text: 'symbol' }
		]
	}),
	node('_struct', [], { modelType: 'supertype', subtypes: ['struct_unit', 'struct_tuple', 'struct_named'] }),
	node('struct_unit', [slot('name', ['identifier'])], { variantOf: '_struct' }),
	node('struct_tuple', [slot('name', ['identifier']), slot('fields', ['identifier'], { multiple: true })], { variantOf: '_struct' }),
	node('struct_named', [slot('name', ['identifier'])], { variantOf: '_struct' }),
	node('arrow', [slot('param', ['arrow_param'])]),
	node('_arm', [], { modelType: 'supertype', subtypes: ['arm_comma', 'arm_block'] }),
	node('arm_comma', [slot('match', ['arm_pattern']), slot('value', ['expr'])], { variantOf: '_arm' }),
	node('arm_block', [slot('match', ['arm_pattern']), slot('value', ['block'])], { variantOf: '_arm' }),
	node('arm_pattern', [slot('pattern', ['identifier']), slot('condition', ['expr'], { required: false })]),
	node('arrow_param', [slot('name', ['identifier'])], { variantOf: 'arrow' }),
	node('_template_text', [], { modelType: 'pattern', shownAs: ['text_fragment'] }),
	node('_quoted_text', [], { modelType: 'pattern', shownAs: ['text_fragment'] }),
	node('text_fragment', [], { modelType: 'pattern' }),
	node('_chained', [slot('left', ['identifier'])], { shownAs: ['chained'] }),
	node('_nested_copy', [slot('inner', ['binary'])], { shownAs: ['nested_shown'] }),
	node('entry_x', [slot('key', ['identifier', 'binary'])]),
	node('_entry_copy', [slot('key', ['identifier'])], { shownAs: ['entry_x'] }),
	node('dotted', [], { modelType: 'pattern', shownAs: ['qualified'] }),
	node('member_ty', [], { modelType: 'pattern', shownAs: ['qualified'] }),
	node('shown_outer', [slot('mid', ['_mid_copy'])]),
	node('_mid_copy', [slot('inner', ['binary'])], { shownAs: ['mid_shown'] }),
	node('mid_shown', [slot('inner', ['binary'])]),
	node('split_outer', [slot('mid', ['mid_split'])]),
	node('mid_split', [slot('inner', ['binary'])], { splitFrom: 'mid_shown' }),
	node('copy_first', [slot('mid', ['_dual_copy', 'dual_shown'])]),
	node('named_first', [slot('mid', ['dual_shown', '_dual_copy'])]),
	node('_dual_copy', [slot('other', ['identifier'])], { shownAs: ['dual_shown'] }),
	node('dual_shown', [slot('inner', ['binary'])]),
	node('pair_outer', [slot('mid', ['_pair_copy', 'pair_shown'])]),
	node('_pair_copy', [slot('inner', ['binary'])], { shownAs: ['pair_shown'] }),
	node('pair_shown', [slot('inner', ['binary'])]),
	node('twin', [slot('a', ['twin_mid']), slot('b', ['twin_mid'])]),
	node('setter_x', [slot('params', ['_params_copy'])]),
	node('_params_copy', [slot('elements', ['params_items'])], { modelType: 'envelope', shownAs: ['params_shown'] }),
	node('params_shown', [slot('elements', ['params_items'])]),
	node('params_items', [slot('item', ['identifier'], { multiple: true })], { modelType: 'list', elementKinds: ['identifier'] }),
	node('tuple_items', [slot('item', ['identifier'], { multiple: true })], { modelType: 'list', elementKinds: ['identifier'], list: { trailing: 'optional', separator: ',', singleElementNeedsTrailing: true } }),
	node('call_items', [slot('item', ['identifier'], { multiple: true })], { modelType: 'list', elementKinds: ['identifier'], list: { trailing: 'optional', separator: ',' } }),
	node('rest'),
	node('lone_items', [slot('item', ['identifier', 'rest'], { multiple: true })], { modelType: 'list', elementKinds: ['identifier', 'rest'], list: { trailing: 'optional', separator: ',', singleElementNeedsTrailing: true, singleElementNoTrailingKinds: ['rest'] } }),
	node('fixed_items', [slot('item', ['identifier'], { multiple: true })], { modelType: 'list', elementKinds: ['identifier'], list: { trailing: 'mandatory', separator: ';' } }),
	node('twin_mid', [slot('detail', ['identifier'], { required: false })]),
	node('_plain_text', [], { modelType: 'pattern' }),
	node('plain_text', [], { modelType: 'pattern' }),
	node('plain_holder', [slot('text', ['_plain_text'])]),
	node('shown_holder', [slot('text', ['_template_text'])]),
	node('false_keyword', [], { modelType: 'keyword', unit: true, text: 'false' }),
	node('_decl', [], { modelType: 'supertype', subtypes: ['decl_plain', '_decl_default'] }),
	node('decl_plain', [slot('name', ['identifier'])], { variantOf: '_decl' }),
	node('_decl_default', [], { modelType: 'supertype', subtypes: ['default_fn'], variantOf: '_decl' }),
	node('default_fn', [slot('declaration', ['identifier'])], { variantOf: '_decl_default' }),
	node('_clause', [], { modelType: 'supertype', subtypes: ['clause_bare', 'clause_paren'] }),
	node('clause_bare', [slot('item', ['identifier'], { propertyName: 'items', multiple: true })], { modelType: 'list', elementKinds: ['identifier'], variantOf: '_clause' }),
	node('clause_paren', [slot('wrapped', ['clause_items'])], { modelType: 'envelope', variantOf: '_clause' }),
	node('clause_items', [slot('item', ['identifier'], { propertyName: 'items', multiple: true })], { modelType: 'list', elementKinds: ['identifier'] }),
	node('range', [slot('start', ['expr']), slot('dots', ['_dots'])]),
	node('_dots', [], { modelType: 'punctuation', unit: true, text: '..' }),
	node('span', [slot('lo', ['expr']), slot('op', ['_dotdot', '_dotdoteq'])]),
	node('_dotdot', [], { modelType: 'punctuation', unit: true, text: '..' }),
	node('_dotdoteq', [], { modelType: 'punctuation', unit: true, text: '..=' }),
	node('private_name', [slot('content', [])]),
	node('scoped_name', [slot('path', ['identifier']), slot('name', ['identifier'])]),
	node('char_text', [slot('content', [])]),
	node('call_x', [slot('function', ['field_expr', 'path_expr', 'identifier']), slot('args', ['expr'])]),
	node('field_expr'),
	node('path_expr'),
	node('impl_x', [slot('trait', ['type_x'], { required: false }), slot('body', ['block']), slot('clause', ['clause_pos', 'clause_neg'], { required: false })]),
	node('clause_pos', [slot('trait', ['type_x'])]),
	node('clause_neg', [slot('trait', ['type_x'])]),
	node('type_x'),
	node('cmp', [slot('left', ['expr']), slot('ops', ['cmp_op'], { multiple: true })]),
	node('cmp_op', [slot('operators', [], { terminals: ['==', '<'] }), slot('value', ['expr'])]),
	node('trio', [slot('head', ['expr']), slot('mid', ['identifier'], { required: false }), slot('tail', ['expr'], { multiple: true })]),
	node('rng', [slot('left', ['expr']), slot('content', ['rng_right', '_dots'])]),
	node('rng_right', [slot('op', [], { terminals: ['..=', '..'] }), slot('right', ['expr'])]),
	node('maybe_op', [slot('left', ['expr']), slot('operator', [], { required: false, terminals: ['+', '-'] }), slot('bang', [], { required: false, terminals: ['!'] })]),
	node('meth', [
		slot('access', ['access_mod'], { required: false }),
		slot('accessor', [], { required: false, terminals: ['get', 'set'] }),
		slot('name', ['identifier']),
		slot('deco', ['decorator'], { required: false })
	]),
	node('access_mod', [], {
		modelType: 'enum',
		enumMembers: [
			{ kind: 'public_kw', text: 'public' },
			{ kind: 'private_kw', text: 'private' },
			{ kind: 'protected_kw', text: 'protected' }
		]
	}),
	node('public_kw', [], { modelType: 'keyword', unit: true, text: 'public' }),
	node('private_kw', [], { modelType: 'keyword', unit: true, text: 'private' }),
	node('protected_kw', [], { modelType: 'keyword', unit: true, text: 'protected' }),
	node('decorator'),
	node('fn_x', [slot('vis', ['vis_mod'], { required: false }), slot('name', ['identifier'])]),
	node('vis_mod', [slot('content', ['crate_kw', 'vis_pub'])], { modelType: 'polymorph' }),
	node('crate_kw', [], { modelType: 'keyword', unit: true, text: 'crate' }),
	node('vis_pub', [slot('scope', ['identifier'], { required: false })], { modelType: 'envelope' }),
	node('fn_item', [slot('params', ['params_x'])]),
	node('params_x', [slot('elements', ['params_elements'], { required: false })]),
	node('params_elements', [slot('item', ['attr_param'], { propertyName: 'items', multiple: true })], { modelType: 'list', elementKinds: ['attr_param'] }),
	node('attr_param', [slot('element', ['recv_self', 'param_x'])]),
	node('recv_self'),
	node('param_x', [slot('name', ['self_kw', 'identifier'])]),
	node('self_kw', [], { modelType: 'keyword', unit: true, anon: true, text: 'self' }),
	node('script', [slot('line', ['interp_line'], { required: false })]),
	node('interp_line', [slot('content', [])], { interiorPart: 'content' }),
	node('attr_arg', [slot('attrs', ['attr'], { required: false, multiple: true }), slot('element', ['expr'])]),
	node('attr'),
	node('init_holder', [slot('body', ['init_list'])]),
	node('init_list', [slot('item', ['short_init', 'full_init', 'base_init'], { multiple: true })], { modelType: 'list', elementKinds: ['short_init', 'full_init', 'base_init'] }),
	node('short_init', [slot('name', ['identifier'])]),
	node('full_init', [slot('name', ['identifier']), slot('value', ['expr'])]),
	node('base_init', [slot('value', ['expr'])]),
	node('loop_x', [slot('body', ['_stmt_x'])]),
	node('_stmt_x', [], { modelType: 'supertype', subtypes: ['block_x', 'expr_x', 'if_x'] }),
	node('block_x', [slot('statements', ['_stmt_x'], { required: false, multiple: true })]),
	node('expr_x', [slot('value', ['expr'])]),
	node('if_x', [slot('condition', ['expr'])]),
	node('cond_x', [slot('alt', ['else_x'], { required: false })]),
	node('else_x', [slot('body', ['_stmt_x'])]),
	node('loop_y', [slot('body', ['_stmt_y'])]),
	node('_stmt_y', [], { modelType: 'supertype', subtypes: ['block_x', '_decl_y'] }),
	node('_decl_y', [], { modelType: 'supertype', subtypes: ['expr_x', 'if_x'] }),
	node('suite_holder_x', [slot('body', ['_suite_x'])]),
	node('_suite_x', [], { modelType: 'supertype', subtypes: ['suite_blk_x', 'suite_inl_x'], defaultSubtype: 'suite_blk_x' }),
	node('suite_blk_x', [slot('statements', ['_stmt_x'], { multiple: true })]),
	node('suite_inl_x', [slot('items', ['inl_items_x'], { chain: { storage: ['inl_items_x'], slots: ['item'], list: true } })]),
	node('inl_items_x', [slot('item', ['expr_x'], { multiple: true })], { modelType: 'list', elementKinds: ['expr_x'] })
];

const grammar = async (bindings: string): Promise<GrammarInput> => ({
	grammar: 'g',
	bindings: await readBindings(bindings),
	model: new Map(MODEL.map((n) => [n.kind, n])),
	textTokens: new Set(),
	layoutSlots: [{ kind: null, slot: 'comment' }],
	vocabulary: EMPTY_VOCABULARY
});

describe('unenteredForms', () => {
	it("finds no form without its supertype's claim in the routes resolveRoutes enters", async () => {
		const input = await grammar(
			['(_struct) @declaration.struct', '((struct_named name: (_) @n) @declaration.struct.named (#eq? @n "N"))'].join(
				'\n'
			)
		);
		expect(unenteredForms(input, resolveRoutes(input))).toEqual([]);
	});

	it("reports a form left with no entry for its supertype's claim, naming the claim's path", async () => {
		const input = await grammar(
			['(_struct) @declaration.struct', '((struct_named name: (_) @n) @declaration.struct.named (#eq? @n "N"))'].join(
				'\n'
			)
		);
		const routes = resolveRoutes(input);
		const readEntries = new Map(routes.readEntries);
		readEntries.set('struct_named', (readEntries.get('struct_named') ?? []).filter((e) => e.claimed !== '_struct'));
		expect(unenteredForms(input, { ...routes, readEntries })).toEqual([
			"g: struct_named has no entry for its supertype _struct's claim @declaration.struct, so it reads by no path there when no claim of its own holds"
		]);
	});
});

describe("a base's claim on its clones", () => {
	const cloned = async (bindings: readonly string[]): Promise<GrammarInput> => {
		const input = await grammar(bindings.join('\n'));
		const base = input.model.get('function_definition')!;
		const model = new Map(input.model);
		for (const kind of ['constructor_declaration', 'lambda_definition']) model.set(kind, { ...base, kind, splitFrom: 'function_definition', clone: true });
		return { ...input, model };
	};

	it("stops at a clone whose own unconditional claim sits at an unrelated path, and still reaches it from an ancestor or a refinement, and reaches a clone without a claim of its own", async () => {
		const input = await cloned([
			'(function_definition) @declaration.function',
			'(function_definition) @declaration',
			'((function_definition name: (_) @n) @declaration.constructor.special (#eq? @n "x"))',
			'(constructor_declaration) @declaration.constructor'
		]);
		const routes = resolveRoutes(input);
		expect(routes.stopped).toEqual([{ kind: 'constructor_declaration', vocab: 'declaration.function', index: 0 }]);
		expect(routes.readEntries.get('constructor_declaration')?.map((e) => e.vocab).sort()).toEqual(['declaration', 'declaration.constructor', 'declaration.constructor.special']);
		expect(routes.readEntries.get('lambda_definition')?.map((e) => e.vocab)).toContain('declaration.function');
		expect(unenteredForms(input, routes)).toEqual([]);
	});

	it("keeps a base's deep captures off a clone with an unrelated claim of its own, a slot-only pattern's and the stopped claim's alike", async () => {
		const deep = async (bindings: readonly string[]) =>
			(resolveRoutes(await cloned([...bindings, '(constructor_declaration) @declaration.constructor'])).slots.get('constructor_declaration') ?? []).flatMap((r) =>
				r.route === 'nested' ? [r.name] : []
			);
		expect(await deep(['(function_definition) @declaration.function', '(function_definition body: (block (function_definition) @inner))'])).toEqual([]);
		expect(await deep(['(function_definition body: (block (function_definition) @inner)) @declaration.function'])).toEqual([]);
	});

	it("keeps a clone's own slots when its base's stopped claim reads through the grammar slot that holds them", async () => {
		const slots = async (bindings: readonly string[]) =>
			(
				resolveRoutes(await cloned([...bindings, '(constructor_declaration) @declaration.constructor'])).slots.get(
					'constructor_declaration'
				) ?? []
			).map((r) => r.name);
		const plain = await slots(['(function_definition) @declaration.function']);
		expect(plain).toContain('body');
		expect(
			await slots(['(function_definition body: (block (function_definition) @inner)) @declaration.function'])
		).toEqual(plain);
	});

	it('keeps reaching a clone whose own claim tests a field absent, since that claim does not always hold', async () => {
		const routes = resolveRoutes(await cloned(['(function_definition) @declaration.function', '(constructor_declaration !modifiers) @declaration.constructor']));
		expect(routes.stopped).toEqual([]);
		expect(routes.readEntries.get('constructor_declaration')?.map((e) => e.vocab)).toContain('declaration.function');
	});
});

describe("an alias's slots", () => {
	it("take the claimed names written on its storage kind", async () => {
		const input = await grammar(['(function_definition body: (_) @content) @declaration.function', '(method_declaration) @declaration.method'].join('\n'));
		const model = new Map(input.model);
		model.set('method_declaration', { ...input.model.get('function_definition')!, kind: 'method_declaration', aliasStorage: 'function_definition' });
		const routes = resolveRoutes({ ...input, model });
		expect(routes.slots.get('method_declaration')?.map((route) => route.name)).toContain('content');
	});
});

describe('resolveRoutes', () => {
	it('reads a receiver claimed once per arm exactly: a first parameter not named self is no method', async () => {
		const routes = resolveRoutes(
			await grammar(
				[
					'(fn_item (params_x (params_elements . (attr_param (recv_self)) @receiver))) @declaration.method',
					'(fn_item (params_x (params_elements . (attr_param (param_x name: (self_kw))) @receiver))) @declaration.method'
				].join('\n')
			)
		);
		const tests = (routes.readEntries.get('fn_item') ?? []).map((entry) =>
			entry.children.flatMap((child) =>
				'kinds' in child ? [{ field: child.subject.down.at(-1)?.field ?? null, kinds: child.kinds }] : []
			)
		);
		expect(tests).toContainEqual(expect.arrayContaining([{ field: null, kinds: ['recv_self'] }]));
		expect(tests).toContainEqual(expect.arrayContaining([{ field: 'name', kinds: ['self_kw'] }]));
		expect(tests.every((entry) => entry.some(({ kinds }) => kinds.includes('recv_self') || kinds.includes('self_kw')))).toBe(true);
	});

	it("orders a kind's read entries placed-and-predicate, predicate, placed, literals, then plain, ties in file order", async () => {
		const routes = resolveRoutes(
			await grammar(
				[
					'(function_definition) @declaration.function',
					'(class_definition body: (block (function_definition) @declaration.method))',
					'((function_definition name: (identifier) @name) @declaration.constructor (#eq? @name "__init__"))',
					'((function_definition name: (identifier) @name) @declaration.method.special (#match? @name "^__(?<stem>.*)__$"))',
					'(decorated (function_definition name: (identifier) @name) @declaration.method.static (#eq? @name "staticmethod"))',
					'(binary operator: "+") @expression.binary.add',
					'(binary) @expression.binary'
				].join('\n')
			)
		);
		expect(routes.readEntries.get('function_definition')?.map((e) => e.vocab)).toEqual([
			'declaration.method.static',
			'declaration.constructor',
			'declaration.method.special',
			'declaration.method',
			'declaration.function'
		]);
		expect(routes.readEntries.get('binary')?.map((e) => e.vocab)).toEqual(['expression.binary.add', 'expression.binary']);
	});

	it("tries a kind's own claim ahead of a claim on the name it is shown as, which counts as inherited", async () => {
		const input = await grammar(['(public_name) @pattern.shown', '(shown_kind) @pattern.own'].join('\n'));
		const model = new Map([...input.model, ['shown_kind', node('shown_kind', [], { shownAs: ['public_name'] })]]);
		const entries = resolveRoutes({ ...input, model }).readEntries.get('shown_kind') ?? [];
		expect(entries.map((e) => [e.claimed, e.inherited ?? false])).toEqual([
			['shown_kind', false],
			['public_name', true]
		]);
	});

	it("tries a predicate claim ahead of the claim whose path names the kind, and every other claim after it", async () => {
		const routes = resolveRoutes(
			await grammar(['(binary operator: "+") @expression.add', '(binary) @binary', '((binary left: (expr) @_l) @expression.sum (#eq? @_l "x"))'].join('\n'))
		);
		expect(routes.readEntries.get('binary')?.map((e) => e.vocab)).toEqual(['expression.sum', 'binary', 'expression.add']);
	});

	it("routes no slot through a grammar slot the entry's own test capture spells, and keeps a slot capture the predicate tests", async () => {
		const routes = resolveRoutes(
			await grammar(['(function_definition) @declaration.function', '((function_definition name: (identifier) @_n) @declaration.main (#eq? @_n "main"))'].join('\n'))
		);
		const slotsAt = (vocab: string) => routes.readEntries.get('function_definition')?.find((e) => e.vocab === vocab)?.slots.map((m) => m.name);
		expect(slotsAt('declaration.main')).not.toContain('name');
		expect(slotsAt('declaration.function')).toContain('name');
	});

	it('routes no inherited capture whose path the entry\'s own capture reaches beneath', async () => {
		const routes = resolveRoutes(
			await grammar(['(outer) @statement.outer', '(outer mid: (middle inner: (_) @inner))', '(outer mid: (middle inner: (binary left: (expr) @left))) @statement.left'].join('\n'))
		);
		const slotsAt = (vocab: string) => routes.readEntries.get('outer')?.find((e) => e.vocab === vocab)?.slots.map((m) => m.name);
		expect(slotsAt('statement.left')).toEqual(['left']);
		expect(slotsAt('statement.outer')).toEqual(['inner']);
	});

	it('enters a placed wildcard claim on every concrete kind its holder admits there, in the ruled order', async () => {
		const routes = resolveRoutes(await grammar(['(identifier) @expression.identifier', '(params (_) @declaration.parameter)'].join('\n')));
		expect(routes.readEntries.has('_')).toBe(false);
		expect(routes.readEntries.get('identifier')?.map((e) => e.vocab)).toEqual(['declaration.parameter', 'expression.identifier']);
		expect(routes.readEntries.get('mut_pattern')?.map((e) => [e.kind, e.vocab])).toEqual([['mut_pattern', 'declaration.parameter']]);
		expect(routes.readEntries.get('parameter')?.map((e) => e.vocab)).toEqual(['declaration.parameter']);
	});

	it("reads a literal claim's split through the split's own claim, and still tests the literal claim on the kind the split was copied from", async () => {
		const input = await grammar(['(meth) @declaration.method', '((meth name: (identifier) @name) @declaration.constructor (#eq? @name "constructor"))', '(constructor_declaration) @declaration.constructor'].join('\n'));
		const split = node('constructor_declaration', [slot('deco', ['decorator'], { required: false })], { splitFrom: 'meth' });
		const routes = resolveRoutes({ ...input, model: new Map([...input.model, [split.kind, split]]) });
		expect(routes.readEntries.get('constructor_declaration')?.map((e) => [e.vocab, e.decided, e.splitCopy])).toEqual([['declaration.constructor', undefined, undefined]]);
		expect(routes.readEntries.get('meth')?.find((e) => e.vocab === 'declaration.constructor')?.decided).toBeUndefined();
		expect(routes.readEntries.get('meth')?.find((e) => e.vocab === 'declaration.constructor')?.splitCopy).toBe('constructor_declaration');
	});

	it('decides a literal claim on the hidden split its claim names, a form of the kind it was copied from', async () => {
		const input = await grammar(['(_meth) @declaration.method', '((_meth name: (identifier) @name) @declaration.constructor (#eq? @name "constructor"))'].join('\n'));
		const owner = node('_meth', MODEL.find((n) => n.kind === 'meth')!.slots);
		const split = node('_constructor_declaration', [slot('deco', ['decorator'], { required: false })], { splitFrom: '_meth', hidden: true });
		const routes = resolveRoutes({ ...input, model: new Map([...input.model, [owner.kind, owner], [split.kind, split]]) });
		expect(routes.readEntries.get('_constructor_declaration')?.map((e) => [e.vocab, e.decided, e.splitCopy])).toEqual([
			['declaration.constructor', true, undefined],
			['declaration.method', undefined, undefined]
		]);
		expect(routes.readEntries.get('_meth')?.find((e) => e.vocab === 'declaration.constructor')?.splitCopy).toBe('_constructor_declaration');
	});

	it("gives a hidden copy its source's forms, and the source its hidden copy, without revisiting either", () => {
		const copy = node('_meth_copy', MODEL.find((n) => n.kind === 'meth')!.slots, { splitFrom: 'meth', hidden: true });
		const clone = node('constructor_declaration', [], { splitFrom: 'meth', clone: true });
		const model = new Map([...MODEL, copy, clone].map((n) => [n.kind, n]));
		expect(formsOf(model, '_meth_copy')).toEqual(['_meth_copy', 'meth', 'constructor_declaration']);
		expect(formsOf(model, 'meth')).toEqual(['meth', '_meth_copy', 'constructor_declaration']);
		expect(formsOf(model, 'constructor_declaration')).toEqual(['constructor_declaration']);
	});

	describe('a copy of a variant that a supertype lists among its subtypes', () => {
		const variants = [node('fn_plain', [], { variantOf: '_member_x' }), node('fn_get', [], { variantOf: '_member_x' })];
		const member = node('_member_x', [], { modelType: 'supertype', subtypes: ['fn_get', 'fn_plain'], hidden: true });
		const holderCopy = node('_member_x_holder', [], { modelType: 'supertype', subtypes: ['ctor_x', 'fn_get', 'fn_plain'], hidden: true, splitFrom: '_member_x', clone: true });
		const split = node('ctor_x', [], { splitFrom: 'fn_plain' });
		const holder = node('holder_x', [slot('mark', [], { terminals: ['@'] }), slot('definition', ['_member_x_holder'])]);
		const model = new Map([...MODEL, ...variants, member, holderCopy, split, holder].map((n) => [n.kind, n]));

		it('is a form of the supertype, standing where its variant stands, and no form of the variant it copies', () => {
			expect(formsOf(model, '_member_x_holder')).toContain('ctor_x');
			expect(formsOf(model, 'fn_plain')).toEqual(['fn_plain']);
			expect(formsOf(model, 'ctor_x')).toEqual(['ctor_x']);
		});

		it("takes the container claim on the supertype's holder, and none of the claims on the variant it copies", async () => {
			const vocabOf = new Map([
				['fn_plain', 'declaration.method'],
				['fn_get', 'declaration.getter'],
				['ctor_x', 'declaration.constructor']
			]);
			const [wildcard] = (await readBindings('(holder_x "@" @static definition: (_) @element)')).containers;
			expect(envelopeTargets(model, wildcard!, vocabOf)).toContain('declaration.constructor');
			const input = await grammar('(fn_plain) @declaration.method');
			const routes = resolveRoutes({ ...input, model: new Map([...input.model, ...model]) });
			expect(routes.readEntries.get('ctor_x')).toBeUndefined();
		});

		it("leaves a copy of an ordinary supertype's subtype unreached", () => {
			const plain = node('_plain_x', [], { modelType: 'supertype', subtypes: ['leaf_x', 'leaf_copy'], hidden: true });
			const ordinary = new Map([...MODEL, plain, node('leaf_x'), node('leaf_copy', [], { splitFrom: 'leaf_x' })].map((n) => [n.kind, n]));
			expect(formsOf(ordinary, '_plain_x')).toEqual(['_plain_x']);
		});
	});

	describe("a copy of the claimed kind that cannot hold the claim's child test", () => {
		const claims = ['(param name: (_) @n) @declaration.parameter', '(param name: (this)) @declaration.parameter.receiver'].join('\n');
		const routesWith = async (copySlots: readonly ModelSlot[]) => {
			const input = await grammar(claims);
			const extra = [node('param', [slot('name', ['this', 'identifier'])]), node('setter_param', copySlots, { splitFrom: 'param', clone: true }), node('this')];
			return resolveRoutes({ ...input, model: new Map([...input.model, ...extra.map((n) => [n.kind, n] as const)]) });
		};
		const vocabsOf = (routes: Awaited<ReturnType<typeof routesWith>>, kind: string) => [...new Set(routes.readEntries.get(kind)?.map((e) => e.vocab))];

		it('reads by the unpinned path only, while the claimed kind reads by both', async () => {
			const routes = await routesWith([slot('pattern', ['this', 'identifier'])]);
			expect(vocabsOf(routes, 'param').sort()).toEqual(['declaration.parameter', 'declaration.parameter.receiver']);
			expect(vocabsOf(routes, 'setter_param')).toEqual(['declaration.parameter']);
		});

		it('reads by both paths when it holds the child test', async () => {
			const routes = await routesWith([slot('name', ['this', 'identifier'])]);
			expect(vocabsOf(routes, 'setter_param').sort()).toEqual(['declaration.parameter', 'declaration.parameter.receiver']);
		});
	});

	it('leaves a wildcard claim off a kind that already claims the same path itself', async () => {
		const routes = resolveRoutes(await grammar(['(parameter) @declaration.parameter', '(params (_) @declaration.parameter)'].join('\n')));
		expect(routes.readEntries.get('parameter')?.map((e) => e.claim.kind)).toEqual(['parameter']);
		expect(routes.readEntries.get('identifier')?.map((e) => e.claim.kind)).toEqual(['_']);
	});

	it("enters a wildcard claim under a list on the list's element kinds", async () => {
		const routes = resolveRoutes(await grammar('(members (_) @declaration.member)'));
		expect([...routes.readEntries.keys()].sort()).toEqual(['identifier', 'mut_pattern']);
	});

	it('enters a wildcard claim under a field only on the kinds that field admits', async () => {
		const routes = resolveRoutes(await grammar('(let_decl pattern: (_) @declaration.variable)'));
		expect([...routes.readEntries.keys()].sort()).toEqual(['identifier', 'mut_pattern']);
	});

	it("tries an entry whose tests include another's ahead of it, the refinement before the claim it refines, whatever their file order", async () => {
		const routes = resolveRoutes(
			await grammar(
				[
					'(meth) @declaration.method',
					'(meth accessor: "get") @declaration.method.getter',
					'(meth accessor: "get" (decorator)) @declaration.method.getter.decorated',
					'((meth name: (identifier) @name) @declaration.constructor (#eq? @name "constructor"))',
					'((meth name: (identifier) @name (decorator)) @declaration.constructor.decorated (#eq? @name "constructor"))',
					'(decorated (function_definition name: (identifier) @name) @declaration.method.static (#eq? @name "staticmethod"))',
					'(decorated (function_definition name: (identifier) @name (modifiers)) @declaration.method.static.modified (#eq? @name "staticmethod"))'
				].join('\n')
			)
		);
		expect(routes.readEntries.get('meth')?.map((e) => e.vocab)).toEqual([
			'declaration.constructor.decorated',
			'declaration.constructor',
			'declaration.method.getter.decorated',
			'declaration.method.getter',
			'declaration.method'
		]);
		expect(routes.readEntries.get('function_definition')?.map((e) => e.vocab)).toEqual(['declaration.method.static.modified', 'declaration.method.static']);
	});

	it('names a kind by its first top-level claim with no predicate and no literal', async () => {
		const routes = resolveRoutes(
			await grammar(['(binary operator: "+") @expression.binary.add', '(binary) @expression.binary'].join('\n'))
		);
		expect(routes.vocabOf.get('binary')).toBe('expression.binary');
	});

	it("names a kind with only refining claims by their paths' shared parent, whatever their order", async () => {
		const claims = [
			'(binary operator: "+") @expression.binary.add',
			'(binary operator: "-") @expression.binary.subtract'
		];
		for (const order of [claims, [...claims].reverse()])
			expect(resolveRoutes(await grammar(order.join('\n'))).vocabOf.get('binary')).toBe('expression.binary');
	});

	it('names a kind by the one of its tested claims whose path every other refines, whatever their order', async () => {
		const claims = ['(binary operator: "+") @expression.binary', '(binary operator: "-") @expression.binary.subtract'];
		for (const order of [claims, [...claims].reverse()]) {
			const routes = resolveRoutes(await grammar(order.join('\n')));
			expect(routes.vocabOf.get('binary')).toBe('expression.binary');
			expect(routes.readEntries.get('binary')?.map((e) => e.vocab).sort()).toEqual(['expression.binary', 'expression.binary.subtract']);
		}
	});

	it('names a kind by the parent its least refined claims share, when others refine those further, whatever their order', async () => {
		const claims = [
			'(binary operator: "+") @expression.binary.add',
			'(binary operator: "-") @expression.binary.subtract',
			'(binary operator: "*") @expression.binary.subtract.exact'
		];
		for (const order of [claims, [...claims].reverse()])
			expect(resolveRoutes(await grammar(order.join('\n'))).vocabOf.get('binary')).toBe('expression.binary');
	});

	it('refuses a kind whose least refined claims have different parents, even where one parent is beneath the other', async () => {
		const bindings = await grammar(['(binary operator: "+") @expression.binary', '(binary operator: "-") @expression.unary.negation'].join('\n'));
		expect(() => resolveRoutes(bindings)).toThrow(/share no parent/);
	});

	it('refuses a kind whose only claims refine different parents', async () => {
		const bindings = await grammar(['(binary operator: "+") @expression.binary.add', '(binary operator: "-") @expression.unary.negation'].join('\n'));
		expect(() => resolveRoutes(bindings)).toThrow(/binary.*expression\.binary.*expression\.unary/);
	});

	it('pins a field literal and a token held by a grammar slot, each under the slot name of its grammar slot', async () => {
		const routes = resolveRoutes(
			await grammar(['(binary operator: "+") @expression.binary.add', '(binary left: (_) @lhs) @expression.binary'].join('\n'))
		);
		expect(routes.readEntries.get('binary')?.[0]?.pins).toEqual([{ name: 'operator', slot: 'operator', text: '+' }]);
	});

	it('routes every non-layout grammar slot by its slot name, renames applied, and builds each back through its own grammar slot', async () => {
		const routes = resolveRoutes(await grammar('(binary left: (_) @lhs) @expression.binary'));
		expect(routes.slots.get('binary')).toEqual([
			{ route: 'slot', name: 'lhs', slot: MODEL[2]!.slots[0], path: [{ owner: 'binary', slot: 'left' }] },
			{ route: 'slot', name: 'operator', slot: MODEL[2]!.slots[1], path: [{ owner: 'binary', slot: 'operator' }] },
			{ route: 'slot', name: 'right', slot: MODEL[2]!.slots[2], path: [{ owner: 'binary', slot: 'right' }] }
		]);
	});

	it('leaves out layout grammar slots and the grammar slots a deep slot routes through, and routes a presence through its token', async () => {
		const routes = resolveRoutes(
			await grammar('(function_definition (modifiers "async" @isAsync)) @declaration.function')
		);
		const slots = routes.slots.get('function_definition') ?? [];
		expect(slots.map((m) => m.name)).toEqual(['name', 'body', 'isAsync']);
		expect(slots[2]).toEqual({
			route: 'presence',
			name: 'isAsync',
			via: [{ field: null, kind: 'modifiers', after: null, anchor: null }],
			token: 'async',
			path: [
				{ owner: 'function_definition', slot: 'modifiers' },
				{ owner: 'modifiers', slot: 'items' }
			]
		});
	});

	it("takes only the arm a deep slot routes through, and keeps the grammar slot's other arms", async () => {
		const routes = resolveRoutes(await grammar('(choice_holder (modifiers "async" @isAsync)) @declaration.function'));
		const slots = routes.slots.get('choice_holder') ?? [];
		expect(slots.map((m) => m.name)).toEqual(['part', 'isAsync']);
		expect(slots[0]).toEqual({
			route: 'slot',
			name: 'part',
			slot: slot('part', ['identifier']),
			except: ['modifiers'],
			path: [{ owner: 'choice_holder', slot: 'part' }]
		});
	});

	it("keeps the kinds a slot's captures name and lists the others in except", async () => {
		const routes = resolveRoutes(await grammar("(choice_holder (identifier) @part_name) @declaration.function"));
		expect(routes.slots.get("choice_holder")?.find((m) => m.name === "partName")).toEqual({
			route: "slot",
			name: "partName",
			slot: slot("part", ["identifier"]),
			except: ["modifiers"],
			path: [{ owner: "choice_holder", slot: "part" }]
		});
	});

	it("keeps every kind of a slot when its capture is by field", async () => {
		const routes = resolveRoutes(await grammar("(choice_holder part: (identifier) @x) @declaration.function"));
		expect(routes.slots.get("choice_holder")).toEqual([
			{ route: "slot", name: "x", slot: slot("part", ["modifiers", "identifier"]), path: [{ owner: "choice_holder", slot: "part" }] }
		]);
	});

	it("keeps every kind of a slot when its capture is a wildcard", async () => {
		const routes = resolveRoutes(await grammar("(choice_holder (_) @x) @declaration.function"));
		expect(routes.slots.get("choice_holder")).toEqual([
			{ route: "slot", name: "x", slot: slot("part", ["modifiers", "identifier"]), path: [{ owner: "choice_holder", slot: "part" }] }
		]);
	});

	it("leaves a single-kind slot unnarrowed", async () => {
		const routes = resolveRoutes(await grammar("(function_definition (identifier) @x) @declaration.function"));
		expect(routes.slots.get("function_definition")?.find((m) => m.name === "x")).toEqual({
			route: "slot",
			name: "x",
			slot: slot("name", ["identifier"]),
			path: [{ owner: "function_definition", slot: "name" }]
		});
	});

describe('guaranteedBy', () => {
	it('guarantees a tested node only where it was tested, not at another occurrence of the same kind', async () => {
		const input = await grammar('(twin a: (twin_mid detail: (identifier))) @expression.twin');
		const [entry] = resolveRoutes(input).readEntries.get('twin') ?? [];
		const sure = guaranteedBy(input.model, entry!);
		expect(sure.present([{ owner: 'twin', slot: 'a' }, { owner: 'twin_mid', slot: 'detail' }])).toEqual(['identifier']);
		expect(sure.present([{ owner: 'twin', slot: 'b' }, { owner: 'twin_mid', slot: 'detail' }])).toBeUndefined();
	});

	it('guarantees a slot absent on a refinement that negates its field, and present, with every kind it holds, on the entry it refines when that is all it tests', async () => {
		const input = await grammar('(function_definition) @declaration.function\n(function_definition !modifiers) @declaration.function.plain');
		const entries = resolveRoutes(input).readEntries.get('function_definition') ?? [];
		const plain = entries.find((entry) => entry.vocab === 'declaration.function.plain')!;
		const base = entries.find((entry) => entry.vocab === 'declaration.function')!;
		const modifiers = [{ owner: 'function_definition', slot: 'modifiers' }];
		expect(plain.absent).toEqual(['modifiers']);
		expect(guaranteedBy(input.model, plain).absent(modifiers)).toBe(true);
		expect(plain.slots.map((slot) => slot.name)).not.toContain('modifiers');
		expect(base.present).toEqual(['modifiers']);
		expect(guaranteedBy(input.model, base).present(modifiers)).toEqual(['modifiers']);
		expect(base.slots.map((slot) => slot.name)).toContain('modifiers');
	});

	it('implies nothing present on the refined entry when the negating refinement tests more than the absence', async () => {
		const input = await grammar('(function_definition) @declaration.function\n((function_definition !modifiers name: (_) @n) @declaration.function.plain (#eq? @n "f"))');
		const base = (resolveRoutes(input).readEntries.get('function_definition') ?? []).find((entry) => entry.vocab === 'declaration.function')!;
		expect(base.present).toEqual([]);
	});

	it('guarantees a slot present where an entry read earlier tests the same and negates it', async () => {
		const names = { public: '^[A-Z]', private: '^[a-z_]' };
		const facets = (more: string, path: string): string[] => Object.entries(names).map(([name, pattern]) => `((function_definition name: (_) @_n${more}) @${path}.${name} (#match? @_n "${pattern}"))`);
		const claims = ['(function_definition) @declaration.function', '(function_definition !modifiers) @declaration.function.plain', ...facets(' !modifiers', 'declaration.function.plain'), ...facets('', 'declaration.function')];
		const entries = resolveRoutes(await grammar(claims.join('\n'))).readEntries.get('function_definition') ?? [];
		expect(Object.fromEntries(entries.map(({ vocab, present }) => [vocab, present]))).toEqual({
			'declaration.function': ['modifiers'],
			'declaration.function.public': ['modifiers'],
			'declaration.function.private': ['modifiers'],
			'declaration.function.plain': [],
			'declaration.function.plain.public': [],
			'declaration.function.plain.private': []
		});
	});

	it('implies neither slot present on the refined entry when the negating refinement negates two slots, since the base holds whenever one is present', async () => {
		const model = new Map(MODEL.map((n) => [n.kind, n]));
		model.set('pair_opt', node('pair_opt', [slot('a', ['identifier'], { required: false }), slot('b', ['identifier'], { required: false })]));
		const input = { ...(await grammar('(pair_opt) @expression.pair\n(pair_opt !a !b) @expression.pair.bare')), model };
		const entries = resolveRoutes(input).readEntries.get('pair_opt') ?? [];
		const base = entries.find((entry) => entry.vocab === 'expression.pair')!;
		expect(base.present).toEqual([]);
		expect(guaranteedBy(input.model, base).present([{ owner: 'pair_opt', slot: 'a' }])).toBeUndefined();
	});

	it('routes no member through a slot whose whole node the entry pins to a lone text, while an entry that only finds the node there keeps it', async () => {
		const model = new Map(MODEL.map((n) => [n.kind, n]));
		model.set('method', node('method', [slot('name', ['identifier']), slot('parameters', ['list_of'])]));
		const input = {
			...(await grammar('(method) @declaration.function\n((method parameters: (list_of . (identifier) @_self .)) @declaration.function.plain (#eq? @_self "self"))')),
			model
		};
		const entries = resolveRoutes(input).readEntries.get('method') ?? [];
		const pinned = entries.find((entry) => entry.vocab === 'declaration.function.plain')!;
		const base = entries.find((entry) => entry.vocab === 'declaration.function')!;
		const parameters = [{ owner: 'method', slot: 'parameters' }];
		expect(guaranteedBy(input.model, pinned).told(parameters)).toBe(true);
		expect(pinned.slots.map((slot) => slot.name)).not.toContain('parameters');
		expect(guaranteedBy(input.model, base).told(parameters)).toBe(false);
		expect(base.slots.map((slot) => slot.name)).toContain('parameters');
	});

	it('reads the items after a tested first item through the list, and tells the first by its test', async () => {
		const model = new Map(MODEL.map((n) => [n.kind, n]));
		model.set('method', node('method', [slot('name', ['identifier']), slot('parameters', ['mixed_list'])]));
		model.set('mixed_list', node('mixed_list', [slot('items', ['identifier', 'expr'], { multiple: true })]));
		const input = {
			...(await grammar('(method) @declaration.function\n((method parameters: (mixed_list . (identifier) @_self . (_) @parameters)) @declaration.function.receiver (#eq? @_self "self"))')),
			model
		};
		const entries = resolveRoutes(input).readEntries.get('method') ?? [];
		const receiver = entries.find((entry) => entry.vocab === 'declaration.function.receiver')!;
		expect(receiver.slots.find((slot) => slot.name === 'parameters')?.path).toEqual([
			{ owner: 'method', slot: 'parameters' },
			{ owner: 'mixed_list', slot: 'items', anchor: 'rest' }
		]);
		const base = entries.find((entry) => entry.vocab === 'declaration.function')!;
		expect(base.slots.filter((slot) => slot.name === 'parameters').map((slot) => slot.path ?? [])).toEqual([[{ owner: 'method', slot: 'parameters' }]]);
	});

	it.each([
		['a regex', '(#match? @_self "^self$")'],
		['a list of texts', '(#any-of? @_self "self" "cls")'],
		['a negation', '(#not-eq? @_self "this")'],
		['no test', '']
	])('refuses the items after a first item told by %s, which gives the build no text to write back', async (_why, predicate) => {
		const model = new Map(MODEL.map((n) => [n.kind, n]));
		model.set('method', node('method', [slot('name', ['identifier']), slot('parameters', ['mixed_list'])]));
		model.set('mixed_list', node('mixed_list', [slot('items', ['identifier', 'expr'], { multiple: true })]));
		const input = {
			...(await grammar(`((method parameters: (mixed_list . (identifier) @_self . (_) @parameters)) @declaration.function.receiver ${predicate})`)),
			model
		};
		expect(() => resolveRoutes(input)).toThrow(/method's @declaration\.function\.receiver takes parameters after a first item that no #eq\? gives a text/);
	});

	const receiverEntries = async (refinement: string) => {
		const model = new Map(MODEL.map((n) => [n.kind, n]));
		model.set('method', node('method', [slot('name', ['identifier']), slot('parameters', ['mixed_list'])]));
		model.set('mixed_list', node('mixed_list', [slot('items', ['identifier', 'expr'], { multiple: true })]));
		const input = {
			...(await grammar(`(method) @declaration.function\n((method parameters: (mixed_list . (identifier) @_self . (_) @parameters)) @declaration.function.receiver (#eq? @_self "self"))\n${refinement}`)),
			model,
			vocabulary: {
				...EMPTY_VOCABULARY,
				kinds: new Map(['', '.private', '.special', '.special.private'].map((suffix) => [`declaration.function.receiver${suffix}`, {} as never])),
				modifiers: new Set(['bound']),
				slots: () => new Map([['parameters', {} as never], ['bound', { optional: true, modifier: true }]])
			}
		};
		const claims = input.bindings.claims.map((claim) => {
			const segment = modifierSegment(input.vocabulary, claim.vocab);
			return segment === undefined ? claim : { ...claim, vocab: segment.parent, modifier: segment.modifier };
		});
		return resolveRoutes({ ...input, bindings: { ...input.bindings, claims } }).readEntries.get('method') ?? [];
	};
	const selfTests = (entry: ReadEntry) => guardedOf(entry).claim.predicates.filter((predicate) => predicate.operator === 'eq' && predicate.capture === '_self').length;

	it('gives a refinement that inherits the rest route the test that guards it', async () => {
		const entries = await receiverEntries('((method name: (identifier) @name) @declaration.function.receiver.private (#match? @name "^__"))');
		const refined = entries.find((entry) => entry.vocab === 'declaration.function.receiver.private')!;
		expect(refined.slots.find((slot) => slot.name === 'parameters')?.path?.at(-1)).toEqual({ owner: 'mixed_list', slot: 'items', anchor: 'rest' });
		expect(selfTests(refined)).toBe(1);
		expect(refined.claim.predicates.map((predicate) => predicate.operator)).toEqual(['match']);
	});

	it('gives a refinement that captures the slot itself its own route and no inherited test', async () => {
		const entries = await receiverEntries('((method name: (identifier) @name parameters: (_) @parameters) @declaration.function.receiver.special (#eq? @name "__new__"))');
		const own = entries.find((entry) => entry.vocab === 'declaration.function.receiver.special')!;
		expect(own.slots.filter((slot) => slot.name === 'parameters').map((slot) => slot.path)).toEqual([[{ owner: 'method', slot: 'parameters' }]]);
		expect(selfTests(own)).toBe(0);
	});

	it("keeps a refinement's own capture to itself, so a sibling that inherits reads the rest route alone", async () => {
		const entries = await receiverEntries(
			[
				'((method name: (identifier) @name) @declaration.function.receiver.private (#match? @name "^__"))',
				'((method name: (identifier) @name) @declaration.function.receiver.special (#eq? @name "__len__"))',
				'((method name: (identifier) @name parameters: (_) @parameters) @declaration.function.receiver.special (#eq? @name "__new__"))'
			].join('\n')
		);
		const paths = (vocab: string) => entries.find((entry) => entry.vocab === vocab)!.slots.filter((slot) => slot.name === 'parameters').map((slot) => slot.path?.at(-1)?.slot);
		expect(paths('declaration.function.receiver.private')).toEqual(['items']);
		expect(paths('declaration.function.receiver')).toEqual(['items']);
		const specials = entries.filter((entry) => entry.vocab === 'declaration.function.receiver.special');
		expect(specials.map((entry) => [selfTests(entry), entry.slots.filter((slot) => slot.name === 'parameters').map((slot) => slot.path?.at(-1)?.slot)]).sort()).toEqual([
			[0, ['parameters']],
			[1, ['items']]
		]);
	});

	it('gives a refinement that captures the rest after its own first item that test alone', async () => {
		const entries = await receiverEntries('((method name: (identifier) @name parameters: (mixed_list . (identifier) @_cls . (_) @parameters)) @declaration.function.receiver.special (#eq? @_cls "cls"))');
		const own = entries.find((entry) => entry.vocab === 'declaration.function.receiver.special')!;
		expect(own.slots.find((slot) => slot.name === 'parameters')?.path?.at(-1)).toEqual({ owner: 'mixed_list', slot: 'items', anchor: 'rest' });
		expect(guardedOf(own).claim.predicates.map((predicate) => predicate.capture)).toEqual(['_cls']);
	});

	it('gives a refinement the test of the nearest claim whose route it inherits, not every ancestor test', async () => {
		const entries = await receiverEntries(
			[
				'((method parameters: (mixed_list . (identifier) @_cls . (_) @parameters)) @declaration.function.receiver.special (#eq? @_cls "cls"))',
				'((method name: (identifier) @name) @declaration.function.receiver.special.private (#match? @name "^__"))'
			].join('\n')
		);
		const refined = entries.find((entry) => entry.vocab === 'declaration.function.receiver.special.private')!;
		expect(guardedOf(refined).claim.predicates.flatMap((predicate) => (predicate.operator === 'eq' ? [predicate.capture] : []))).toEqual(['_cls']);
	});

	it('tests for exactly two items where the item after a tested first one must also be last', async () => {
		const entries = await receiverEntries('((method parameters: (mixed_list . (identifier) @_cls . (_) @parameters .)) @declaration.function.receiver.special (#eq? @_cls "cls"))');
		const exact = entries.find((entry) => entry.vocab === 'declaration.function.receiver.special')!;
		expect(exact.slots.find((slot) => slot.name === 'parameters')?.path?.at(-1)).toEqual({ owner: 'mixed_list', slot: 'items', anchor: 'rest' });
		expect(exact.children.flatMap((child) => ('exactly' in child ? [child.exactly] : []))).toEqual([2]);
		const open = entries.find((entry) => entry.vocab === 'declaration.function.receiver')!;
		expect(open.children.filter((child) => 'exactly' in child)).toEqual([]);
	});

	it('counts a second item the slot admits, like a splat, and no parameter-list marker, which no slot admits', async () => {
		const model = new Map(MODEL.map((n) => [n.kind, n]));
		model.set('method', node('method', [slot('name', ['identifier']), slot('parameters', ['mixed_list'])]));
		model.set('mixed_list', node('mixed_list', [slot('items', ['identifier', 'splat', 'marker'], { multiple: true })]));
		model.set('splat', node('splat', []));
		model.set('marker', node('marker', []));
		const input = {
			...(await grammar('((method parameters: (mixed_list . (identifier) @_self . (_) @parameters .)) @declaration.function.receiver (#eq? @_self "self"))\n((marker) @unclaimed (#set! reason "a marker"))')),
			model
		};
		const receiver = resolveRoutes(input).readEntries.get('method')!.find((entry) => entry.vocab === 'declaration.function.receiver')!;
		expect(receiver.children.flatMap((child) => ('excludes' in child && child.subject.down.at(-1)?.field === 'items' ? [child.excludes] : []))).toEqual([['marker']]);
		expect(receiver.children.flatMap((child) => ('exactly' in child ? [[child.exactly, [...child.held].sort()]] : []))).toEqual([[2, ['identifier', 'marker', 'splat']]]);
	});

	it("keeps a modifier's own capture to the modifier, so a refinement under the modifier's path reads the rest route and its test", async () => {
		const entries = await receiverEntries(
			[
				'((method name: (identifier) @name parameters: (_) @parameters) @declaration.function.receiver.bound (#eq? @name "make"))',
				'((method name: (identifier) @name) @declaration.function.receiver.private (#match? @name "^__"))'
			].join('\n')
		);
		const flagged = entries.find((entry) => entry.claim.modifier === 'bound')!;
		expect(flagged.slots.find((slot) => slot.name === 'parameters')?.path).toEqual([{ owner: 'method', slot: 'parameters' }]);
		const refined = entries.find((entry) => entry.vocab === 'declaration.function.receiver.private')!;
		expect(refined.slots.find((slot) => slot.name === 'parameters')?.path?.at(-1)).toEqual({ owner: 'mixed_list', slot: 'items', anchor: 'rest' });
		expect(selfTests(refined)).toBe(1);
	});

	it('still refuses the items after a tested item that no anchor puts first', async () => {
		const model = new Map(MODEL.map((n) => [n.kind, n]));
		model.set('method', node('method', [slot('name', ['identifier']), slot('parameters', ['mixed_list'])]));
		model.set('mixed_list', node('mixed_list', [slot('items', ['identifier', 'expr'], { multiple: true })]));
		const input = {
			...(await grammar('((method parameters: (mixed_list (identifier) @_self . (_) @parameters)) @declaration.function.receiver (#eq? @_self "self"))')),
			model
		};
		expect(() => resolveRoutes(input)).toThrow(/reaches no slot of its path/);
	});

	const tokenModel = (slots: readonly ModelSlot[]) => {
		const model = new Map(MODEL.map((n) => [n.kind, n]));
		model.set('method', node('method', [slot('name', ['identifier']), slot('parameters', ['mixed_list'])]));
		model.set('mixed_list', node('mixed_list', slots));
		model.set('semi', node('semi', [], { modelType: 'punctuation', unit: true, anon: true, text: ';' }));
		model.set('self_word', node('self_word', [], { modelType: 'keyword', unit: true, text: 'self' }));
		model.set('_words', node('_words', [], { modelType: 'enum', enumMembers: [{ kind: 'semi', text: ';' }, { kind: 'self_word', text: 'self' }] }));
		return model;
	};
	const readWith = async (claims: string, ...slots: readonly ModelSlot[]): Promise<readonly ReadEntry[]> =>
		resolveRoutes({ ...(await grammar(claims)), model: tokenModel(slots) }).readEntries.get('method') ?? [];
	const items = (kinds: readonly string[], extra: Partial<ModelSlot> = {}): ModelSlot => slot('items', kinds, { multiple: true, ...extra });
	const HOLDING_A_TOKEN = [items(['identifier', 'expr'], { terminals: [';'] }), items(['identifier', 'semi']), items(['identifier', '_words']), items(['identifier', 'semi'], { required: false })];

	const plain = (parameters: string): string => `((method parameters: ${parameters}) @declaration.function.plain)`;

	const ANCHORED = [
		['a test of the first child', plain('(mixed_list . (identifier))')],
		['a test of the last child', plain('(mixed_list (identifier) .)')],
		['a test that there is a first child', plain('(mixed_list . (_))')],
		['a test of exactly two children', plain('(mixed_list . (_) . (_) .)')],
		['a test of the first child of a node named by nothing', plain('(_ . (identifier))')],
		['a claim that captures the first child', '(method parameters: (mixed_list . (identifier) @receiver)) @declaration.function.receiver'],
		['a claim that captures its only child, named by nothing', '(method parameters: (mixed_list . (_) @receiver .)) @declaration.function.receiver'],
		['a claim that drops its two children, named by nothing', '(method parameters: (mixed_list . (_) @dropped . (_) @dropped .)) @declaration.function.receiver']
	] as const;

	it.each(ANCHORED)('refuses %s in a slot of many that can also hold an anonymous token, which the anchor skips and a read counts', async (_what, claim) => {
		for (const held of HOLDING_A_TOKEN)
			await expect(readWith(claim, held)).rejects.toThrow(/(method's claim as declaration\.function\.\w+ anchors a child|mixed_list's capture @dropped is anchored) in mixed_list's slot items, which can also hold the token ";"/);
	});

	it.each(ANCHORED)('admits %s where the slot holds nodes and named keywords alone', async (_what, claim) => {
		await expect(readWith(claim, items(['identifier', 'self_word']))).resolves.not.toEqual([]);
	});

	it("admits an anchor beside an enum the parser shows, whose anonymous members are its text and not the slot's", async () => {
		await expect(readWith(ANCHORED[0][1], items(['identifier', 'bool']))).resolves.not.toEqual([]);
	});

	it('refuses an anchored capture that only a comparison of an enclosing kind names', async () => {
		const claim = '((method parameters: (mixed_list . (identifier) @_self) name: (identifier) @declaration.name.own) (#eq? @_self "self"))';
		const resolved = async (held: ModelSlot) => resolveRoutes({ ...(await grammar(claim)), model: tokenModel([held]) });
		await expect(resolved(items(['identifier', 'semi']))).rejects.toThrow(/identifier's claim as declaration\.name\.own anchors a child in mixed_list's slot items, which can also hold the token ";"/);
		await expect(resolved(items(['identifier']))).resolves.toBeDefined();
	});

	it('admits an anchor on a slot of one value, where it narrows nothing', async () => {
		const [entry] = await readWith(ANCHORED[0][1], items(['identifier', 'semi'], { multiple: false }));
		expect(entry?.children.map((child) => 'kinds' in child && child.kinds)).toEqual([['identifier']]);
	});

	it('names the capture an anchor leads to, and not a claim of the kind that has no anchor', async () => {
		const claims = '(method) @declaration.function\n((method name: (_) @n) @declaration.function.special (#eq? @n "x"))\n(method parameters: (mixed_list . (_) @receiver))';
		await expect(readWith(claims, items(['identifier', 'semi']))).rejects.toThrow(/method's capture @receiver is anchored in mixed_list's slot items, which can also hold the token ";"/);
	});

	it('refuses a test of two children with no anchor there too, since a read would count the token as one of them', async () => {
		const claim = plain('(mixed_list (identifier) (identifier))');
		await expect(readWith(claim, items(['identifier'], { terminals: [';'] }))).rejects.toThrow(/method's claim as declaration\.function\.plain counts children in mixed_list's slot items, which can also hold the token ";"/);
		await expect(readWith(claim, items(['identifier']))).resolves.not.toEqual([]);
	});

	it('names the capture of a direct child too, whose route takes the whole slot', async () => {
		const claims = '(mixed_list) @declaration.list\n(mixed_list . (identifier) @first)';
		await expect(readWith(claims, items(['identifier', 'expr'], { terminals: [';'] }))).rejects.toThrow(/mixed_list's capture @first is anchored in mixed_list's slot items, which can also hold the token ";"/);
		await expect(readWith(claims, items(['identifier', 'expr']))).resolves.toBeDefined();
	});

	it.each([
		['an optional slot', false],
		['a required slot', true]
	])('refuses an anchor past %s that can hold a node or an anonymous token', async (_what, required) => {
		const past = (...kinds: readonly string[]) => readWith(plain('(mixed_list . (identifier))'), slot('lead', kinds, { required }), slot('items', ['identifier']));
		await expect(past('expr', '_words')).rejects.toThrow(/method's claim as declaration\.function\.plain anchors a child past mixed_list's slot lead, which can also hold the token ";"/);
		const [entry] = await past('semi');
		expect(entry?.children.flatMap(({ subject }) => (subject.down.at(-1)?.field === 'lead' ? [subject] : []))).toEqual([]);
	});

	it('tests a child for a node where its required slot may hold only an anonymous token, as the query does', async () => {
		const testsOf = async (held: ModelSlot) => (await readWith(plain('(mixed_list (_))'), held))[0]?.children.map((child) => ('kinds' in child ? child.kinds : child));
		expect(await testsOf(items(['identifier', 'expr', 'semi']))).toEqual([['expr', 'identifier']]);
		expect(await testsOf(items(['identifier'], { terminals: [';'] }))).toEqual([['identifier']]);
		expect(await testsOf(items(['identifier', 'expr']))).toEqual([]);
	});

	it.each([
		['as exactly two when anchors join them to each other and to both ends', '(mixed_list . (identifier) . (identifier) .)', ['exactly']],
		['as more than one when no anchor joins them to an end', '(mixed_list . (identifier) . (identifier))', ['excludes']],
		['as more than one when no anchor joins them to each other', '(mixed_list . (identifier) (identifier) .)', ['excludes']]
	])('counts two children named by the one kind of their slot %s', async (_how, list, counts) => {
		const [entry] = await readWith(plain(list), items(['identifier']));
		expect(entry?.children.flatMap((child) => ('exactly' in child ? ['exactly'] : 'excludes' in child ? ['excludes'] : []))).toEqual(counts);
	});

	it('refuses a second unnamed child that no slot follows the first one to hold, naming the holder', async () => {
		await expect(readWith(plain('(mixed_list (_) (_))'), items(['identifier', 'expr']))).rejects.toThrow(/method's claim tests a child no slot of mixed_list holds.*name its kind or its field/);
	});

	it.each([
		['a second child', '(_struct (_) (_)) @declaration.struct', ['struct_tuple']],
		['an only child', '(_struct . (identifier) .) @declaration.struct', ['struct_unit', 'struct_named']]
	])('reads a claim on the forms that can hold %s, and stops for none of the others', async (_what, claim, forms) => {
		const routes = resolveRoutes(await grammar(claim));
		expect([...routes.readEntries.keys()].sort()).toEqual([...forms].sort());
	});

	it('keeps the route of a list an entry pins only one item of, since an unanchored pin tells the item and not the whole list', async () => {
		const model = new Map(MODEL.map((n) => [n.kind, n]));
		model.set('method', node('method', [slot('name', ['identifier']), slot('parameters', ['mixed_list'])]));
		model.set('mixed_list', node('mixed_list', [slot('items', ['identifier', 'expr'], { multiple: true })]));
		const input = {
			...(await grammar('(method) @declaration.function\n((method parameters: (mixed_list (identifier) @_self)) @declaration.function.plain (#eq? @_self "self"))')),
			model
		};
		const pinned = (resolveRoutes(input).readEntries.get('method') ?? []).find((entry) => entry.vocab === 'declaration.function.plain')!;
		expect(guaranteedBy(input.model, pinned).told([{ owner: 'method', slot: 'parameters' }])).toBe(false);
		expect(pinned.slots.map((slot) => slot.name)).toContain('parameters');
	});

	it("keys a negated slot of an alias envelope by its path through the envelope's content, on the refinement and on the entry it refines", async () => {
		const model = new Map(MODEL.map((n) => [n.kind, n]));
		model.set('call_storage', node('call_storage', [slot('callee', ['identifier']), slot('args', ['identifier'], { required: false })]));
		model.set('call_alias', node('call_alias', [slot('content', ['call_storage'])], { modelType: 'supertypeEnvelope' }));
		const input = { ...(await grammar('(call_alias) @expression.call\n(call_alias !args) @expression.call.bare')), model };
		const entries = resolveRoutes(input).readEntries.get('call_alias') ?? [];
		const bare = entries.find((entry) => entry.vocab === 'expression.call.bare')!;
		const base = entries.find((entry) => entry.vocab === 'expression.call')!;
		const args = [{ owner: 'call_alias', slot: 'content' }, { owner: 'call_storage', slot: 'args' }];
		expect(guaranteedBy(input.model, bare).absent(args)).toBe(true);
		expect(bare.slots.map((slot) => slot.name)).not.toContain('args');
		expect(guaranteedBy(input.model, base).present(args)).toEqual(['identifier']);
		expect(base.slots.map((slot) => slot.name)).toContain('args');
	});
});

describe("keptKinds over a modifier capture", () => {
	const KEPT_MODEL = new Map(
		[
			node("holder", [slot("part", ["a_kind", "b_kind"])]),
			node("s_kind", [], { modelType: "supertype", subtypes: ["a_kind"] }),
			node("a_kind"),
			node("b_kind")
		].map((n) => [n.kind, n])
	);
	const KEPT_VOCABULARY: Vocabulary = {
		namespaces: new Set(), nestedValues: new Set(), aliases: [], shortened: new Set(), subNamespaces: new Set(),
		kinds: new Map([["declaration.function", { name: "declaration.function", own: new Map([["marked", { optional: true, modifier: true }]]), parent: undefined, refines: undefined }]]),
		modifiers: new Set(["marked"]),
		synonyms: { levels: new Map(), modifiers: new Map() },
		slots: (path) => (path === "declaration.function" ? new Map([["marked", { optional: true, modifier: true }]]) : new Map()),
		slotsOfEveryComposition: (path) => (path === "declaration.function" ? new Map([["marked", { optional: true, modifier: true }]]) : new Map()),
		emptyListsKeptApart: new Map(),
		featuresOf: () => new Set(),
		composedAs: () => KEPT_VOCABULARY
	};
	const kept = async (bindings: string): Promise<GrammarInput> => ({
		grammar: "g",
		bindings: resolveModifiers(await readBindings(bindings), KEPT_VOCABULARY, KEPT_MODEL),
		model: KEPT_MODEL,
		textTokens: new Set(),
		layoutSlots: [], vocabulary: EMPTY_VOCABULARY
	});
	it("ignores a modifier capture, so the kind capture alone decides what the slot keeps", async () => {
		const slots = resolveRoutes(await kept("(holder (a_kind) @x @marked) @declaration.function")).slots.get("holder") ?? [];
		expect(slots[0]).toEqual({ route: "slot", name: "x", slot: slot("part", ["a_kind"]), except: ["b_kind"], path: [{ owner: "holder", slot: "part" }] });
		expect(slots[1]).toMatchObject({ name: "marked", modifier: true, kind: "a_kind" });
	});
});

describe("a modifier claim on a presence slot's own path", () => {
	const FLAG_MODEL = new Map(
		[
			node('fn_q', [slot('async', [], { required: false, storage: 'boolean', terminals: ['async'] }), slot('name', ['identifier'])]),
			node('fn_r', [slot('defaultness', [], { required: false, storage: 'boolean', terminals: ['default'] }), slot('name', ['identifier'])]),
			node('fn_s', [slot('qualifiers', ['identifier'], { required: false, terminals: ['async'] }), slot('name', ['identifier'])]),
			node('identifier')
		].map((n) => [n.kind, n])
	);
	const FLAG_VOCABULARY = declaredVocabulary({ 'declaration.function': { async: true, default: true } });
	const flagged = async (bindings: string): Promise<GrammarInput> => ({
		grammar: 'g',
		bindings: resolveModifiers(await readBindings(bindings), FLAG_VOCABULARY, FLAG_MODEL),
		model: FLAG_MODEL,
		textTokens: new Set(),
		layoutSlots: [],
		vocabulary: EMPTY_VOCABULARY
	});
	const routed = async (kind: string, claim: string): Promise<readonly string[]> =>
		(resolveRoutes(await flagged(`(${kind}) @declaration.function\n(${kind} ${claim})`)).slots.get(kind) ?? []).map((route) => `${route.route} ${route.name}`);

	it("routes the modifier once, by the claim, in its slot's place, where the slot bears the modifier's name", async () => {
		expect(await routed('fn_q', '"async" @async')).toEqual(['presence async', 'slot name']);
	});

	it("routes the modifier once, by the claim, in its slot's place, whatever the slot is named", async () => {
		expect(await routed('fn_r', '"default" @default')).toEqual(['presence default', 'slot name']);
	});

	it('keeps the route of a slot on the same path that holds other content', async () => {
		expect(await routed('fn_s', '"async" @async')).toEqual(['slot qualifiers', 'slot name', 'presence async']);
	});
});

describe("keptKinds over a supertype the slot holds", () => {
	const SUPER_MODEL = new Map(
		[
			node("holder", [slot("part", ["s_kind", "b_kind"])]),
			node("s_kind", [], { modelType: "supertype", subtypes: ["a_kind", "c_kind"] }),
			node("a_kind"),
			node("b_kind"),
			node("c_kind")
		].map((n) => [n.kind, n])
	);
	const superGrammar = async (bindings: string): Promise<GrammarInput> => ({
		grammar: "g",
		bindings: await readBindings(bindings),
		model: SUPER_MODEL,
		textTokens: new Set(),
		layoutSlots: [], vocabulary: EMPTY_VOCABULARY
	});

	it("keeps the supertype the slot holds when the capture names one of its subtypes, and lists the other kind in except", async () => {
		const slots = resolveRoutes(await superGrammar("(holder (a_kind) @x) @declaration.function")).slots.get("holder");
		expect(slots).toEqual([{ route: "slot", name: "x", slot: slot("part", ["s_kind"]), except: ["b_kind"], path: [{ owner: "holder", slot: "part" }] }]);
	});
});

	it("routes a modifier through the slot its first capture names, testing that slot's kind", async () => {
		const routes = resolveRoutes(
			await grammar(
				'(function_definition) @declaration.function\n(function_definition name: (identifier) @name @private)'
			)
		);
		expect(routes.slots.get('function_definition')?.find((m) => m.name === 'private')).toEqual({
			route: 'kind',
			name: 'private',
			kind: 'identifier',
			path: [{ owner: 'function_definition', slot: 'name' }]
		});
	});

	it('gives an alias of a leaf no slots: it is its storage leaf under its own kind', async () => {
		const model = new Map(MODEL.map((n) => [n.kind, n]));
		model.set('word', node('word', [], { modelType: 'pattern', pattern: '[a-z]+' }));
		model.set('field_name', node('field_name', [], { modelType: 'pattern', pattern: '[a-z]+' }));
		const input = { ...(await grammar('(field_name) @identifier')), model };
		expect(resolveRoutes(input).slots.get('field_name')).toEqual([]);
	});

	it('gives a container capture only to the kind its element pattern names, and to every kind its element slot holds under a wildcard', async () => {
		const model = new Map(MODEL.map((n) => [n.kind, n]));
		model.set('fn_x', node('fn_x'));
		model.set('cls_x', node('cls_x'));
		model.set('holder_x', node('holder_x', [slot('mark', [], { terminals: ['@'] }), slot('definition', ['fn_x', 'cls_x'])]));
		const vocabOf = new Map([
			['fn_x', 'declaration.method'],
			['cls_x', 'declaration.class']
		]);
		const [named, wildcard] = (await readBindings('(holder_x "@" @static definition: (fn_x) @element)\n(holder_x "@" @static definition: (_) @element)')).containers;
		expect(envelopeTargets(model, named!, vocabOf)).toEqual(['declaration.method']);
		expect(envelopeTargets(model, wildcard!, vocabOf)).toEqual(['declaration.method', 'declaration.class']);
	});

	it("sets a container's modifiers on the element kind its line names where that narrows the element slot, and on every element otherwise", async () => {
		const model = new Map(MODEL.map((n) => [n.kind, n]));
		model.set('fn_x', node('fn_x'));
		model.set('cls_x', node('cls_x'));
		model.set('holder_x', node('holder_x', [slot('mark', [], { terminals: ['@'] }), slot('definition', ['fn_x', 'cls_x'])]));
		model.set('holder_fn', node('holder_fn', [slot('mark', [], { terminals: ['@'] }), slot('definition', ['fn_x'])]));
		const holder = async (kind: string, element: string) =>
			resolveRoutes({ ...(await grammar(`(fn_x) @declaration.method\n(cls_x) @declaration.class\n(${kind} "@" @static definition: (${element}) @element)`)), model }).containers.get(kind);
		expect(await holder('holder_x', 'fn_x')).toMatchObject({ modifiers: ['static'], modified: ['fn_x'] });
		for (const [kind, element] of [['holder_x', '_'], ['holder_fn', 'fn_x']] as const) {
			const unscoped = await holder(kind, element);
			expect(unscoped, `${kind} ${element}`).toMatchObject({ modifiers: ['static'] });
			expect(unscoped, `${kind} ${element}`).not.toHaveProperty('modified');
		}
		const both = '(fn_x) @declaration.method\n(holder_x "@" @static definition: (fn_x) @element)\n(holder_x "@" @static definition: (_) @element)';
		await expect(grammar(both).then((input) => resolveRoutes({ ...input, model }))).rejects.toThrow(
			"bindings: holder_x's container lines set modifiers both on every element and on fn_x alone; one container's modifiers land on one set of elements"
		);
		model.set('holder_two', node('holder_two', [slot('definition', ['fn_x', 'cls_x'])], { spells: ['@', '#'] }));
		const split = '(fn_x) @declaration.method\n(cls_x) @declaration.class\n(holder_two "@" @static definition: (fn_x) @element)\n(holder_two "#" @readonly definition: (cls_x) @element)';
		await expect(grammar(split).then((input) => resolveRoutes({ ...input, model }))).rejects.toThrow(
			"bindings: holder_two's container lines set static on fn_x but not on cls_x; one container's modifiers land on one set of elements"
		);
	});

	it("holds a container's token capture by a token every form of the container spells, not by position", async () => {
		const model = new Map(MODEL.map((n) => [n.kind, n]));
		model.set('fn_x', node('fn_x'));
		const line = '(fn_x) @declaration.method\n(holder_y definition: (fn_x) @element ";" @terminated)';
		model.set('holder_y', node('holder_y', [slot('definition', ['fn_x'])], { spells: [';'] }));
		expect(resolveRoutes({ ...(await grammar(line)), model }).containers.get('holder_y')).toMatchObject({ modifiers: ['terminated'] });
		model.set('holder_y', node('holder_y', [slot('definition', ['fn_x'])]));
		await expect(grammar(line).then((input) => resolveRoutes({ ...input, model }))).rejects.toThrow(`bindings: holder_y's container selects the token ";", which no form of holder_y holds`);
	});

	it("stamps a container's data slot with the arity its element paths declare, and refuses paths that disagree", async () => {
		const model = new Map(MODEL.map((n) => [n.kind, n]));
		for (const kind of ['tag_x', 'fn_x', 'cls_x']) model.set(kind, node(kind));
		model.set('holder_x', node('holder_x', [slot('tag', ['tag_x'], { required: false }), slot('definition', ['fn_x', 'cls_x'])]));
		const declaring = (arities: Readonly<Record<string, VocabularySlot>>): Vocabulary => ({
			...EMPTY_VOCABULARY,
			slots: (path) => new Map(arities[path] === undefined ? [] : [['tags', arities[path]!]])
		});
		const input = async (arities: Readonly<Record<string, VocabularySlot>>): Promise<GrammarInput> => ({
			...(await grammar('(fn_x) @declaration.method\n(cls_x) @declaration.class\n(holder_x (tag_x)? @tags (_) @element)')),
			model,
			vocabulary: declaring(arities)
		});
		const list: VocabularySlot = { optional: true, modifier: false, arity: 'list' };
		const one: VocabularySlot = { optional: true, modifier: false };
		expect(resolveRoutes(await input({ 'declaration.method': list, 'declaration.class': list })).containers.get('holder_x')?.slots).toEqual([
			{ name: 'tags', slot: expect.objectContaining({ name: 'tag', multiple: false }), list: true }
		]);
		await expect(input({ 'declaration.method': list, 'declaration.class': one }).then(resolveRoutes)).rejects.toThrow(
			"bindings: holder_x's @tags is a list at declaration.method and one value at declaration.class; one slot has one arity"
		);
	});

	it.each<readonly [string, string, readonly ModelSlot[], boolean]>([
		['a list where the container it sits in is always written and may hold nothing', '(pair_x body: (parens_x inner: (init_list item: (_) @elements)))', [slot('body', ['parens_x'])], true],
		['a list where the container itself may be missing', '(pair_x body: (parens_x inner: (init_list item: (_) @elements)))', [slot('body', ['parens_x'], { required: false })], true],
		['a list where two slots of the node fill it together', '(pair_x head: (_) @elements)\n(pair_x rest: (_)* @elements)', [slot('head', ['short_init']), slot('rest', ['full_init'], { required: false, multiple: true })], true],
		['open where the grammar slot holds one node or a list', '(pair_x body: (short_init) @elements)\n(pair_x body: (init_list item: (_) @elements))', [slot('body', ['short_init', 'init_list'])], false]
	])('reads a slot its path declares as one value or a list as %s', async (_, captures, slots, listed) => {
		const elements: VocabularySlot = { optional: true, modifier: false, arity: 'either' };
		const input: GrammarInput = {
			...(await grammar(`(pair_x) @expression.tuple\n${captures}`)),
			model: new Map([...MODEL, node('parens_x', [slot('inner', ['init_list'], { required: false })]), node('pair_x', slots)].map((n) => [n.kind, n])),
			vocabulary: { ...EMPTY_VOCABULARY, slots: () => new Map([['elements', elements]]) }
		};
		const routes = resolveRoutes(input).slots.get('pair_x')!.filter((route) => route.name === 'elements');
		expect(routes.map((route) => route.readsAsList)).toEqual(routes.map(() => (listed ? true : undefined)));
		expect(routes.every((route) => route.list === undefined)).toBe(true);
	});

	it("names a grammar slot by a claim's capture only for the paths that inherit the claim or declare the slot", async () => {
		const declaring: Vocabulary = {
			...EMPTY_VOCABULARY,
			kinds: new Map([['declaration.constant', {} as never]]),
			slots: (path) => new Map(path === 'declaration.constant' ? [['value', { optional: false, modifier: false }]] : [])
		};
		const bindings = [
			'(binary right: (_) @value) @declaration.variable',
			'((binary left: (_) @_left) @declaration.method (#eq? @_left "m"))',
			'((binary left: (_) @_left) @declaration.constant (#eq? @_left "K"))'
		];
		const routes = resolveRoutes({ ...(await grammar(bindings.join('\n'))), vocabulary: declaring });
		const named = (vocab: string): string | undefined =>
			routes.readEntries
				.get('binary')
				?.find((entry) => entry.vocab === vocab)
				?.slots.find((slot) => slot.route === 'slot' && slot.slot.name === 'right')?.name;
		expect(['declaration.variable', 'declaration.method', 'declaration.constant'].map(named)).toEqual(['value', 'right', 'value']);
	});

	it("names a slot by its own claim's capture over a name its path only declares, in whichever order the bindings list them", async () => {
		const declaring: Vocabulary = {
			...EMPTY_VOCABULARY,
			kinds: new Map([['declaration.constant', {} as never]]),
			slots: (path) =>
				new Map(path === 'declaration.constant' ? [['value', { optional: false, modifier: false }], ['result', { optional: false, modifier: false }]] : [])
		};
		const lines = ['(binary right: (_) @value) @declaration.variable', '((binary left: (_) @_left right: (_) @result) @declaration.constant (#eq? @_left "K"))'];
		for (const bindings of [lines, [...lines].reverse()]) {
			const routes = resolveRoutes({ ...(await grammar(bindings.join('\n'))), vocabulary: declaring });
			const named = (vocab: string): string | undefined =>
				routes.readEntries
					.get('binary')
					?.find((entry) => entry.vocab === vocab)
					?.slots.find((slot) => slot.route === 'slot' && slot.slot.name === 'right')?.name;
			expect(['declaration.variable', 'declaration.constant'].map(named)).toEqual(['value', 'result']);
		}
	});

	it("gives an alias envelope of a structured kind the stored kind's slots, each routed through its content", async () => {
		const model = new Map(MODEL.map((n) => [n.kind, n]));
		model.set('wrapped', node('wrapped', [slot('content', ['binary'])], { modelType: 'supertypeEnvelope' }));
		const input = { ...(await grammar('(wrapped left: (_) @lhs) @expression.wrapped')), model };
		const slots = resolveRoutes(input).slots.get('wrapped') ?? [];
		expect(slots.map((m) => [m.name, m.path])).toEqual([
			[
				'lhs',
				[
					{ owner: 'wrapped', slot: 'content' },
					{ owner: 'binary', slot: 'left' }
				]
			],
			[
				'operator',
				[
					{ owner: 'wrapped', slot: 'content' },
					{ owner: 'binary', slot: 'operator' }
				]
			],
			[
				'right',
				[
					{ owner: 'wrapped', slot: 'content' },
					{ owner: 'binary', slot: 'right' }
				]
			]
		]);
	});

	it("reads a claim pattern on an alias envelope of a structured kind in the stored kind's slots, through its content", async () => {
		const model = new Map(MODEL.map((n) => [n.kind, n]));
		model.set('call_env', node('call_env', [slot('content', ['call_x'])], { modelType: 'supertypeEnvelope' }));
		model.set('bin_env', node('bin_env', [slot('content', ['binary'])], { modelType: 'supertypeEnvelope' }));
		model.set('outer_env', node('outer_env', [slot('content', ['outer'])], { modelType: 'supertypeEnvelope' }));
		const bindings = [
			'(call_env args: (expr)) @expression.call',
			'(bin_env) @expression.binary',
			'(bin_env "+") @expression.binary.add',
			'(outer_env (middle (binary left: (_) @lhs))) @expression.outer'
		].join('\n');
		const routes = resolveRoutes({ ...(await grammar(bindings)), model });
		expect(routes.readEntries.get('call_env')?.[0]?.children).toEqual([]);
		expect(routes.readEntries.get('bin_env')?.[0]?.pins).toEqual([{ name: 'operator', slot: 'operator', text: '+' }]);
		expect(routes.slots.get('outer_env')?.find((m) => m.name === 'lhs')?.path).toEqual([
			{ owner: 'outer_env', slot: 'content' },
			{ owner: 'outer', slot: 'mid' },
			{ owner: 'middle', slot: 'inner' },
			{ owner: 'binary', slot: 'left' }
		]);
	});

	it('builds a nested slot back from the owner outward, though the facts name its route nearest first', async () => {
		const routes = resolveRoutes(await grammar('(outer (middle (binary left: (_) @lhs))) @expression.outer'));
		const slot = routes.slots.get('outer')?.find((m) => m.name === 'lhs');
		expect(slot?.route === 'nested' ? slot.via.map((step) => step.kind) : undefined).toEqual(['binary', 'middle']);
		expect(slot?.path).toEqual([
			{ owner: 'outer', slot: 'mid' },
			{ owner: 'middle', slot: 'inner' },
			{ owner: 'binary', slot: 'left' }
		]);
	});

	it('steps through the kind a slot holds that the parser shows by the named kind, not a node of that name', async () => {
		const routes = resolveRoutes(await grammar('(shown_outer (mid_shown (binary left: (_) @lhs))) @expression.outer'));
		expect(routes.slots.get('shown_outer')?.find((m) => m.name === 'lhs')?.path).toEqual([
			{ owner: 'shown_outer', slot: 'mid' },
			{ owner: '_mid_copy', slot: 'inner' },
			{ owner: 'binary', slot: 'left' }
		]);
	});

	it('steps through the split a slot holds of the named kind', async () => {
		const routes = resolveRoutes(await grammar('(split_outer (mid_shown (binary left: (_) @lhs))) @expression.outer'));
		expect(routes.slots.get('split_outer')?.find((m) => m.name === 'lhs')?.path).toEqual([
			{ owner: 'split_outer', slot: 'mid' },
			{ owner: 'mid_split', slot: 'inner' },
			{ owner: 'binary', slot: 'left' }
		]);
	});

	it.each(['copy_first', 'named_first'])('steps through whichever kind %s holds that takes the rest of the path, whatever order the slot lists them in', async (outer) => {
		const routes = resolveRoutes(await grammar(`(${outer} (dual_shown (binary left: (_) @lhs))) @expression.outer`));
		expect(routes.slots.get(outer)?.filter((m) => m.name === 'lhs').map((m) => m.path)).toEqual([
			[
				{ owner: outer, slot: 'mid' },
				{ owner: 'dual_shown', slot: 'inner' },
				{ owner: 'binary', slot: 'left' }
			]
		]);
	});

	it('routes a slot through each kind a grammar slot holds that shows the named kind and takes the rest of the path, in grammar slot order', async () => {
		const routes = resolveRoutes(await grammar('(pair_outer (pair_shown (binary left: (_) @lhs))) @expression.outer'));
		expect(routes.slots.get('pair_outer')?.filter((m) => m.name === 'lhs').map((m) => m.path)).toEqual(
			['_pair_copy', 'pair_shown'].map((held) => [
				{ owner: 'pair_outer', slot: 'mid' },
				{ owner: held, slot: 'inner' },
				{ owner: 'binary', slot: 'left' }
			])
		);
	});

	it('routes a slot captured through the copy a grammar slot holds once, deeper, and not also as the grammar slot itself', async () => {
		const routes = resolveRoutes(await grammar('(setter_x (params_shown (params_items item: (_)* @params))) @expression.setter'));
		expect(routes.slots.get('setter_x')?.filter((m) => m.name === 'params').map((m) => m.path)).toEqual([
			[
				{ owner: 'setter_x', slot: 'params' },
				{ owner: '_params_copy', slot: 'elements' },
				{ owner: 'params_items', slot: 'item' }
			]
		]);
	});

	it('steps through a slot that admits the next kind by a supertype', async () => {
		const routes = resolveRoutes(await grammar('(holder (binary left: (_) @lhs)) @expression.holder'));
		expect(routes.slots.get('holder')?.find((m) => m.name === 'lhs')?.path).toEqual([
			{ owner: 'holder', slot: 'item' },
			{ owner: 'binary', slot: 'left' }
		]);
	});

	it("routes a claimed list's items through its item slot", async () => {
		const routes = resolveRoutes(await grammar('(params_items) @expression.tuple'));
		expect(routes.slots.get('params_items')).toEqual([
			{ route: 'slot', name: 'item', slot: expect.objectContaining({ name: 'item', multiple: true }), path: [{ owner: 'params_items', slot: 'item' }] }
		]);
	});

	it('refuses a claimed list whose items sit in more than one slot', async () => {
		await expect(grammar('(values) @expression.tuple').then(resolveRoutes)).rejects.toThrow(/values is a list whose items sit in 2 slots \(first, rest\)/);
	});

	it("builds a deep slot back through the anchored first node of a grammar slot that holds many, a list's included", async () => {
		const routes = resolveRoutes(
			await grammar('(block . (function_definition name: (identifier) @first)) @statement.block')
		);
		expect(routes.slots.get('block')?.find((m) => m.name === 'first')?.path).toEqual([
			{ owner: 'block', slot: 'statements', anchor: 'first' },
			{ owner: 'function_definition', slot: 'name' }
		]);
	});

	it('refuses a deep slot it cannot build back, through a grammar slot that holds many with no anchor', async () => {
		await expect(grammar('(block (function_definition name: (identifier) @first)) @statement.block').then(resolveRoutes)).rejects.toThrow(
			/block's capture @first reaches no slot of its path: its route enters one of the many nodes a grammar slot holds with no anchor, or names a node no grammar slot on its way holds/
		);
	});

	it("leaves a route through a kind the model lacks to the model that has it: bindings name copies only the bound model holds", async () => {
		const routes = resolveRoutes(await grammar('(block (function_definition_copy name: (identifier) @first)) @statement.block'));
		const slot = routes.slots.get('block')?.find((m) => m.name === 'first');
		expect(slot?.route).toBe('nested');
		expect(slot?.path).toBeUndefined();
	});

	it("routes a slot through each form its grammar slot holds, through the slot's supertype too: the block's statements build, and any other statement reads only", async () => {
		const routes = resolveRoutes(await grammar('(loop_x) @expression.tuple\n(loop_x body: (block_x statements: (_) @statements))\n(loop_x body: (_) @statements)'));
		const statements = routes.slots.get('loop_x')?.filter((m) => m.name === 'statements');
		expect(statements).toEqual([
			expect.objectContaining({ route: 'slot', slot: expect.objectContaining({ name: 'body', kinds: ['expr_x', 'if_x'] }), except: ['block_x'], readOnly: true, path: [{ owner: 'loop_x', slot: 'body' }] }),
			expect.objectContaining({ route: 'nested', path: [{ owner: 'loop_x', slot: 'body' }, { owner: 'block_x', slot: 'statements' }] })
		]);
		expect(statements?.[1]).not.toHaveProperty('readOnly');
	});

	it.each([
		['is a supertype', '_param', '_param', ['identifier', 'mut_pattern']],
		['is held as a copy that shows it', '_dual_copy', 'dual_shown', ['_dual_copy']]
	])("builds the one node a slot holds beside its list where the kind its capture names %s, and splits off no route with nothing left to read", async (_, held, captured, kinds) => {
		const model = new Map([...MODEL, node('decl_x', [slot('body', [held, 'init_list'])])].map((n) => [n.kind, n]));
		const input = { ...(await grammar(`(decl_x) @expression.tuple\n(decl_x body: (${captured}) @elements)\n(decl_x body: (init_list item: (_) @elements))`)), model };
		const routes = resolveRoutes(input).slots.get('decl_x');
		expect(routes).toEqual([
			expect.objectContaining({ route: 'slot', name: 'elements', kinds, except: ['init_list'], path: [{ owner: 'decl_x', slot: 'body' }] }),
			expect.objectContaining({ route: 'nested', name: 'elements', path: [{ owner: 'decl_x', slot: 'body' }, { owner: 'init_list', slot: 'item' }] })
		]);
		expect(routes?.[0]).not.toHaveProperty('readOnly');
	});

	it('reads a copy through the routes of a capture that its slots still hold, and gives it no member where they hold none', async () => {
		const held = (kinds: string[]) => slot('body', kinds);
		const other = node('other_list', [slot('item', ['identifier', 'binary'], { multiple: true })], { modelType: 'list', elementKinds: ['identifier', 'binary'] });
		const modelWith = (kinds: string[]) => new Map([...MODEL, other, node('decl_x', [held(['init_list', 'other_list'])]), node('decl_copy', [held(kinds)], { splitFrom: 'decl_x', shownAs: ['decl_x'] })].map((n) => [n.kind, n]));
		const bindings = '(decl_x) @expression.tuple\n(decl_x body: (init_list item: (_) @elements))\n(decl_x body: (other_list item: (_) @elements))';
		const routes = resolveRoutes({ ...(await grammar(bindings)), model: modelWith(['init_list']) }).slots;
		const through = (list: string, kind = 'decl_x') => expect.objectContaining({ name: 'elements', path: [{ owner: kind, slot: 'body' }, { owner: list, slot: 'item' }] });
		expect(routes.get('decl_x')).toEqual([through('init_list'), through('other_list')]);
		expect(routes.get('decl_copy')).toEqual([through('init_list', 'decl_copy')]);
		const none = resolveRoutes({ ...(await grammar(bindings)), model: modelWith(['identifier']) }).slots;
		expect(none.get('decl_copy')).toEqual([expect.objectContaining({ route: 'slot', name: 'body', path: [{ owner: 'decl_copy', slot: 'body' }] })]);
		const lost = { ...(await grammar('(decl_x) @expression.tuple\n(decl_x body: (init_list (identifier) @first))')), model: modelWith(['init_list']) };
		expect(() => resolveRoutes(lost)).toThrow(/capture @first reaches no slot of its path/);
	});

	it('reads the items of the one kind a slot holds, where the slot is captured under the same name to give its grammar slot that name', async () => {
		const items = '(init_holder body: (init_list item: (_) @elements))';
		const routes = resolveRoutes(await grammar(`(init_holder) @expression.tuple\n(init_holder body: (_) @elements)\n${items}`));
		expect(routes.slots.get('init_holder')).toEqual([
			expect.objectContaining({ name: 'elements', path: [{ owner: 'init_holder', slot: 'body' }, { owner: 'init_list', slot: 'item' }] })
		]);
		await expect(grammar(`(init_holder) @expression.tuple\n(init_holder body: (_) @clause)\n${items}`).then(resolveRoutes)).rejects.toThrow(
			/init_holder's capture @clause reaches no slot of its path: its body slot is the path of a deeper slot/
		);
	});

	it("routes a slot nested in a container as it routes the container's own slot: the block's statements and the named if build, and any other statement reads only, excluding its siblings' kinds", async () => {
		const routes = resolveRoutes(
			await grammar(
				[
					'(cond_x) @expression.tuple',
					'(cond_x alt: (else_x body: (block_x statements: (_) @statements)))',
					'(cond_x alt: (else_x body: (if_x) @statements))',
					'(cond_x alt: (else_x body: (_) @statements))'
				].join('\n')
			)
		);
		const body = [
			{ owner: 'cond_x', slot: 'alt' },
			{ owner: 'else_x', slot: 'body' }
		];
		const statements = routes.slots.get('cond_x')?.filter((m) => m.name === 'statements');
		expect(statements).toEqual([
			expect.objectContaining({ route: 'nested', path: [...body, { owner: 'block_x', slot: 'statements' }] }),
			expect.objectContaining({ route: 'nested', kinds: ['if_x'], path: body }),
			expect.objectContaining({ route: 'nested', except: ['block_x', 'if_x'], readOnly: true, path: body })
		]);
		expect(statements?.slice(0, 2).some((m) => m.readOnly === true)).toBe(false);
	});

	it('leaves the kind a nested capture names to that capture, whatever name the capture of any kind beside it gives the rest', async () => {
		const routes = resolveRoutes(await grammar(['(cond_x) @expression.tuple', '(cond_x alt: (else_x body: (if_x) @statements))', '(cond_x alt: (else_x body: (_) @clause))'].join('\n')));
		const body = [
			{ owner: 'cond_x', slot: 'alt' },
			{ owner: 'else_x', slot: 'body' }
		];
		expect(routes.slots.get('cond_x')).toEqual([
			expect.objectContaining({ route: 'nested', name: 'statements', selector: expect.objectContaining({ kind: 'if_x' }), path: body }),
			expect.objectContaining({ route: 'nested', name: 'clause', except: ['if_x'], path: body })
		]);
	});

	it('leaves the kind to the capture of any kind where the nested capture that names it takes only the nodes that hold one of the kinds it tests', async () => {
		const routes = resolveRoutes(await grammar('(init_holder) @expression.tuple\n(init_holder body: (init_list item: (_) @arguments item: (full_init (expr)) @fields))'));
		expect(routes.slots.get('init_holder')?.map((route) => [route.name, 'except' in route ? route.except : undefined])).toEqual([
			['arguments', ['expr']],
			['fields', undefined]
		]);
	});

	it("keeps every form that holds a list building, a list held through its slot's wrapper included, so the build picks among them by what the items fit, beside a grammar slot the bindings drop", async () => {
		const routes = resolveRoutes(await grammar('(suite_holder_x) @expression.tuple\n(suite_holder_x body: (suite_blk_x statements: (_) @statements))\n(suite_holder_x body: (suite_inl_x items: (_) @statements))\n(suite_holder_x body: (_) @dropped)'));
		const statements = routes.slots.get('suite_holder_x')?.filter((m) => m.name === 'statements');
		expect(statements).toEqual([
			expect.objectContaining({ route: 'nested', path: [{ owner: 'suite_holder_x', slot: 'body' }, { owner: 'suite_blk_x', slot: 'statements' }] }),
			expect.objectContaining({ route: 'nested', path: [{ owner: 'suite_holder_x', slot: 'body' }, { owner: 'suite_inl_x', slot: 'items' }] })
		]);
		expect(statements?.some((m) => m.readOnly === true)).toBe(false);
		expect(routes.slots.get('suite_holder_x')?.some((m) => m.name === 'body')).toBe(false);
	});

	it('opens only the supertypes that hold a form: a supertype below them with no form stays whole in the route', async () => {
		const routes = resolveRoutes(await grammar('(loop_y) @expression.tuple\n(loop_y body: (block_x statements: (_) @statements))\n(loop_y body: (_) @statements)'));
		expect(routes.slots.get('loop_y')?.find((m) => m.name === 'statements' && m.route === 'slot')).toEqual(
			expect.objectContaining({ slot: expect.objectContaining({ kinds: ['_decl_y'] }), except: ['block_x'], readOnly: true })
		);
	});

	it('stamps no form read only for a slot the vocabulary takes as one value, though another form holds many: each form places the one node it holds', async () => {
		const declaring: Vocabulary = { ...EMPTY_VOCABULARY, slots: (path) => new Map(path === 'expression.tuple' ? [['clause', { optional: true, modifier: false }]] : []) };
		const routes = resolveRoutes({ ...(await grammar('(loop_x) @expression.tuple\n(loop_x body: (block_x statements: (_) @clause))\n(loop_x body: (_) @clause)')), vocabulary: declaring });
		const clause = routes.slots.get('loop_x')?.filter((m) => m.name === 'clause');
		expect(clause?.map((m) => m.route)).toEqual(['slot', 'nested']);
		expect(clause?.some((m) => m.readOnly === true)).toBe(false);
	});

	it('builds a kind that two forms of one grammar slot hold through the form whose capture names it, and only reads it through the form that captures any kind', async () => {
		const model = new Map(MODEL.map((n) => [n.kind, n]));
		model.set('scope_x', node('scope_x', [slot('inner', ['if_x', 'else_x'])]));
		const routes = resolveRoutes({ ...(await grammar('(scope_x) @expression.tuple\n(scope_x inner: (if_x) @clause)\n(scope_x inner: (else_x body: (_) @clause))')), model });
		const inner = { owner: 'scope_x', slot: 'inner' };
		const clause = routes.slots.get('scope_x')?.filter((m) => m.name === 'clause');
		expect(clause).toEqual([
			expect.objectContaining({ route: 'slot', slot: expect.objectContaining({ kinds: ['if_x'] }), path: [inner] }),
			expect.objectContaining({ route: 'nested', except: ['if_x'], path: [inner, { owner: 'else_x', slot: 'body' }] }),
			expect.objectContaining({ route: 'nested', kinds: ['if_x'], readOnly: true, path: [inner, { owner: 'else_x', slot: 'body' }] })
		]);
		expect(clause?.slice(0, 2).some((m) => m.readOnly === true)).toBe(false);
	});

	it('builds the kind through both forms where another slot goes through one of them, which tells the forms apart', async () => {
		const model = new Map(MODEL.map((n) => [n.kind, n]));
		model.set('mark_x', node('mark_x', [slot('body', ['_stmt_x']), slot('mark', ['expr'])]));
		model.set('scope_x', node('scope_x', [slot('inner', ['if_x', 'mark_x'])]));
		const routes = resolveRoutes({ ...(await grammar('(scope_x) @expression.tuple\n(scope_x inner: (if_x) @clause)\n(scope_x inner: (mark_x body: (_) @clause mark: (_) @fields))')), model });
		const clause = routes.slots.get('scope_x')?.filter((m) => m.name === 'clause');
		expect(clause).toHaveLength(2);
		expect(clause?.some((m) => m.readOnly === true || (m.route === 'nested' && m.except !== undefined))).toBe(false);
	});

	it("takes a form out of a grammar slot only for routes of the same slot: a route of another slot through it leaves the grammar slot reading it", async () => {
		const routes = resolveRoutes(await grammar('(suite_holder_x) @expression.tuple\n(suite_holder_x body: (suite_blk_x statements: (_) @statements))'));
		expect(routes.slots.get('suite_holder_x')?.find((m) => m.name === 'body')).toEqual(expect.objectContaining({ route: 'slot', slot: expect.objectContaining({ kinds: ['_suite_x'] }) }));
	});

	it('leaves out an unclaimed grammar slot when deeper claims read every form it holds', async () => {
		const routes = resolveRoutes(await grammar('(suite_holder_x) @expression.tuple\n(suite_holder_x body: (suite_blk_x statements: (_) @statements))\n(suite_holder_x body: (suite_inl_x items: (_) @elements))'));
		expect(routes.slots.get('suite_holder_x')?.map((m) => m.name).sort()).toEqual(['elements', 'statements']);
	});

	it('leaves out a supertype slot whose one kind the claim itself names and a deeper capture passes through', async () => {
		const held = 'body: (suite_blk_x statements: (_) @statements)';
		const routes = resolveRoutes(await grammar(`(suite_holder_x) @expression.collection\n(suite_holder_x ${held}) @expression.tuple`));
		const slots = Object.fromEntries((routes.readEntries.get('suite_holder_x') ?? []).map((entry) => [entry.vocab, entry.slots.map((route) => route.name)]));
		expect(slots).toEqual({ 'expression.tuple': ['statements'], 'expression.collection': ['body'] });
	});

	it('reads the kinds an alternation captures in one slot as one route, so the items keep their order', async () => {
		const routes = resolveRoutes(await grammar('(init_holder) @expression.tuple\n(init_holder body: (init_list item: [(short_init) (full_init)] @fields))'));
		expect(routes.slots.get('init_holder')?.filter((m) => m.name === 'fields')).toEqual([
			expect.objectContaining({
				route: 'nested',
				kinds: ['short_init', 'full_init'],
				slot: expect.objectContaining({ name: 'item', multiple: true }),
				path: [
					{ owner: 'init_holder', slot: 'body' },
					{ owner: 'init_list', slot: 'item' }
				]
			})
		]);
	});

	it('unwraps a declared container through its element slot, a list through its elements, and a transparent kind through its one content slot', async () => {
		const routes = resolveRoutes(await grammar('(list_of (identifier) @element)'));
		expect(routes.containers.get('list_of')).toEqual({ slot: 'items', kinds: ['identifier'], terminals: [], list: true });
		expect(routes.containers.get('values')).toEqual({ slot: 'rest', kinds: ['identifier'], terminals: [], list: true });
		expect(routes.containers.get('wrapper')).toEqual({ slot: 'inner', kinds: ['identifier'], terminals: [], list: false });
		expect(routes.containers.has('binary')).toBe(false);
	});

	it('reads a slot capture inside a pattern grouped with its directives under that pattern, as it reads the bare pattern', async () => {
		const bare = (await grammar('(outer (middle (binary) @inner))')).bindings.slots;
		const grouped = (await grammar('((outer (middle (binary) @inner)) (#set! reason "grouped with a directive"))')).bindings.slots;
		expect(bare).toEqual([expect.objectContaining({ route: 'nested', owner: 'outer', name: 'inner', parent: 'middle' })]);
		expect(grouped).toEqual(bare);
	});

	it('reads a slot under its pattern when a predicate sits in a grouping of its own, as it reads the predicate ungrouped', async () => {
		const ungrouped = (await grammar('((outer (middle (binary) @inner)) (#eq? @inner "x"))')).bindings.slots;
		expect(ungrouped).toEqual([expect.objectContaining({ route: 'nested', owner: 'outer', name: 'inner', parent: 'middle' })]);
		for (const grouped of ['((outer (middle (binary) @inner)) ((#eq? @inner "x")))', '((outer (middle (binary) @inner)) (((#eq? @inner "x"))))'])
			expect((await grammar(grouped)).bindings.slots).toEqual(ungrouped);
	});

	it('homes no slot on a sibling root when another root of the pattern is a nested grouping', async () => {
		const slots = (await grammar('((outer (middle (binary) @inner)) ((middle (binary) @second)))')).bindings.slots;
		expect(slots.find((m) => isNamedSlot(m) && m.name === 'second')).not.toMatchObject({ owner: 'outer' });
	});

	it('reads a nested capture of a bare path as a claim only where #set! claim names it, and as a slot otherwise', async () => {
		const claimed = resolveRoutes(await grammar('((outer (middle (binary) @argument)) (#set! claim argument))'));
		expect(claimed.readEntries.get('binary')?.map((e) => [e.vocab, e.claim.within])).toEqual([['argument', ['middle', 'outer']]]);
		const slot = resolveRoutes(await grammar('(outer (middle (binary) @argument))'));
		expect(slot.readEntries.has('binary')).toBe(false);
		await expect(grammar('((outer (middle (binary) @argument)) (#set! claim other))')).rejects.toThrow(/#set! claim names @other, which the pattern does not capture/);
	});

	it('enters a placed claim on the forms of its kind that its holder admits, and on no split copy another kind holds', async () => {
		const input = await grammar('((outer (middle (binary) @argument)) (#set! claim argument))');
		const held = node('binary_held', MODEL.find((n) => n.kind === 'binary')!.slots, { splitFrom: 'binary', clone: true });
		const elsewhere = node('binary_elsewhere', MODEL.find((n) => n.kind === 'binary')!.slots, { splitFrom: 'binary', clone: true });
		const middle = node('middle', [slot('inner', ['binary', 'binary_held'])]);
		const other = node('other_holder', [slot('inner', ['binary_elsewhere'])]);
		const model = new Map([...input.model, ...[held, elsewhere, middle, other].map((n) => [n.kind, n] as const)]);
		const placed = { ...input, model };
		const routes = resolveRoutes(placed);
		expect(['binary', 'binary_held', 'binary_elsewhere'].map((kind) => routes.readEntries.get(kind)?.map((e) => e.vocab))).toEqual([['argument'], ['argument'], undefined]);
		expect(unenteredForms(placed, routes)).toEqual([]);
	});

	it('enters a placed claim on a split copy that only a copy shown as its holder holds', async () => {
		const input = await grammar('((outer (middle (binary) @argument)) (#set! claim argument))');
		const copied = node('binary_copied', MODEL.find((n) => n.kind === 'binary')!.slots, { splitFrom: 'binary', clone: true });
		const middle = node('middle', [slot('inner', ['binary'])]);
		const middleCopy = node('_middle_copy', [slot('inner', ['binary_copied'])], { shownAs: ['middle'] });
		const model = new Map([...input.model, ...[copied, middle, middleCopy].map((n) => [n.kind, n] as const)]);
		const placed = { ...input, model };
		const routes = resolveRoutes(placed);
		expect(['binary', 'binary_copied'].map((kind) => routes.readEntries.get(kind)?.map((e) => e.vocab))).toEqual([['argument'], ['argument']]);
		expect(unenteredForms(placed, routes)).toEqual([]);
	});

	it("leaves the kinds a claim's own predicate rules out of a slot out of that slot's route", async () => {
		const claim = '((choice_holder part: (_) @value) @argument (#set! claim argument) (#not-kind-eq? @value "modifiers"))';
		const routes = resolveRoutes(await grammar(`${claim}\n(choice_holder part: (modifiers) @element)`));
		expect(routes.readEntries.get('choice_holder')![0]!.slots).toEqual([expect.objectContaining({ route: 'slot', name: 'value', slot: expect.objectContaining({ kinds: ['identifier'] }), except: ['modifiers'] })]);
	});

	it('stamps a declared container whose only claims are refinements as refined: it names no path of its own, and reads through its element where no claim holds', async () => {
		const container = '((attr_arg (attr)* @dropped (_) @element) (#set! reason "read as its element unless it has an attribute"))';
		const refined = resolveRoutes(await grammar(['(attr_arg (attr) (_) @value) @argument', '(attr_arg (attr)* @attributes)', container].join('\n')));
		expect(refined.containers.get('attr_arg')).toEqual({ slot: 'element', kinds: ['expr'], terminals: [], list: false, refined: true });
		expect(refined.vocabOf.has('attr_arg')).toBe(false);
		expect(refined.readEntries.get('attr_arg')?.map((e) => e.vocab)).toEqual(['argument']);
		const plain = resolveRoutes(await grammar(['(attr_arg (attr)* @attributes (_) @value) @argument', container].join('\n')));
		expect(plain.containers.get('attr_arg')?.refined).toBeUndefined();
		expect(plain.vocabOf.get('attr_arg')).toBe('argument');
	});

	it("enters a claim on a kind the reader stores as its member's kind id on each member, an equality on its text decided by the member's", async () => {
		const routes = resolveRoutes(
			await grammar(['(bool) @literal.boolean', '((bool) @literal.boolean.true (#eq? @literal.boolean.true "true"))'].join('\n'))
		);
		expect(routes.readEntries.has('bool')).toBe(false);
		expect(routes.readEntries.get('true_keyword')?.map((e) => e.claimed)).toEqual(['bool', 'bool']);
		expect(routes.readEntries.get('true_keyword')?.map((e) => e.vocab)).toEqual(['literal.boolean.true', 'literal.boolean']);
		expect(routes.readEntries.get('false_keyword')?.map((e) => e.vocab)).toEqual(['literal.boolean']);
	});

	it('decides a match on an enum kind\'s own text by each member\'s fixed text, as tree-sitter\'s unanchored match reads it, and stamps the members it keeps', async () => {
		const routes = resolveRoutes(
			await grammar(['(predefined) @type.primitive.symbol', '((predefined) @type.primitive.symbol.unique (#match? @type.primitive.symbol.unique "^unique"))'].join('\n'))
		);
		expect(routes.readEntries.get('unique_symbol')?.map((e) => [e.vocab, e.spelled])).toEqual([
			['type.primitive.symbol.unique', true],
			['type.primitive.symbol', undefined]
		]);
		expect(routes.readEntries.get('symbol_kw')?.map((e) => e.vocab)).toEqual(['type.primitive.symbol']);
	});

	it('stamps a member an equality on its own text keeps, and no member of a claim that tests no own text', async () => {
		const routes = resolveRoutes(
			await grammar(['(bool) @literal.boolean', '((bool) @literal.boolean.true (#eq? @literal.boolean.true "true"))'].join('\n'))
		);
		expect(routes.readEntries.get('true_keyword')?.map((e) => e.spelled)).toEqual([true, undefined]);
	});

	it('enters a claim on a kind on each variant the kind owns, and on a variant with claims of its own as its least specific entry', async () => {
		const routes = resolveRoutes(await grammar(['(_struct) @declaration.struct', '(struct_named) @declaration.struct.named'].join('\n')));
		expect(routes.readEntries.get('struct_unit')?.map((e) => [e.claimed, e.vocab])).toEqual([['_struct', 'declaration.struct']]);
		expect(routes.readEntries.get('struct_tuple')?.map((e) => [e.claimed, e.vocab])).toEqual([['_struct', 'declaration.struct']]);
		expect(routes.slots.get('struct_tuple')?.map((r) => r.name)).toEqual(['name', 'fields']);
		expect(routes.readEntries.get('struct_named')?.map((e) => [e.claimed, e.vocab])).toEqual([
			['struct_named', 'declaration.struct.named'],
			['_struct', 'declaration.struct']
		]);
		expect(routes.vocabOf.get('struct_named')).toBe('declaration.struct.named');
	});

	it("keeps a kind's claim on a variant whose own claims all refine it, so the variant reads by the kind's path when no refinement holds", async () => {
		const routes = resolveRoutes(
			await grammar(
				['(_struct) @declaration.struct', '((struct_named name: (_) @n) @declaration.struct.named (#eq? @n "N"))'].join(
					'\n'
				)
			)
		);
		expect(routes.readEntries.get('struct_named')?.map((e) => e.vocab)).toEqual([
			'declaration.struct.named',
			'declaration.struct'
		]);
		expect(routes.vocabOf.get('struct_named')).toBe('declaration.struct');
	});

	it("names a variant whose own claims refine paths with no common parent by the kind's claim", async () => {
		const routes = resolveRoutes(
			await grammar(['(_struct) @declaration.struct', '((struct_named name: (_) @n) @declaration.struct.private (#eq? @n "P"))', '((struct_named name: (_) @n) @declaration.struct.public.internal (#eq? @n "I"))'].join('\n'))
		);
		expect(routes.vocabOf.get('struct_named')).toBe('declaration.struct');
	});

	it("names a variant by its own plain claim, and tries the kind's claim after it, wherever the kind's claim stands in the file", async () => {
		const routes = resolveRoutes(
			await grammar(['(_struct) @declaration.struct', '(struct_named) @declaration.record'].join('\n'))
		);
		expect(routes.readEntries.get('struct_named')?.map((e) => e.vocab)).toEqual([
			'declaration.record',
			'declaration.struct'
		]);
		expect(routes.vocabOf.get('struct_named')).toBe('declaration.record');
	});

	it('enters no claim on a variant of a branch: the variant is a part of its owner, not a form', async () => {
		const routes = resolveRoutes(await grammar('(arrow) @expression.lambda'));
		expect(routes.readEntries.has('arrow_param')).toBe(false);
	});

	it("carries a supertype claim's field renames to each form it reaches", async () => {
		const routes = resolveRoutes(await grammar('(_struct name: (_) @title) @declaration.struct'));
		expect(routes.slots.get('struct_unit')?.map((r) => r.name)).toEqual(['title']);
		expect(routes.slots.get('struct_tuple')?.map((r) => r.name)).toEqual(['title', 'fields']);
	});

	it('routes at a supertype-claimed path only the slots that path declares, and every grammar slot where a form is claimed on its own', async () => {
		const declaring: Vocabulary = {
			...EMPTY_VOCABULARY,
			kinds: new Map([['declaration.struct', {} as never]]),
			slots: (path) => new Map(path === 'declaration.struct' ? [['title', { optional: false, modifier: false }]] : [])
		};
		const slotsAt = async (bindings: string, kind: string, vocab: string): Promise<readonly string[] | undefined> =>
			resolveRoutes({ ...(await grammar(bindings)), vocabulary: declaring })
				.readEntries.get(kind)
				?.find((entry) => entry.vocab === vocab)
				?.slots.map((route) => route.name);
		expect(await slotsAt('(_struct name: (_) @title) @declaration.struct', 'struct_tuple', 'declaration.struct')).toEqual(['title']);
		expect(await slotsAt('(struct_tuple name: (_) @title) @declaration.struct', 'struct_tuple', 'declaration.struct')).toEqual(['title', 'fields']);
		expect(await slotsAt('(_struct name: (_) @title) @declaration.class', 'struct_tuple', 'declaration.class')).toEqual(['title', 'fields']);
	});

	it("carries a supertype claim's nested captures to each form, through the slot each form holds", async () => {
		const routes = resolveRoutes(await grammar('(_arm match: (arm_pattern pattern: _ @pattern condition: _? @guard) value: _ @body) @clause.case'));
		for (const form of ['arm_comma', 'arm_block']) {
			const slots = routes.slots.get(form) ?? [];
			expect(slots.map((r) => r.name)).toEqual(['body', 'pattern', 'guard']);
			expect(slots.find((r) => r.name === 'guard')).toMatchObject({ route: 'nested', path: [{ owner: form, slot: 'match' }, { owner: 'arm_pattern', slot: 'condition' }] });
		}
	});

	it("carries nested captures written apart from a supertype's claim to each form that holds their path, and to no other", async () => {
		const routes = resolveRoutes(await grammar(['(_arm) @clause.case', '(_arm match: (arm_pattern pattern: (_) @pattern))', '(_arm value: (block statements: (_) @body))'].join('\n')));
		const nestedIn = (form: string) => routes.slots.get(form)?.flatMap((r) => (r.route === 'nested' ? [[r.name, r.path]] : []));
		const pattern = (form: string) => ['pattern', [{ owner: form, slot: 'match' }, { owner: 'arm_pattern', slot: 'pattern' }]];
		expect(nestedIn('arm_comma')).toEqual([pattern('arm_comma')]);
		expect(nestedIn('arm_block')).toEqual([pattern('arm_block'), ['body', [{ owner: 'arm_block', slot: 'value' }, { owner: 'block', slot: 'statements' }]]]);
	});

	it("carries a supertype claim's field renames to a form with claims of its own", async () => {
		const routes = resolveRoutes(
			await grammar(
				['(_struct name: (_) @title) @declaration.struct', '(struct_named) @declaration.struct.named'].join('\n')
			)
		);
		expect(routes.slots.get('struct_named')?.map((r) => r.name)).toEqual(['title']);
	});

	it('enters a claim on every kind the parser shows by the claimed name', async () => {
		const routes = resolveRoutes(await grammar('(text_fragment) @literal.string.text'));
		expect([...routes.readEntries.keys()].filter((k) => routes.readEntries.get(k)?.[0]?.vocab === 'literal.string.text').sort()).toEqual([
			'_quoted_text',
			'_template_text',
			'text_fragment'
		]);
		expect(routes.readEntries.get('_template_text')?.map((e) => e.claimed)).toEqual(['text_fragment']);
	});

	it.each([
		['chained', ['_chained']],
		['qualified', ['dotted', 'member_ty']]
	])('enters a claim on a name only the parser shows (%s) on the kinds it shows, and reads the name as its path', async (name, shown) => {
		const routes = resolveRoutes(await grammar(`(${name}) @identifier.qualified`));
		expect([...routes.readEntries.keys()].filter((k) => routes.readEntries.get(k)?.some((e) => e.vocab === 'identifier.qualified')).sort()).toEqual(shown);
		expect(routes.vocabOf.get(name)).toBe('identifier.qualified');
		expect(unenteredForms(await grammar(`(${name}) @identifier.qualified`), routes)).toEqual([]);
	});

	it.each([
		['nested_shown', ['_nested_copy']],
		['mid_shown', ['_mid_copy', 'mid_shown']]
	])('routes what a claim on a shown name (%s) captures on every kind shown by it, whichever depth it sits at', async (name, shown) => {
		const deep = resolveRoutes(await grammar(`(${name} (binary left: (_) @lhs)) @expression.outer`));
		for (const kind of shown) expect(deep.slots.get(kind)?.map((r) => [r.name, r.route === 'nested' ? r.path : undefined])).toEqual([['lhs', [{ owner: kind, slot: 'inner' }, { owner: 'binary', slot: 'left' }]]]);
		const direct = resolveRoutes(await grammar(`(${name} inner: (_) @operation) @expression.outer`));
		for (const kind of shown) expect(direct.slots.get(kind)?.map((r) => r.name)).toEqual(['operation']);
	});

	it('routes the presence of a kind only where the slot can hold that kind, so not on a copy whose slot leaves it out', async () => {
		const routes = resolveRoutes(await grammar(['(entry_x) @element.pair', '(entry_x key: (binary) @key @computed)'].join('\n')));
		expect(routes.slots.get('entry_x')?.map((r) => r.name)).toEqual(['key', 'computed']);
		expect(routes.slots.get('_entry_copy')?.map((r) => r.name)).toEqual(['key']);
	});

	it("enters a claim pinning an enum kind's token only on the member that is that token", async () => {
		const routes = resolveRoutes(
			await grammar(['(bool) @literal.boolean', '(bool "false") @literal.boolean.false'].join('\n'))
		);
		expect(routes.readEntries.get('false_keyword')?.map((e) => e.vocab)).toEqual([
			'literal.boolean.false',
			'literal.boolean'
		]);
		expect(routes.readEntries.get('true_keyword')?.map((e) => e.vocab)).toEqual(['literal.boolean']);
	});

	it('enters a pattern test on a kind the reader stores as its member\'s kind id only on the members whose fixed text it matches', async () => {
		const routes = resolveRoutes(await grammar('((bool) @literal.boolean.true (#match? @literal.boolean.true "^t"))'));
		expect([...routes.readEntries.keys()].filter((k) => k.endsWith('_keyword')).sort()).toEqual(['true_keyword']);
	});

	it('enters a claim on the forms of a form that is itself a supertype', async () => {
		const routes = resolveRoutes(await grammar('(_decl) @statement.export'));
		expect(routes.readEntries.get('default_fn')?.map((e) => [e.claimed, e.vocab])).toEqual([['_decl', 'statement.export']]);
		expect(routes.slots.get('default_fn')?.map((r) => r.name)).toEqual(['declaration']);
	});

	it("routes a list form's items as the slot its sibling forms hold the same elements under", async () => {
		const routes = resolveRoutes(await grammar('(_clause wrapped: (_) @entries) @clause.resource'));
		expect(routes.slots.get('clause_paren')?.map((r) => r.name)).toEqual(['entries']);
		expect(routes.slots.get('clause_bare')).toEqual([
			{ route: 'slot', name: 'entries', slot: slot('item', ['identifier'], { propertyName: 'items', multiple: true }), path: [{ owner: 'clause_bare', slot: 'item' }] }
		]);
	});

	it('refuses a capture on a layout grammar slot: it reaches no slot, so it names the capture, its kind, the grammar slot and why', async () => {
		await expect(grammar('(function_definition (comment) @note) @declaration.function').then(resolveRoutes)).rejects.toThrow(
			/function_definition's capture @note.*comment slot.*layout/
		);
	});

	it('refuses a capture on a slot that holds only text on a kind read as an identifier', async () => {
		await expect(grammar('(private_name content: _ @content) @identifier').then(resolveRoutes)).rejects.toThrow(
			/private_name's capture @content.*content slot.*only text.*identifier/
		);
	});

	it('routes no slot through a required grammar slot that can hold only one fixed text', async () => {
		const routes = resolveRoutes(await grammar('(range) @expression.range'));
		expect(routes.slots.get('range')?.map((r) => r.name)).toEqual(['start']);
	});

	it('routes no slot through a grammar slot whose every value a refinement pins, and keeps one a refinement leaves open', async () => {
		const told = resolveRoutes(
			await grammar(['(binary) @expression.binary', '(binary operator: "+") @expression.binary.add', '(binary operator: "-") @expression.binary.subtract'].join('\n'))
		);
		expect(told.slots.get('binary')?.map((r) => r.name)).toEqual(['left', 'right']);
		const open = resolveRoutes(await grammar(['(binary) @expression.binary', '(binary operator: "+") @expression.binary.add'].join('\n')));
		expect(open.slots.get('binary')?.map((r) => r.name)).toEqual(['left', 'operator', 'right']);
	});

	it('routes no slot through an optional grammar slot whose every value a refinement pins, and keeps an optional one-value grammar slot as its presence', async () => {
		const routes = resolveRoutes(
			await grammar(['(maybe_op) @expression.binary', '(maybe_op operator: "+") @expression.binary.add', '(maybe_op operator: "-") @expression.binary.subtract'].join('\n'))
		);
		expect(routes.slots.get('maybe_op')?.map((r) => r.name)).toEqual(['left', 'bang']);
	});

	it('routes no slot through a grammar slot that holds only text on a kind read as an identifier, and keeps its node grammar slots', async () => {
		const routes = resolveRoutes(await grammar(['(private_name) @identifier', '(scoped_name) @identifier.qualified', '(char_text) @literal.character'].join('\n')));
		expect(routes.slots.get('private_name')).toEqual([]);
		expect(routes.slots.get('scoped_name')?.map((r) => r.name)).toEqual(['path', 'name']);
		expect(routes.slots.get('char_text')?.map((r) => r.name)).toEqual(['content']);
	});

	it("routes no slot through a grammar slot the entry's test narrows to a fixed-text kind, though the grammar slot holds other kinds or a base claim captures it, and refuses the entry's own capture there", async () => {
		const names = async (bindings: string) => (resolveRoutes(await grammar(bindings)).slots.get('param_x') ?? []).map((r) => r.name);
		expect(await names('(param_x name: (self_kw)) @identifier.receiver')).toEqual([]);
		expect(await names('(param_x) @declaration.parameter')).toEqual(['name']);
		await expect(names('(param_x name: (self_kw) @name) @identifier.receiver')).rejects.toThrow(/param_x's capture @name reaches no slot of its path: its name slot is pinned to one fixed text by the same claim.*@dropped/);
		const routes = resolveRoutes(
			await grammar(['(param_x name: (_) @name) @declaration.parameter', '(param_x name: (self_kw)) @declaration.parameter.receiver', '(param_x name: (identifier)) @declaration.parameter.named'].join('\n'))
		);
		const slotsOf = (vocab: string) => routes.readEntries.get('param_x')?.find((entry) => entry.vocab === vocab)?.slots.map((r) => r.name);
		expect(slotsOf('declaration.parameter')).toEqual(['name']);
		expect(slotsOf('declaration.parameter.receiver')).toEqual([]);
		expect(slotsOf('declaration.parameter.named')).toEqual(['name']);
	});

	it("names a slot by the claim's own capture over a kind-wide capture of it, whatever the line order", async () => {
		const own = '(param_x name: (identifier) @title) @declaration.parameter.named';
		const kindWide = '(param_x name: (_) @name)';
		for (const lines of [['(param_x) @declaration.parameter', own, kindWide], ['(param_x) @declaration.parameter', kindWide, own]]) {
			const routes = resolveRoutes(await grammar(lines.join('\n')));
			const slotsOf = (vocab: string) => routes.readEntries.get('param_x')?.find((entry) => entry.vocab === vocab)?.slots.map((r) => r.name);
			expect(slotsOf('declaration.parameter.named')).toEqual(['title']);
			expect(slotsOf('declaration.parameter')).toEqual(['name']);
		}
	});

	it("routes a slot that holds only an unclaimed token on into the token's one interior part, and stops at a claimed one", async () => {
		const paths = async (bindings: string) => (resolveRoutes(await grammar(bindings)).slots.get('script') ?? []).map((r) => (r.route === 'slot' ? r.path : undefined));
		expect(await paths('(script) @file\n(script line: (_) @line)')).toEqual([
			[
				{ owner: 'script', slot: 'line' },
				{ owner: 'interp_line', slot: 'content' }
			]
		]);
		expect(await paths('(script) @file\n(script line: (_) @line)\n(interp_line) @identifier')).toEqual([[{ owner: 'script', slot: 'line' }]]);
	});

	it("routes no slot through a grammar slot the entry's own pin narrows to one text, as a terminal or as a fixed-text kind", async () => {
		const names = async (bindings: string, kind: string) => (resolveRoutes(await grammar(bindings)).slots.get(kind) ?? []).map((r) => r.name);
		expect(await names('(binary operator: "+") @expression.binary.add', 'binary')).toEqual(['left', 'right']);
		expect(await names('(span "..") @expression.range.exclusive', 'span')).toEqual(['lo']);
		expect(await names('(binary) @expression.binary', 'binary')).toEqual(['left', 'operator', 'right']);
	});

	it('pins a token on the slot whose fixed-text kind is that text, and counts it as a value the refinement tells', async () => {
		const routes = resolveRoutes(
			await grammar(['(span) @expression.range', '(span "..") @expression.range.exclusive', '(span "..=") @expression.range.inclusive'].join('\n'))
		);
		expect(routes.readEntries.get('span')?.map((e) => e.pins)).toEqual([
			[{ name: 'op', slot: 'op', text: '..' }],
			[{ name: 'op', slot: 'op', text: '..=' }],
			[]
		]);
		expect(routes.slots.get('span')?.map((r) => r.name)).toEqual(['lo']);
	});

	it('routes no slot through a grammar slot a claim marks @dropped, on each form the claim reaches', async () => {
		const routes = resolveRoutes(await grammar('(binary left: (_) @dropped) @expression.binary\n(_struct name: (_) @dropped) @declaration.struct'));
		expect(routes.slots.get('binary')?.map((r) => r.name)).toEqual(['operator', 'right']);
		expect(routes.slots.get('struct_tuple')?.map((r) => r.name)).toEqual(['fields']);
	});

	it('takes only the form a @dropped capture names on a grammar field out of the slot, and every other form stays', async () => {
		const routes = resolveRoutes(await grammar('(loop_x) @expression.tuple\n(loop_x body: (_) @body)\n(loop_x body: (block_x) @dropped)'));
		expect(routes.slots.get('loop_x')?.filter((m) => m.name === 'body')).toEqual([
			expect.objectContaining({ route: 'slot', slot: expect.objectContaining({ name: 'body', kinds: ['expr_x', 'if_x'] }), except: ['block_x'], path: [{ owner: 'loop_x', slot: 'body' }] })
		]);
	});

	const readUnder = async (bindings: string, kind: string): Promise<unknown> =>
		(resolveRoutes(await grammar(bindings)).slots.get(kind) ?? []).map((route) => ({ name: route.name, kinds: route.route === 'slot' ? route.slot.kinds : [], except: 'except' in route ? route.except : [] }));

	it.each([
		{ order: 'before', captures: ['(loop_x body: (if_x) @statements)', '(loop_x body: (_) @clause)'] },
		{ order: 'after', captures: ['(loop_x body: (_) @clause)', '(loop_x body: (if_x) @statements)'] }
	])('reads the kind a capture names under that name, and every other kind of the slot under the name of the capture that takes any, stated $order it', async ({ captures }) => {
		expect(await readUnder(['(loop_x) @expression.tuple', ...captures].join('\n'), 'loop_x')).toEqual([
			{ name: 'clause', kinds: ['block_x', 'expr_x'], except: ['if_x'] },
			{ name: 'statements', kinds: ['if_x'], except: ['block_x', 'expr_x'] }
		]);
	});

	it('reads each kind of a slot under the capture that names it, where every capture names a kind', async () => {
		expect(await readUnder('(entry_x) @expression.tuple\n(entry_x (identifier) @name)\n(entry_x (binary) @value)', 'entry_x')).toEqual([
			{ name: 'value', kinds: ['binary'], except: ['identifier'] },
			{ name: 'name', kinds: ['identifier'], except: ['binary'] }
		]);
	});

	it("reads every kind of a slot under the name its own claim's capture of any kind gives it, whatever a kind-wide capture names", async () => {
		expect(await readUnder('(loop_x body: (_) @clause) @expression.tuple\n(loop_x body: (if_x) @statements)', 'loop_x')).toEqual([
			{ name: 'clause', kinds: ['_stmt_x'], except: [] }
		]);
	});

	it('reads the kind a capture names where the slot is dropped under any other', async () => {
		expect(await readUnder('(loop_x) @expression.tuple\n(loop_x body: (if_x) @statements)\n(loop_x body: (_) @dropped)', 'loop_x')).toEqual([
			{ name: 'statements', kinds: ['if_x'], except: ['block_x', 'expr_x'] }
		]);
	});

	it('refuses a capture of any kind where captures of another name take every kind of the slot', async () => {
		await expect(readUnder('(loop_x) @expression.tuple\n(loop_x body: (_stmt_x) @statements)\n(loop_x body: (_) @clause)', 'loop_x')).rejects.toThrow(/loop_x's capture @clause reaches no slot of its path/);
	});

	it('drops the whole slot where the kind a @dropped capture names covers every form the slot holds', async () => {
		const routes = resolveRoutes(await grammar('(loop_x) @expression.tuple\n(loop_x body: (_stmt_x) @dropped)'));
		expect(routes.slots.get('loop_x')?.some((m) => m.name === 'body')).toBe(false);
	});

	it.each([
		{ kind: 'binary', token: '+', vocab: 'expression.binary', slots: ['left', 'right'] },
		{ kind: 'span', token: '..', vocab: 'expression.range', slots: ['lo'] }
	])('drops the slot holding the anonymous token $token on $kind, keeping its other slots', async ({ kind, token, vocab, slots }) => {
		const routes = resolveRoutes(await grammar(`(${kind}) @${vocab}\n(${kind} "${token}" @dropped)`));
		expect(routes.slots.get(kind)?.map((route) => route.name)).toEqual(slots);
	});

	it('tests a child of a narrower kind than its slot holds, and orders that entry before the plain one', async () => {
		const routes = resolveRoutes(await grammar(['(call_x) @expression.call', '(call_x function: (field_expr)) @expression.call.member'].join('\n')));
		const entries = routes.readEntries.get('call_x') ?? [];
		expect(entries.map((e) => e.vocab)).toEqual(['expression.call.member', 'expression.call']);
		expect(entries[0]?.children).toEqual([{ subject: { up: 0, down: [{ field: 'function', kind: 'field_expr', after: null, anchor: null }] }, kinds: ['field_expr'] }]);
		expect(routes.vocabOf.get('call_x')).toBe('expression.call');
	});

	it('tests no child the model already guarantees: a required slot that holds only that kind, or a required field', async () => {
		const routes = resolveRoutes(await grammar('(call_x args: (expr)) @expression.call\n(impl_x body: (_)) @declaration.extension'));
		expect(routes.readEntries.get('call_x')?.[0]?.children).toEqual([]);
		expect(routes.readEntries.get('impl_x')?.[0]?.children).toEqual([]);
	});

	it('reads a child by the name the parser shows it by, so a slot holding only kinds shown by that name guarantees it', async () => {
		const routes = resolveRoutes(await grammar('(shown_holder text: (text_fragment)) @literal.shown'));
		expect(routes.readEntries.get('shown_holder')?.[0]?.children).toEqual([]);
	});

	it('tests a slot capture on an optional grammar slot only against the other kinds the grammar slot holds', async () => {
		const routes = resolveRoutes(await grammar('(impl_x trait: (type_x) @implements) @declaration.extension\n(impl_x clause: (clause_pos) @clause) @declaration.extension.positive'));
		const [positive, plain] = routes.readEntries.get('impl_x') ?? [];
		expect(plain?.children).toEqual([]);
		expect(positive?.children).toEqual([{ subject: { up: 0, down: [{ field: 'clause', kind: 'clause_pos', after: null, anchor: null }] }, excludes: ['clause_neg'] }]);
	});

	it("tests an optional field's presence as any kind it holds", async () => {
		const routes = resolveRoutes(await grammar('(impl_x trait: (_)) @declaration.extension.conformance'));
		expect(routes.readEntries.get('impl_x')?.[0]?.children).toEqual([
			{ subject: { up: 0, down: [{ field: 'trait', kind: null, after: null, anchor: null }] }, kinds: ['type_x'] }
		]);
	});

	it('tests nothing below a wildcard that every kind it may be guarantees', async () => {
		const routes = resolveRoutes(await grammar('(impl_x clause: (_ trait: (_))) @declaration.extension.conformance'));
		expect(routes.readEntries.get('impl_x')?.[0]?.children).toEqual([
			{ subject: { up: 0, down: [{ field: 'clause', kind: null, after: null, anchor: null }] }, kinds: ['clause_neg', 'clause_pos'] }
		]);
	});

	it('mints no read entry for a supertype, which no parsed node is, and enters its claim on each kind it splits into', async () => {
		const routes = resolveRoutes(await grammar('(_struct (identifier)) @declaration.struct'));
		expect(routes.readEntries.has('_struct')).toBe(false);
		expect(['struct_unit', 'struct_tuple', 'struct_named'].map((kind) => routes.readEntries.get(kind)?.map((e) => [e.claimed, e.vocab, e.children]))).toEqual([
			[['_struct', 'declaration.struct', []]],
			[['_struct', 'declaration.struct', []]],
			[['_struct', 'declaration.struct', []]]
		]);
	});

	it('routes no grammar slot whose values, beside the kinds a slot\'s path leads through, a child test of a refinement tells', async () => {
		const rows = ['(rng) @pattern.expression.range', '(rng (rng_right "..=")) @pattern.expression.range.inclusive', '(rng (rng_right right: (_) @right))'];
		const told = resolveRoutes(await grammar([...rows, '(rng (_dots)) @pattern.expression.range.exclusive'].join('\n')));
		expect(told.slots.get('rng')?.map((r) => r.name)).toEqual(['left', 'right']);
		const untold = resolveRoutes(await grammar(rows.join('\n')));
		expect(untold.slots.get('rng')?.map((r) => r.name)).toEqual(['left', 'content', 'right']);
	});

	it('tests a fieldless token below the claimed node in the slot that holds its text, as a pin finds its slot', async () => {
		const routes = resolveRoutes(await grammar('(cmp (cmp_op "<")) @expression.binary.less'));
		const step = { field: null, kind: 'cmp_op', after: null, anchor: null };
		expect(routes.readEntries.get('cmp')?.[0]?.children).toEqual([
			{ subject: { up: 0, down: [step, { field: 'operators', kind: null, after: null, anchor: null }] }, text: '<' }
		]);
	});

	it('refuses a fieldless token below the claimed node that no slot of its holder holds', async () => {
		await expect(grammar('(cmp (cmp_op "+")) @expression.binary.plus').then(resolveRoutes)).rejects.toThrow(/cmp.*"\+".*no slot/);
	});

	it("tests a token below a child whose own text is that token on the child itself: an enum kind's value is its text", async () => {
		const routes = resolveRoutes(await grammar('(meth (access_mod "public")) @declaration.method.public'));
		expect(routes.readEntries.get('meth')?.[0]?.children).toContainEqual({ subject: { up: 0, down: [{ field: null, kind: 'access_mod', after: null, anchor: null }] }, text: 'public' });
	});

	it('routes no slot through a grammar slot of an enum kind whose every value a refinement tells on the child, and keeps it while one is open', async () => {
		const claims = (...levels: readonly string[]): Promise<GrammarInput> =>
			grammar(['(meth) @declaration.method', ...levels.map((level) => `(meth (access_mod "${level}")) @declaration.method.${level}`)].join('\n'));
		const told = resolveRoutes(await claims('public', 'private', 'protected'));
		expect(told.slots.get('meth')?.map((r) => r.name)).not.toContain('access');
		const open = resolveRoutes(await claims('public', 'private'));
		expect(open.slots.get('meth')?.map((r) => r.name)).toContain('access');
	});

	it("routes no slot through a grammar slot whose node's every kind a refinement tests one level below, and keeps it while one is open", async () => {
		const claims = (...lines: readonly string[]): Promise<GrammarInput> =>
			grammar(['(fn_x) @declaration.function', ...lines].join('\n'));
		const told = resolveRoutes(
			await claims(
				'(fn_x (vis_mod (vis_pub (identifier) @scope)))',
				'(fn_x (vis_mod (vis_pub))) @declaration.function.public',
				'(fn_x (vis_mod (crate_kw))) @declaration.function.public.internal'
			)
		);
		expect(told.slots.get('fn_x')?.map((r) => r.name)).toEqual(['name', 'scope']);
		const open = resolveRoutes(await claims('(fn_x (vis_mod (vis_pub))) @declaration.function.public'));
		expect(open.slots.get('fn_x')?.map((r) => r.name)).toEqual(['vis', 'name']);
	});

	it('refuses to hide a slot whose covered kind holds content no claim captures, naming the owner, the slot, the kind and its slots', async () => {
		const input = await grammar(
			['(fn_x) @declaration.function', '(fn_x (vis_mod (vis_pub))) @declaration.function.public', '(fn_x (vis_mod (crate_kw))) @declaration.function.public.internal'].join('\n')
		);
		expect(() => resolveRoutes(input)).toThrow(/fn_x.*vis.*vis_pub.*scope/);
	});

	it("routes a slot a capture names though refinements test every kind its node holds: a kind leaves the node's content open", async () => {
		const routes = resolveRoutes(
			await grammar(
				[
					'(fn_x) @declaration.function',
					'(fn_x (vis_mod) @visibility)',
					'(fn_x (vis_mod (vis_pub))) @declaration.function.public',
					'(fn_x (vis_mod (crate_kw))) @declaration.function.public.internal'
				].join('\n')
			)
		);
		expect(routes.slots.get('fn_x')?.map((r) => r.name)).toEqual(['visibility', 'name']);
	});

	it('tests a field literal through a child, and not the child the slot can only hold', async () => {
		const routes = resolveRoutes(await grammar('(cmp (cmp_op operators: "==")) @expression.binary.equal'));
		const step = { field: null, kind: 'cmp_op', after: null, anchor: null };
		expect(routes.readEntries.get('cmp')?.[0]?.children).toEqual([
			{ subject: { up: 0, down: [step, { field: 'operators', kind: null, after: null, anchor: null }] }, text: '==' }
		]);
	});

	it("tests no more for a node anchored to its holder's only slot of nodes after a required one: the model places it there", async () => {
		const routes = resolveRoutes(await grammar('(cmp . (_) . (cmp_op operators: "<") .) @expression.binary.less'));
		const op = { field: null, kind: 'cmp_op', after: null, anchor: 'last', adjacent: { previous: { field: null, kind: null, after: null, anchor: null } } };
		expect(routes.readEntries.get('cmp')?.[0]?.children).toEqual([
			{ subject: { up: 0, down: [op, { field: 'operators', kind: null, after: null, anchor: null }] }, text: '<' }
		]);
	});

	it("tests a node anchored as its slot's only one though the model guarantees its kind: the slot holds many", async () => {
		const routes = resolveRoutes(await grammar('(block . (function_definition) .) @statement.block.single'));
		expect(routes.readEntries.get('block')?.[0]?.children).toEqual([
			{ subject: { up: 0, down: [{ field: null, kind: 'function_definition', after: null, anchor: 'only' }] }, kinds: ['function_definition'] }
		]);
	});

	it("tests a guaranteed only node by nothing more when another test reaches through it, a token's included", async () => {
		const routes = resolveRoutes(await grammar('(cmp . (_) . (cmp_op "<") .) @expression.binary.less'));
		expect(routes.readEntries.get('cmp')?.[0]?.children.map((c) => 'text' in c)).toEqual([true]);
	});

	it('tests two adjacent bare nodes of one slot as the slot holding more than one node', async () => {
		const routes = resolveRoutes(await grammar('(cmp (cmp_op) . (cmp_op)) @expression.binary.chain'));
		expect(routes.readEntries.get('cmp')?.[0]?.children).toEqual([
			{ subject: { up: 0, down: [{ field: 'ops', kind: null, after: null, anchor: 'only' }] }, excludes: ['cmp_op'] }
		]);
	});

	it('tests an optional slot an anchor steps over as holding no node', async () => {
		const routes = resolveRoutes(await grammar('(trio head: (_) . tail: (_)) @expression.trio'));
		expect(routes.readEntries.get('trio')?.[0]?.children).toEqual([
			{ subject: { up: 0, down: [{ field: 'mid', kind: null, after: null, anchor: null }] }, excludes: ['identifier'] }
		]);
	});

	it.each([
		['a required slot lies between an anchor and its node', '(trio . tail: (_)) @expression.trio', /trio.*never matches.*head/],
		['its nodes come in an order the slots do not', '(trio tail: (_) head: (_)) @expression.trio', /trio.*never matches.*order/],
		['two nodes of one slot carry their own tests', '(cmp (cmp_op operators: "<") . (cmp_op)) @expression.binary.chain', /cmp.*ops.*own tests/]
	])('refuses a claim whose children cannot match or be tested when %s', async (_why, pattern, message) => {
		await expect(grammar(pattern).then(resolveRoutes)).rejects.toThrow(message);
	});

	it("routes each entry the slots its own tests guarantee: a path through a grammar slot's only node only where the entry tests that node", async () => {
		const rows = [
			'(cmp) @expression.binary',
			'(cmp (cmp_op) . (cmp_op)) @expression.binary.chain',
			'(cmp . (_) . (cmp_op operators: "<") .) @expression.binary.less',
			'(cmp . (_) . (cmp_op (_) @right) .)'
		];
		const routes = resolveRoutes(await grammar(rows.join('\n')));
		const byPath = Object.fromEntries((routes.readEntries.get('cmp') ?? []).map((e) => [e.vocab, e.slots.map((m) => m.name)]));
		expect(byPath).toEqual({ 'expression.binary': ['left'], 'expression.binary.chain': ['left', 'ops'], 'expression.binary.less': ['left', 'right'] });
		expect(routes.slots.get('cmp')?.map((m) => m.name).sort()).toEqual(['left', 'ops', 'right']);
	});

	it("routes on each entry the captures of its own claim and of slot-only patterns, never a sibling claim's", async () => {
		const routes = resolveRoutes(
			await grammar(
				[
					'(outer) @expression.outer',
					'(outer (middle (binary) @operation)) @expression.outer.nested',
					'(outer (middle (binary left: (expr) @left)))'
				].join('\n')
			)
		);
		const deep = (vocab: string): readonly string[] | undefined =>
			routes.readEntries
				.get('outer')
				?.find((e) => e.vocab === vocab)
				?.slots.flatMap((r) => (r.route === 'slot' ? [] : [r.name]));
		expect(deep('expression.outer.nested')).toEqual(['operation', 'left']);
		expect(deep('expression.outer')).toEqual(['left']);
	});

	it("routes no grammar slot a refinement's deep capture leads through on any entry: that grammar slot is a path, not a slot", async () => {
		const routes = resolveRoutes(
			await grammar(
				['(outer) @expression.outer', '(outer (middle (binary) @operation)) @expression.outer.nested'].join('\n')
			)
		);
		for (const entry of routes.readEntries.get('outer') ?? [])
			expect(entry.slots.map((r) => r.name)).not.toContain('mid');
	});

	it('keeps every route a slot has, though several share its name', async () => {
		const routes = resolveRoutes(await grammar('(function_definition (modifiers "async" @flag)) @declaration.function\n(function_definition (modifiers "static" @flag))'));
		expect(routes.slots.get('function_definition')?.filter((m) => m.name === 'flag')).toHaveLength(2);
	});

	it('routes a grammar slot no slot counts through on every entry', async () => {
		const routes = resolveRoutes(await grammar('(cmp) @expression.binary\n(cmp (cmp_op) . (cmp_op)) @expression.binary.chain'));
		for (const entry of routes.readEntries.get('cmp') ?? []) expect(entry.slots.map((m) => m.name)).toEqual(['left', 'ops']);
	});

	it("routes a path through a slot's first node on every entry: a first node is no count", async () => {
		const routes = resolveRoutes(
			await grammar(
				'(block . (function_definition name: (identifier) @first)) @statement.block\n(block (function_definition)) @statement.block.defs'
			)
		);
		for (const entry of routes.readEntries.get('block') ?? [])
			expect(entry.slots.map((m) => m.name)).toContain('first');
	});

	it('inherits a capture of the claim a refinement refines with the conditions its pattern put on the path, so another first node reads no slot', async () => {
		const routes = resolveRoutes(await grammar('(block . (function_definition name: (identifier) @first)) @statement.block\n(block (function_definition)) @statement.block.defs'));
		const first = (vocab: string) => routes.readEntries.get('block')?.find((e) => e.vocab === vocab)?.slots.find((m) => m.name === 'first');
		expect(first('statement.block.defs')).toEqual(first('statement.block'));
		expect(first('statement.block.defs')).toMatchObject({
			via: [{ kind: 'function_definition', anchor: 'first' }],
			path: [{ owner: 'block', slot: 'statements', anchor: 'first' }, { owner: 'function_definition', slot: 'name' }]
		});
	});

	it('keeps the template a templated claim builds from', async () => {
		const routes = resolveRoutes(
			await grammar('((function_definition name: (identifier) @name) @declaration.method.special (#match? @name "^__(?<stem>.*)__$"))')
		);
		expect(routes.readEntries.get('function_definition')?.[0]?.template).toMatchObject({ holes: ['stem'] });
	});
});

describe('modifier captures', () => {
	const FLAGGED = [
		node('method', [slot('accessor_kind', [], { required: false, terminals: ['get', 'set', '*'] }), slot('name', ['identifier'])]),
		node('param', [slot('pattern', ['identifier']), slot('mutable_specifier', ['mutable_specifier'], { required: false })]),
		node('mutable_specifier', [], { modelType: 'keyword', unit: true, text: 'mut' }),
		node('for_in', [slot('await', [], { required: false, terminals: ['await'] }), slot('body', ['block'])]),
		node('static_item', [slot('ref', [], { required: false, terminals: ['ref', 'mut'] }), slot('name', ['identifier'])]),
		node('fn_item', [slot('mods', ['mods'], { required: false }), slot('name', ['identifier'])]),
		node('mods', [slot('modifier', [], { multiple: true, terminals: ['async', 'const'] })]),
		node('import_item', [slot('words', ['import_word'], { required: false, multiple: true }), slot('name', ['identifier'])]),
		node('import_word', [], { modelType: 'enum', enumMembers: [{ kind: 'async_keyword', text: 'async' }, { kind: 'static_keyword', text: 'static' }] }),
		node('ref_expr', [], { modelType: 'supertype' }),
		node('ref_expr_raw', [slot('value', ['identifier'])], { variantOf: 'ref_expr' }),
		node('ref_expr_mut', [slot('value', ['identifier'])], { variantOf: 'ref_expr' }),
		node('def', [slot('async', [], { required: false, storage: 'boolean', terminals: ['async'] }), slot('name', ['identifier'])])
	];
	const VOCABULARY = declaredVocabulary({
		'declaration.method': { generator: true, privateName: true },
		'declaration.method.getter': {},
		'declaration.parameter': { mutable: true },
		'statement.loop.for_each': { async: true },
		'declaration.variable': { byReference: true },
		'declaration.function': { async: true },
		'expression.reference': { raw: true, exclusive: true }
	});
	const FLAGGED_MODEL = new Map([...MODEL, ...FLAGGED].map((n) => [n.kind, n]));
	const flagged = async (bindings: string): Promise<GrammarInput> => ({
		grammar: 'g',
		bindings: resolveModifiers(await readBindings(bindings), VOCABULARY, FLAGGED_MODEL),
		model: FLAGGED_MODEL,
		textTokens: new Set(),
		layoutSlots: [], vocabulary: EMPTY_VOCABULARY
	});
	const slotsOf = async (bindings: string, kind: string) => resolveRoutes(await flagged(bindings)).slots.get(kind);

	it("keeps a modifier claim's template on the modifier claim's own entry, never on the plain claim of its path", async () => {
		const routes = resolveRoutes(
			await flagged(['(method) @declaration.method', '((method name: (identifier) @name) @declaration.method.privateName (#match? @name "^__(?<name>.*[^_]_?)$"))'].join('\n'))
		);
		const entries = routes.readEntries.get('method') ?? [];
		expect(entries.find((entry) => entry.claim.modifier === 'privateName')?.template).toMatchObject({ target: 'name', template: '__${string}', holes: ['name'], match: '^__(?<name>.*[^_]_?)$' });
		expect(entries.find((entry) => entry.claim.modifier === undefined)?.template).toBeUndefined();
	});

	it('routes a modifier captured on a token in a slot to that token\'s presence, not to the slot', async () => {
		expect(await slotsOf(['(method) @declaration.method', '(method accessor_kind: "*" @generator)'].join('\n'), 'method')).toEqual([
			{ route: 'slot', name: 'name', slot: expect.objectContaining({ name: 'name' }), path: [{ owner: 'method', slot: 'name' }] },
			{ route: 'presence', name: 'generator', via: [], token: '*', path: [{ owner: 'method', slot: 'accessor_kind' }], modifier: true }
		]);
	});

	it('routes a modifier captured on a node to the presence of its kind, and the grammar slot is no slot', async () => {
		expect(await slotsOf(['(param) @declaration.parameter', '(param (mutable_specifier) @mutable)'].join('\n'), 'param')).toEqual([
			{ route: 'slot', name: 'pattern', slot: expect.objectContaining({ name: 'pattern' }), path: [{ owner: 'param', slot: 'pattern' }] },
			{ route: 'kind', name: 'mutable', kind: 'mutable_specifier', path: [{ owner: 'param', slot: 'mutable_specifier' }], modifier: true }
		]);
	});

	it('routes a modifier captured on a keyword slot to the presence of the one token the slot holds', async () => {
		expect((await slotsOf(['(for_in) @statement.loop.for_each', '(for_in await: _ @async)'].join('\n'), 'for_in'))?.filter((r) => r.name === 'async')).toEqual([
			{ route: 'presence', name: 'async', via: [], token: 'await', path: [{ owner: 'for_in', slot: 'await' }], modifier: true }
		]);
	});

	it('marks a modifier reached through a wrapper child, and leaves a data slot unmarked', async () => {
		const slots = await slotsOf(['(fn_item) @declaration.function', '(fn_item (mods "async" @async))'].join('\n'), 'fn_item');
		expect(slots?.find((r) => r.name === 'async')).toEqual({
			route: 'presence',
			name: 'async',
			via: [{ field: null, kind: 'mods', after: null, anchor: null }],
			token: 'async',
			path: [{ owner: 'fn_item', slot: 'mods' }, { owner: 'mods', slot: 'modifier' }],
			modifier: true
		});
		expect(slots?.find((r) => r.name === 'name')).not.toHaveProperty('modifier');
	});

	it("routes a modifier captured on a word of an enum to the presence of that word's kind, in the slot that holds the enum", async () => {
		const slots = await slotsOf(['(import_item) @declaration.function', '(import_item words: (import_word "async" @async))'].join('\n'), 'import_item');
		expect(slots?.find((r) => r.name === 'async')).toEqual({ route: 'kind', name: 'async', kind: 'async_keyword', path: [{ owner: 'import_item', slot: 'words' }], modifier: true });
		expect(slots?.map((r) => r.name)).toEqual(['name', 'async']);
	});

	it('marks a modifier captured on a form of a claimed supertype as the supertype\'s modifier', async () => {
		const slots = await slotsOf(['(ref_expr) @expression.reference', '(ref_expr_raw "raw" @raw)'].join('\n'), 'ref_expr_raw');
		expect(slots?.find((r) => r.name === 'raw')).toEqual({ route: 'presence', name: 'raw', via: [], token: 'raw', path: undefined, modifier: true, spelled: true });
	});

	it('routes a modifier spelled by its synonym as the canonical modifier, on whichever side of a supertype the capture and the claim sit', async () => {
		const model = new Map(
			[
				...FLAGGED_MODEL.values(),
				node('binding', [], { modelType: 'supertype' }),
				node('binding_plain', [slot('pattern', ['identifier']), slot('mutable_specifier', ['mutable_specifier'], { required: false })], { variantOf: 'binding' })
			].map((n) => [n.kind, n])
		);
		const synonymous: Vocabulary = { ...VOCABULARY, synonyms: { levels: new Map(), modifiers: new Map([['mutable', ['mut']]]) } };
		const routed = async (bindings: string) =>
			resolveRoutes({
				grammar: 'g',
				bindings: resolveModifiers(canonicalFacts(await readBindings(bindings), synonymous, model), synonymous, model),
				model,
				textTokens: new Set(),
				layoutSlots: [], vocabulary: EMPTY_VOCABULARY
			}).slots.get('binding_plain');
		for (const [claim, capture] of [
			['(binding)', '(binding_plain (mutable_specifier) @NAME)'],
			['(binding_plain)', '(binding (mutable_specifier) @NAME)']
		] as const) {
			const of = (name: string) => routed([`${claim} @declaration.parameter`, capture.replace('NAME', name)].join('\n'));
			const canonical = await of('mutable');
			expect(canonical?.find((r) => r.name === 'mutable'), claim).toMatchObject({ name: 'mutable', modifier: true });
			expect(await of('mut'), claim).toEqual(canonical);
		}
	});

	it('gives a capture on a supertype only the paths of forms that hold what it selects', async () => {
		const model = new Map(
			[
				...FLAGGED_MODEL.values(),
				node('binding', [], { modelType: 'supertype' }),
				node('binding_data', [slot('value', ['identifier'])], { variantOf: 'binding' }),
				node('binding_flag', [slot('pattern', ['identifier'])], { variantOf: 'binding' })
			].map((n) => [n.kind, n])
		);
		const both = declaredVocabulary({ 'declaration.parameter': { mutable: true }, 'declaration.variable': { mutable: false } });
		const bindings = await readBindings(['(binding_flag) @declaration.parameter', '(binding_data) @declaration.variable', '(binding value: (_) @mutable)'].join('\n'));
		const routes = resolveRoutes({ grammar: 'g', bindings: resolveModifiers(canonicalFacts(bindings, both, model), both, model), model, textTokens: new Set(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY });
		const data = routes.slots.get('binding_data')?.find((r) => r.name === 'mutable');
		expect(data).toMatchObject({ route: 'slot', name: 'mutable' });
		expect(data).not.toHaveProperty('modifier');
	});

	it('routes a modifier spelled by its synonym as the canonical modifier through a wildcard claim', async () => {
		const model = new Map([...FLAGGED_MODEL.values(), node('holder', [slot('item', ['param'])])].map((n) => [n.kind, n]));
		const synonymous: Vocabulary = { ...VOCABULARY, synonyms: { levels: new Map(), modifiers: new Map([['mutable', ['mut']]]) } };
		const of = async (name: string) =>
			resolveRoutes({
				grammar: 'g',
				bindings: resolveModifiers(canonicalFacts(await readBindings(['(holder item: (_) @declaration.parameter)', `(param (mutable_specifier) @${name})`].join('\n')), synonymous, model), synonymous, model),
				model,
				textTokens: new Set(),
				layoutSlots: [], vocabulary: EMPTY_VOCABULARY
			}).slots.get('param');
		const canonical = await of('mutable');
		expect(canonical?.find((r) => r.name === 'mutable')).toMatchObject({ name: 'mutable', modifier: true });
		expect(await of('mut')).toEqual(canonical);
	});

	it("resolves a capture on a supertype's claim against the paths its forms' claims refine it to", async () => {
		const model = new Map(
			[
				...FLAGGED_MODEL.values(),
				node('binding', [], { modelType: 'supertype' }),
				node('binding_plain', [slot('pattern', ['identifier']), slot('mutable_specifier', ['mutable_specifier'], { required: false })], { variantOf: 'binding' })
			].map((n) => [n.kind, n])
		);
		const refined: Vocabulary = {
			...declaredVocabulary({ 'declaration.parameter': {}, 'declaration.parameter.special': { mutable: true } }),
			synonyms: { levels: new Map(), modifiers: new Map([['mutable', ['mut']]]) }
		};
		const of = async (name: string) =>
			resolveRoutes({
				grammar: 'g',
				bindings: resolveModifiers(
					canonicalFacts(await readBindings([`(binding (mutable_specifier) @${name}) @declaration.parameter`, '(binding_plain) @declaration.parameter.special'].join('\n')), refined, model),
					refined,
					model
				),
				model,
				textTokens: new Set(),
				layoutSlots: [], vocabulary: EMPTY_VOCABULARY
			}).slots.get('binding_plain');
		const canonical = await of('mutable');
		expect(canonical?.find((r) => r.name === 'mutable')).toMatchObject({ name: 'mutable', modifier: true });
		expect(await of('mut')).toEqual(canonical);
	});

	it('resolves an anchored capture against the paths whose claims guarantee its anchor', async () => {
		const model = new Map(
			[
				...FLAGGED_MODEL.values(),
				node('outer', [slot('parts', ['part'], { multiple: true })]),
				node('part', [slot('static', [], { required: false, storage: 'boolean', terminals: ['static'] }), slot('name', ['identifier'])])
			].map((n) => [n.kind, n])
		);
		const anchored: Vocabulary = {
			...declaredVocabulary({ 'expression.container': { shared: false }, 'declaration.function': { shared: true } }),
			synonyms: { levels: new Map(), modifiers: new Map([['shared', ['static']]]) }
		};
		const of = async (name: string) =>
			resolveRoutes({
				grammar: 'g',
				bindings: resolveModifiers(
					canonicalFacts(
						await readBindings(['(outer) @expression.container', '(outer . parts: (part) .) @declaration.function', `(outer . parts: (part "static" @${name}) .)`].join('\n')),
						anchored,
						model
					),
					anchored,
					model
				),
				model,
				textTokens: new Set(),
				layoutSlots: [], vocabulary: EMPTY_VOCABULARY
			}).readEntries.get('outer');
		const canonical = await of('shared');
		const routesAt = (path: string) => canonical?.find((entry) => entry.vocab === path)?.slots.filter((r) => r.name === 'shared');
		expect(routesAt('declaration.function')).toMatchObject([{ route: 'presence', name: 'shared', modifier: true }]);
		expect(routesAt('expression.container')).toEqual([]);
		expect(await of('static')).toEqual(canonical);
	});

	it("reads a capture's word only at the forms that can take it, so a sibling form's slot does not refuse it", async () => {
		const model = new Map(
			[
				...FLAGGED_MODEL.values(),
				node('binding', [], { modelType: 'supertype' }),
				node('binding_flag', [slot('pattern', ['identifier']), slot('mutable_specifier', ['mutable_specifier'], { required: false })], { variantOf: 'binding' }),
				node('binding_data', [slot('value', ['identifier'])], { variantOf: 'binding' })
			].map((n) => [n.kind, n])
		);
		const disjoint: Vocabulary = {
			...declaredVocabulary({ 'declaration.parameter': { mutable: true }, 'declaration.variable': { mut: false } }),
			synonyms: { levels: new Map(), modifiers: new Map([['mutable', ['mut']]]) }
		};
		const of = async (name: string) =>
			resolveRoutes({
				grammar: 'g',
				bindings: resolveModifiers(
					canonicalFacts(await readBindings(['(binding_flag) @declaration.parameter', '(binding_data) @declaration.variable', `(binding (mutable_specifier) @${name})`].join('\n')), disjoint, model),
					disjoint,
					model
				),
				model,
				textTokens: new Set(),
				layoutSlots: [], vocabulary: EMPTY_VOCABULARY
			}).slots;
		const canonical = await of('mutable');
		expect(canonical.get('binding_flag')?.find((r) => r.name === 'mutable')).toMatchObject({ name: 'mutable', modifier: true });
		expect(await of('mut')).toEqual(canonical);
	});

	it("reads a claim's own deep capture only where the claim attaches it, not at another claim of the kind", async () => {
		const model = new Map(
			[
				...FLAGGED_MODEL.values(),
				node('holder', [slot('item', ['outer'])]),
				node('outer', [slot('parts', ['part'])]),
				node('part', [slot('static', [], { required: false, storage: 'boolean', terminals: ['static'] }), slot('name', ['identifier'])])
			].map((n) => [n.kind, n])
		);
		const scoped: Vocabulary = {
			...declaredVocabulary({ 'declaration.function': { shared: true }, 'declaration.parameter': { static: false } }),
			synonyms: { levels: new Map(), modifiers: new Map([['shared', ['static']]]) }
		};
		const of = async (name: string) =>
			resolveRoutes({
				grammar: 'g',
				bindings: resolveModifiers(
					canonicalFacts(await readBindings([`(outer parts: (part "static" @${name})) @declaration.function`, '(holder item: (outer) @declaration.parameter)'].join('\n')), scoped, model),
					scoped,
					model
				),
				model,
				textTokens: new Set(),
				layoutSlots: [], vocabulary: EMPTY_VOCABULARY
			}).readEntries.get('outer');
		const canonical = await of('shared');
		expect(canonical?.find((entry) => entry.vocab === 'declaration.function')?.slots.filter((r) => r.name === 'shared')).toMatchObject([{ route: 'presence', modifier: true }]);
		expect(await of('static')).toEqual(canonical);
	});

	it('reads a rename that spells a modifier where it attaches only there, since a modifier capture renames no slot', async () => {
		const model = new Map(
			[
				...FLAGGED_MODEL.values(),
				node('holder', [slot('item', ['entry'])]),
				node('entry', [slot('storage_class', ['storage_class'], { required: false }), slot('name', ['identifier'])]),
				node('storage_class', [], { modelType: 'keyword', unit: true, text: 'static' })
			].map((n) => [n.kind, n])
		);
		const scoped: Vocabulary = {
			...declaredVocabulary({ 'declaration.method': { static: true }, 'declaration.parameter': { shared: false } }),
			synonyms: { levels: new Map(), modifiers: new Map([['static', ['shared']]]) }
		};
		const of = async (name: string) =>
			resolveRoutes({
				grammar: 'g',
				bindings: resolveModifiers(
					canonicalFacts(await readBindings([`(entry (storage_class) @${name}) @declaration.method`, '(holder item: (entry) @declaration.parameter)'].join('\n')), scoped, model),
					scoped,
					model
				),
				model,
				textTokens: new Set(),
				layoutSlots: [], vocabulary: EMPTY_VOCABULARY
			}).readEntries.get('entry');
		const canonical = await of('static');
		expect(canonical?.find((entry) => entry.vocab === 'declaration.method')?.slots.filter((r) => r.name === 'static')).toMatchObject([{ modifier: true }]);
		expect(await of('shared')).toEqual(canonical);
	});

	it("keeps a second capture on a node pointed at the first capture's canonical name", async () => {
		const model = new Map(
			[...FLAGGED_MODEL.values(), node('holder', [slot('item', ['entry'])]), node('entry', [slot('value', ['identifier'])])].map((n) => [n.kind, n])
		);
		const dual: Vocabulary = {
			...declaredVocabulary({ 'declaration.parameter': { default: false, optional: true }, 'declaration.method': { default: true } }),
			synonyms: { levels: new Map(), modifiers: new Map([['default', ['provided']]]) }
		};
		const of = async (name: string) =>
			resolveRoutes({
				grammar: 'g',
				bindings: resolveModifiers(
					canonicalFacts(await readBindings([`(entry value: (identifier) @${name} @optional) @declaration.parameter`, '(holder item: (entry) @declaration.method)'].join('\n')), dual, model),
					dual,
					model
				),
				model,
				textTokens: new Set(),
				layoutSlots: [], vocabulary: EMPTY_VOCABULARY
			}).readEntries.get('entry');
		const canonical = await of('default');
		const optional = canonical?.find((entry) => entry.vocab === 'declaration.parameter')?.slots.find((r) => r.name === 'optional');
		expect(optional).toMatchObject({ route: 'kind', path: [{ owner: 'entry', slot: 'value' }] });
		expect(await of('provided')).toEqual(canonical);
	});

	it('refuses a capture whose word is a slot at one path its owner is claimed under and a modifier synonym at another', async () => {
		const synonymous: Vocabulary = {
			...declaredVocabulary({ 'declaration.parameter': { mutable: true }, 'declaration.variable': { mut: false } }),
			synonyms: { levels: new Map(), modifiers: new Map([['mutable', ['mut']]]) }
		};
		const bindings = await readBindings(['(param) @declaration.parameter', '((param) @declaration.variable (#eq? @declaration.variable "x"))', '(param (mutable_specifier) @mut)'].join('\n'));
		expect(() => canonicalFacts(bindings, synonymous, FLAGGED_MODEL)).toThrow(/param's capture @mut is a slot at declaration\.variable and spells the modifier mutable at declaration\.parameter/);
	});

	it('marks a modifier a variant form spells, captured as a node no slot of the form holds', async () => {
		const slots = await slotsOf(['(ref_expr) @expression.reference', '(ref_expr_mut (mutable_specifier) @exclusive)'].join('\n'), 'ref_expr_mut');
		expect(slots?.find((r) => r.name === 'exclusive')).toEqual({ route: 'kind', name: 'exclusive', kind: 'mutable_specifier', path: undefined, modifier: true, spelled: true });
	});

	it('marks a slot whose name is a modifier of the claimed path, though no capture names it', async () => {
		const slots = await slotsOf('(def) @declaration.function', 'def');
		expect(slots?.find((r) => r.name === 'async')).toMatchObject({ route: 'slot', name: 'async', modifier: true });
		expect(slots?.find((r) => r.name === 'name')).not.toHaveProperty('modifier');
	});

	it('refuses a node modifier no slot holds on an owner that is no variant form', async () => {
		await expect(slotsOf(['(fn_item) @declaration.function', '(fn_item (mutable_specifier) @async)'].join('\n'), 'fn_item')).rejects.toThrow(/fn_item's modifier @async.*mutable_specifier/);
	});

	it('refuses a modifier captured on a slot that holds more than one token', async () => {
		await expect(slotsOf(['(static_item) @declaration.variable', '(static_item ref: _ @byReference)'].join('\n'), 'static_item')).rejects.toThrow(/static_item.*byReference.*ref.*ref, mut/);
	});

	it('refuses a modifier captured on a field the model does not have, naming the kind, the modifier and the field', async () => {
		await expect(slotsOf(['(method) @declaration.method', '(method typo: _ @generator)'].join('\n'), 'method')).rejects.toThrow(/method's modifier @generator.*typo/);
	});

	it('names a pin by the slot holding its grammar slot, never by a modifier captured in that grammar slot', async () => {
		const routes = resolveRoutes(
			await flagged(['(method) @declaration.method', '(method accessor_kind: "*" @generator)', '(method accessor_kind: "get") @declaration.method.getter'].join('\n'))
		);
		expect(routes.readEntries.get('method')?.find((e) => e.vocab === 'declaration.method.getter')?.pins).toEqual([{ name: 'accessorKind', slot: 'accessor_kind', text: 'get' }]);
	});

	it('keeps a capture that is data on its path a slot that names its grammar slot', async () => {
		expect((await slotsOf(['(method) @declaration.method', '(method name: (_) @label)'].join('\n'), 'method'))?.find((r) => r.name === 'label')).toMatchObject({ route: 'slot', name: 'label' });
	});

	it('refuses a name that is a modifier on one claimed path and data on another', async () => {
		const input = async () => resolveModifiers(await readBindings(['(param) @declaration.parameter', '(param) @statement.loop.for_each', '(param (mutable_specifier) @async)'].join('\n')), declaredVocabulary({ 'declaration.parameter': { async: false }, 'statement.loop.for_each': { async: true } }), FLAGGED_MODEL);
		await expect(input()).rejects.toThrow(/async.*modifier.*data|one name/);
	});
});

describe('derive', () => {
	it('keeps a nested repeated capture required even when its list wrapper is absent', async () => {
		const d = derive([
			await grammar('(fn_item (params_x (params_elements item: (_)* @parameters)?)) @declaration.function')
		]);
		expect(d.slots.get('declaration.function')?.get('parameters')).toMatchObject({
			multiple: true,
			scalar: false,
			optional: false
		});
	});

	it('keeps a nested singleton capture optional', async () => {
		const d = derive([
			await grammar('(fn_item (params_x (params_elements . (attr_param) @first))) @declaration.function')
		]);
		expect(d.slots.get('declaration.function')?.get('first')).toMatchObject({
			multiple: false,
			scalar: true,
			optional: true
		});
	});

	it('keeps an optional single capture of a list wrapper optional', async () => {
		const d = derive([await grammar('(fn_item (params_x (params_elements) @parameters)?) @declaration.function')]);
		expect(d.slots.get('declaration.function')?.get('parameters')).toMatchObject({ multiple: true, optional: true });
	});

	it('does not infer a required capture from a repeated target slot alone', async () => {
		const d = derive([
			await grammar('(fn_item (params_x (params_elements item: (_) @parameters)?)) @declaration.function')
		]);
		expect(d.slots.get('declaration.function')?.get('parameters')).toMatchObject({ multiple: true, optional: true });
	});

	it('keeps a repeated slot optional if another claimed kind has no capture for it', async () => {
		const d = derive([
			await grammar(
				'(fn_item (params_x (params_elements item: (_)* @parameters)?)) @declaration.function\n(function_definition) @declaration.function'
			)
		]);
		expect(d.slots.get('declaration.function')?.get('parameters')).toMatchObject({ multiple: true, optional: true });
	});

	it('gives each path the slots of its own entries', async () => {
		const rows = ['(cmp (cmp_op) . (cmp_op)) @expression.binary.chain', '(cmp . (_) . (cmp_op operators: "<") .) @expression.binary.less', '(cmp . (_) . (cmp_op (_) @right) .)'];
		const d = derive([await grammar(rows.join('\n'))]);
		expect([...(d.slots.get('expression.binary.less')?.keys() ?? [])].sort()).toEqual(['left', 'right']);
		expect([...(d.slots.get('expression.binary.chain')?.keys() ?? [])].sort()).toEqual(['left', 'ops']);
	});

	it('types a modifier as an optional boolean slot of the claimed kind', async () => {
		const d = derive([await grammar('(function_definition) @declaration.function\n(function_definition name: (identifier) @name @private)')]);
		const flag = d.slots.get('declaration.function')?.get('private');
		expect([...(flag?.kinds ?? [])]).toEqual(['boolean']);
		expect(flag?.optional).toBe(true);
	});

	it("gives a supertype's path no slot of a form that its own claim names by another path", async () => {
		const d = derive([
			await grammar(['(_struct) @declaration.struct', '(struct_tuple) @declaration.struct.tuple'].join('\n'))
		]);
		expect([...(d.slots.get('declaration.struct')?.keys() ?? [])]).toEqual(['name']);
		expect(d.slots.get('declaration.struct')?.get('name')?.optional).toBe(false);
		expect([...(d.slots.get('declaration.struct.tuple')?.keys() ?? [])].sort()).toEqual(['fields', 'name']);
	});

	it('types a slot optional unless every kind the path is read from carries it', async () => {
		const d = derive([await grammar('(_struct) @declaration.struct')]);
		expect(d.slots.get('declaration.struct')?.get('fields')?.optional).toBe(true);
		expect(d.slots.get('declaration.struct')?.get('name')?.optional).toBe(false);
	});

	it('types a slot by the kind the parser shows, never by a name with its underscores stripped', async () => {
		const d = derive([
			await grammar(
				['(plain_text) @literal.string.plain', '(text_fragment) @literal.string.text', '(plain_holder) @statement.plain', '(shown_holder) @statement.shown'].join('\n')
			)
		]);
		expect([...(d.slots.get('statement.shown')?.get('text')?.kinds ?? [])]).toEqual(['literal.string.text']);
		expect([...(d.slots.get('statement.plain')?.get('text')?.kinds ?? [])]).toEqual(['<g:_plain_text>']);
	});
});

describe('a claim on an anonymous token', () => {
	it('reads the fixed-text node the token is, and reports a claim that names no kind the model has', async () => {
		const input = await grammar(['"self" @identifier.receiver', '"nothing" @identifier', '(missing_kind) @declaration'].join('\n'));
		const routes = resolveRoutes(input);
		expect(routes.readEntries.get('self_kw')?.map((entry) => entry.vocab)).toEqual(['identifier.receiver']);
		expect(routes.unplaced.map((claim) => [claim.kind, claim.token, claim.vocab])).toEqual([
			[null, 'nothing', 'identifier'],
			['missing_kind', undefined, 'declaration']
		]);
	});

	it('reads a quoted token among the anonymous kinds only, as a query matches it: a named kind of the same text takes no part', async () => {
		const input = await grammar('"self" @identifier.receiver');
		const model = new Map([...input.model, ['self_label', node('self_label', [], { modelType: 'keyword', unit: true, text: 'self' })]]);
		const routes = resolveRoutes({ ...input, model });
		expect(routes.readEntries.get('self_kw')?.map((entry) => entry.vocab)).toEqual(['identifier.receiver']);
		expect(routes.readEntries.get('self_label')).toBeUndefined();
		expect(routes.unplaced).toEqual([]);
	});
});

describe('unreadClaims', () => {
	const PLACED = '(outer_item (inner_item (value)) @declaration.function.public)';
	const model = new Map([node('outer_item', [slot('content', ['inner_item'])]), node('inner_item', [slot('value', ['value'], { required: false })]), node('value')].map((n) => [n.kind, n]));
	const unreadIn = async (text: string) => {
		const routes = resolveRoutes({ ...(await grammar(text)), model });
		return unreadClaims(routes).map(({ kind, claim }) => [kind, claim.vocab, claim.within, claim.line]);
	};

	it('are the claims told by their place and their own node alone, which no read passes on, each with its line', async () => {
		expect(await unreadIn(`(inner_item) @declaration.function\n${PLACED}`)).toEqual([['inner_item', 'declaration.function.public', ['outer_item'], 2]]);
	});

	it('leave out a claim an item of its container tells, and one that stands on its own', async () => {
		expect(await unreadIn('((outer_item (value) @_v (inner_item) @declaration.function.public) (#eq? @_v "x"))\n(inner_item (value)) @declaration.function')).toEqual([]);
	});
});

describe('unreadTokens', () => {
	const fixed = (kind: string, text: string) => node(kind, [], { modelType: 'keyword', unit: true, text });
	const words = ['public', 'private', 'static', 'transient'];
	const model = new Map(
		[
			node('constant', [slot('modifiers', ['modifiers'], { required: false }), slot('type', ['type_name'], { required: false, terminals: ['int'] })]),
			node('record', [slot('modifiers', ['modifiers'], { required: false }), slot('name', ['type_name'])]),
			node('modifiers', [slot('elements', ['annotation', 'native_modifier'], { multiple: true, terminals: words })]),
			node('flagged', [slot('sign', [], { required: false, terminals: ['+', '-'] }), slot('name', ['type_name'])]),
			node('annotation', [slot('name', ['type_name'])]),
			fixed('native_modifier', 'native'),
			node('type_name')
		].map((n) => [n.kind, n])
	);
	const inputOf = async (claims: readonly string[]) => ({ ...(await grammar(claims.join('\n'))), model });
	const unreadIn = async (...claims: readonly string[]) => {
		const input = await inputOf(claims);
		return unreadTokens(input, resolveRoutes(input)).flatMap(({ kind, path, at, tokens, routed }) => (routed ? [] : [[kind, path, at.map((step) => step.slot).join('.'), tokens]])).sort(([, a], [, b]) => String(a).localeCompare(String(b)));
	};
	const CONSTANT = ['(constant) @declaration.constant', '(constant type: (_) @type)', '(constant (modifiers (annotation) @attributes))'];

	it('are the keywords of a slot that also holds content, where no capture, flag, test or @dropped tells them', async () => {
		expect(await unreadIn(...CONSTANT)).toEqual([['constant', 'declaration.constant', 'modifiers.elements', ['native', 'private', 'public', 'static', 'transient']]]);
		expect(await unreadIn(...CONSTANT, '(constant (modifiers "transient" @transient))', '(constant (modifiers "static" @dropped))')).toEqual([
			['constant', 'declaration.constant', 'modifiers.elements', ['native', 'private', 'public']]
		]);
	});

	it('are told for a slot of the claimed node that a route takes whole too, since an arm may leave that route out', async () => {
		const input = await inputOf(['(constant) @declaration.constant', '(constant modifiers: (_) @modifiers)']);
		expect(unreadTokens(input, resolveRoutes(input)).map(({ at, tokens, routed }) => [at.map((step) => step.slot), tokens, routed])).toEqual([[['type'], ['int'], true]]);
	});

	it('are none in a slot of one value whose kind the claim tests', async () => {
		expect((await unreadIn(...CONSTANT, '((constant type: (type_name)) @declaration.constant.public)')).filter(([, path, at]) => path === 'declaration.constant.public' && at === 'type')).toEqual([]);
	});

	it('leave out what the claim tests, and what a claim that adds only that test reads in its place', async () => {
		expect(await unreadIn(...CONSTANT, '((constant (modifiers "public")) @declaration.constant.public)')).toEqual([
			['constant', 'declaration.constant', 'modifiers.elements', ['native', 'private', 'static', 'transient']],
			['constant', 'declaration.constant.public', 'modifiers.elements', ['native', 'private', 'static', 'transient']]
		]);
	});

	it('count a keyword dropped on one kind as unread on another', async () => {
		const claims = [...CONSTANT, '(record) @declaration.type.class.record', '(record (modifiers (annotation) @attributes))', '(record (modifiers "static" @dropped))'];
		expect((await unreadIn(...claims)).map(([kind, , , tokens]) => [kind, (tokens as readonly string[]).includes('static')])).toEqual([
			['constant', true],
			['record', false]
		]);
	});

	it('are none in a slot that holds keywords alone, which is an option or a flag', async () => {
		expect(await unreadIn('(flagged) @declaration.variable', '(flagged name: (_) @name)')).toEqual([]);
	});
});

describe('a capture on a list kind', () => {
	const model = new Map(
		[
			node('source_file', [slot('statement', ['package_clause', 'identifier'], { multiple: true })], { modelType: 'list', elementKinds: ['package_clause', 'identifier'] }),
			node('package_clause', [slot('name', ['identifier'])]),
			node('identifier')
		].map((n) => [n.kind, n])
	);
	const routesIn = async (...claims: readonly string[]) => {
		const input = { ...(await grammar(['(source_file) @file', ...claims].join('\n'))), model };
		return (resolveRoutes(input).slots.get('source_file') ?? []).map((route) => route.name);
	};

	it('names the list\'s items', async () => {
		expect(await routesIn('(source_file statement: (_) @statements)')).toEqual(['statements']);
	});

	it('is refused, with the claim\'s line, where it names a slot of one item', async () => {
		await expect(routesIn('(source_file . (package_clause name: (_) @package))')).rejects.toThrow(
			"bindings: source_file's capture @package reaches no slot of its path: source_file (claimed at bindings.scm line 1) is a list, which reads its items and its separator alone; capture a grammar slot a route reads, or mark it @dropped"
		);
	});

	it('is refused where it names the items a second time', async () => {
		await expect(routesIn('(source_file statement: (_) @statements)', '(source_file (package_clause) @package)')).rejects.toThrow(/capture @(package|statements) reaches no slot of its path/);
	});
});

describe('uncapturedKinds', () => {
	const fixed = (kind: string) => node(kind, [], { modelType: 'keyword', text: kind });
	const model = new Map(
		[
			node('define', [slot('left', ['names'])]),
			node('names', [slot('name', ['_operand'], { multiple: true })]),
			node('_operand', [], { modelType: 'supertype', subtypes: ['identifier', 'iota', 'call'] }),
			node('identifier'),
			fixed('iota'),
			node('call', [slot('callee', ['identifier'])]),
			node('single', [slot('part', ['identifier', 'call'])]),
			node('marked', [slot('parts', ['parts'])]),
			node('parts', [slot('part', ['identifier', 'call'], { multiple: true, terminals: ['static'] })]),
			node('requires', [slot('modifier', ['requires_modifier'], { required: false }), slot('name', ['identifier'])]),
			node('requires_modifier', [], { modelType: 'enum', enumMembers: [{ kind: 'static_keyword', text: 'static' }, { kind: 'open_keyword', text: 'open' }] }),
			node('method', [slot('body', ['filled', 'blank'])]),
			node('filled', [slot('statements', ['call', 'identifier'], { multiple: true })]),
			node('blank', [slot('newline', ['line_end'])]),
			node('line_end', [], { layout: true })
		].map((n) => [n.kind, n])
	);
	const uncapturedIn = async (text: string) => {
		const input = { ...(await grammar(text)), model };
		return uncapturedKinds(input, resolveRoutes(input)).map(({ entry, names, holder, slot: held, kinds }) => [entry.vocab, entry.claim.line, names, holder, held, kinds]);
	};

	it('are the kinds a captured slot also holds, below the claimed node, with the claim\'s line', async () => {
		expect(await uncapturedIn('(call) @expression.call\n(define) @declaration.variable\n(define left: (names name: (identifier) @names))')).toEqual([
			['declaration.variable', 2, ['names'], 'names', 'name', ['call', 'iota']]
		]);
	});

	it('are the kinds a slot of the claimed node itself also holds', async () => {
		expect(await uncapturedIn('(single) @declaration.variable\n(single (identifier) @name)')).toEqual([['declaration.variable', 1, ['name'], 'single', 'part', ['call']]]);
	});

	it('are not excused by a token dropped in the same slot', async () => {
		expect(await uncapturedIn('(marked) @declaration.variable\n(marked (parts (identifier) @names))\n(marked (parts "static" @dropped))')).toEqual([['declaration.variable', 1, ['names'], 'parts', 'part', ['call']]]);
	});

	it('are none where the slot no capture names whole still reads the rest under its own name', async () => {
		const claims = '(single) @declaration.variable\n(single (call callee: (identifier) @name))';
		const input = { ...(await grammar(claims)), model };
		expect((resolveRoutes(input).slots.get('single') ?? []).map((route) => [route.name, route.path?.map((step) => step.owner)])).toEqual([['part', ['single']], ['name', ['single', 'call']]]);
		expect(await uncapturedIn(claims)).toEqual([]);
	});

	it('are none where the capture takes any kind, or other captures take the rest', async () => {
		expect(await uncapturedIn('(define) @declaration.variable\n(define left: (names name: (_) @names))')).toEqual([]);
		expect(await uncapturedIn('(define) @declaration.variable\n(define left: (names name: (identifier) @names))\n(define left: (names name: (iota) @names))\n(define left: (names name: (call) @names))')).toEqual([]);
	});

	it('are none where the rest is marked @dropped, or barred by the claim', async () => {
		expect(await uncapturedIn('(single) @declaration.variable\n(single part: (identifier) @name)\n(single part: (call) @dropped)')).toEqual([]);
		expect(await uncapturedIn('((single _ @name) @declaration.variable (#not-kind-eq? @name "call"))')).toEqual([]);
	});

	it('are none where the claim tests the kind its slot holds', async () => {
		expect(await uncapturedIn('(single part: (identifier) @name) @declaration.variable\n(single part: (call) @callee) @declaration.variable.private')).toEqual([]);
	});

	it('are none where another capture takes the whole node above', async () => {
		expect(await uncapturedIn('(method) @declaration.function\n(method body: (filled statements: (_) @statements))\n(method body: (filled . statements: (call callee: (identifier) @lead)))')).toEqual([]);
	});

	it('are none where the kind left out holds layout alone', async () => {
		expect(await uncapturedIn('(method) @declaration.function\n(method body: (filled statements: (_) @statements))')).toEqual([]);
	});

	it('are none where the captured tokens are all a kind can be spelled as, marked as modifiers or not', async () => {
		const claims = '(requires) @clause.module.requires\n(requires modifier: (requires_modifier "static" @static))\n(requires modifier: (requires_modifier "open" @open))';
		expect(await uncapturedIn(claims)).toEqual([]);
		const input = { ...(await grammar(claims)), model };
		const marked = { ...input, bindings: resolveModifiers(input.bindings, modifierVocabulary('static', 'open'), model) };
		const routes = resolveRoutes(marked);
		expect((routes.slots.get('requires') ?? []).filter((route) => route.modifier === true).map((route) => route.route)).toEqual(['kind', 'kind']);
		expect(uncapturedKinds(marked, routes)).toEqual([]);
	});
});

describe('a list\'s trailing separator', () => {
	const FLAGGED = modifierVocabulary('trailingComma');
	const slotsOf = async (bindings: string, kind: string) => {
		const input = await grammar(bindings);
		return resolveRoutes({ ...input, bindings: resolveModifiers(input.bindings, FLAGGED, input.model) }).slots.get(kind) ?? [];
	};

	it('reads as the list\'s Trailing bit, and by two items or more where one item always spells it', async () => {
		expect((await slotsOf('(call_items "," @trailingComma .) @expression.call.arguments', 'call_items')).find((m) => m.name === 'trailingComma')).toEqual({
			route: 'delimiter',
			name: 'trailingComma',
			delimiter: 2,
			path: undefined,
			modifier: true
		});
		expect((await slotsOf('(tuple_items "," @trailingComma .) @expression.tuple', 'tuple_items')).find((m) => m.name === 'trailingComma')).toEqual({
			route: 'delimiter',
			name: 'trailingComma',
			delimiter: 2,
			items: { owner: 'tuple_items', slot: 'item' },
			path: undefined,
			modifier: true
		});
	});

	it('reads one item of a kind the list writes alone without its separator as the modifier, beside two items or more', async () => {
		expect((await slotsOf('(lone_items "," @trailingComma .) @pattern.expression.collection.tuple', 'lone_items')).find((m) => m.name === 'trailingComma')).toEqual({
			route: 'delimiter',
			name: 'trailingComma',
			delimiter: 2,
			items: { owner: 'lone_items', slot: 'item' },
			singleElementNoTrailingKinds: ['rest'],
			path: undefined,
			modifier: true
		});
	});

	it('refuses an anchored token that is not the list\'s own optional separator, or that sits on no list', async () => {
		await expect(slotsOf('(call_items ";" @trailingComma .) @expression.call.arguments', 'call_items')).rejects.toThrow(/an anchored token names a list's own optional separator/);
		await expect(slotsOf('(fixed_items ";" @trailingComma .) @expression.block', 'fixed_items')).rejects.toThrow(/an anchored token names a list's own optional separator/);
		await expect(slotsOf('(function_definition "," @trailingComma .) @declaration.function', 'function_definition')).rejects.toThrow(/an anchored token names a list's own optional separator/);
		await expect(grammar('(call_items "," @trailingComma .) @expression.call.arguments').then(resolveRoutes)).rejects.toThrow("bindings: call_items's trailingComma reads a list's trailing separator, which is a modifier");
	});

	it("reads through a child list as that list's Trailing bit at the path to it, by two items where one item always spells it, and refuses as on the list itself", async () => {
		const held = async (bindings: string) => {
			const input = await grammar(bindings);
			const model = new Map([...input.model, ['call_stmt', node('call_stmt', [slot('args', ['call_items', 'tuple_items', 'fixed_items'], { required: false })])]]);
			return (resolveRoutes({ ...input, model, bindings: resolveModifiers(input.bindings, FLAGGED, model) }).slots.get('call_stmt') ?? []).find((m) => m.name === 'trailingComma');
		};
		const args = [{ owner: 'call_stmt', slot: 'args' }];
		expect(await held('(call_stmt) @statement.call\n(call_stmt (call_items "," @trailingComma .))')).toEqual({ route: 'delimiter', name: 'trailingComma', delimiter: 2, path: args, modifier: true });
		expect(await held('(call_stmt) @statement.call\n(call_stmt (tuple_items "," @trailingComma .))')).toEqual({
			route: 'delimiter',
			name: 'trailingComma',
			delimiter: 2,
			path: args,
			items: { owner: 'tuple_items', slot: 'item' },
			modifier: true
		});
		await expect(held('(call_stmt) @statement.call\n(call_stmt (call_items ";" @trailingComma .))')).rejects.toThrow(/an anchored token names a list's own optional separator/);
		await expect(held('(call_stmt) @statement.call\n(call_stmt (fixed_items ";" @trailingComma .))')).rejects.toThrow(/an anchored token names a list's own optional separator/);
	});

	it('refuses an anchored token the pattern does not capture', async () => {
		await expect(slotsOf('(call_items "," .) @expression.call.arguments', 'call_items')).rejects.toThrow(/anchor/);
	});

	it('stamps a claim on the list\'s own separator as separated, and leaves the list\'s other claims unstamped', async () => {
		const entries = resolveRoutes(await grammar('(call_items ",") @expression.tuple\n(call_items) @expression.call.arguments')).readEntries.get('call_items') ?? [];
		expect(entries.map((entry) => [entry.vocab, entry.separated])).toEqual(expect.arrayContaining([['expression.tuple', true], ['expression.call.arguments', undefined]]));
	});

	it('reads the modifier by two items or more on a list claimed by its own separator, though one item does not spell it', async () => {
		expect((await slotsOf('(call_items ",") @expression.tuple\n(call_items "," @trailingComma .)', 'call_items')).find((m) => m.name === 'trailingComma')).toMatchObject({
			route: 'delimiter',
			items: { owner: 'call_items', slot: 'item' }
		});
	});
});

describe('a claim on a kind its holder mounts', () => {
	const mounted = (slots: readonly string[]): Promise<GrammarInput> =>
		grammar(['(yielder) @expression.yield', '(delegate) @expression.yield.delegate', '(delegate operand: (_) @operand)'].join('\n')).then((input) => ({
			...input,
			model: new Map([
				...input.model,
				['yielder', node('yielder', slots.map((name) => slot(name, ['delegate', 'identifier'], { required: false, mounts: { delegate: { mount: 'delegate', call: 'child' } } })))],
				['delegate', node('delegate', [slot('operand', ['identifier'])])]
			])
		}));

	it("reads at its holder, by the holder's test of the grammar slot that holds it, its slots routed through that grammar slot", async () => {
		const routes = resolveRoutes(await mounted(['content']));
		expect(routes.readEntries.has('delegate')).toBe(false);
		const [delegate] = routes.readEntries.get('yielder') ?? [];
		expect(delegate).toMatchObject({ vocab: 'expression.yield.delegate', kind: 'yielder', children: [{ kinds: ['delegate'] }] });
		expect(delegate?.slots.map((route) => [route.name, route.path])).toEqual([['operand', [{ owner: 'yielder', slot: 'content' }, { owner: 'delegate', slot: 'operand' }]]]);
		expect(routes.claims.map((claim) => [claim.vocab, claim.refines, claim.mountedIn])).toEqual([
			['expression.yield', null, null],
			['expression.yield.delegate', 'expression.yield', 'yielder']
		]);
	});

	it('refuses where the holder mounts it in two slots, naming both', async () => {
		await expect(mounted(['first', 'second']).then(resolveRoutes)).rejects.toThrow('bindings: expression.yield.delegate reads delegate at its holder yielder, which mounts it in both first and second');
	});
});

describe('a selector no form of its owner holds', () => {
	it('stops codegen at a slot capture, naming the owner, the capture and the field', async () => {
		await expect(grammar('(binary missing: (_) @value) @expression.binary').then(resolveRoutes)).rejects.toThrow(/binary's @value captures the field missing, which no form of binary holds/);
	});

	describe('a field its form spells as one fixed word', () => {
		const spelling = async (bindings: string, declared: Readonly<Record<string, Readonly<Record<string, boolean>>>> = { 'expression.member': { object: false, property: false } }): Promise<GrammarInput> => {
			const input = await grammar(bindings);
			const model = new Map(input.model);
			model.set('qualified_x', node('qualified_x', [slot('object', ['identifier'])], { spelledFields: { field: 'super_x' } }));
			model.set('super_x', node('super_x', [], { modelType: 'keyword', unit: true, text: 'super' }));
			return { ...input, model, vocabulary: declaredVocabulary(declared) };
		};

		it('routes a capture on it as a member of that kind, spelled by the form', async () => {
			const routes = resolveRoutes(await spelling('(qualified_x) @expression.member\n(qualified_x field: (super_x) @property)'));
			expect(routes.slots.get('qualified_x')?.find((r) => r.name === 'property')).toEqual({ route: 'kind', name: 'property', kind: 'super_x', path: undefined, spelled: true, list: false });
		});

		it('derives the member as a required slot that holds the word, never as a flag', async () => {
			const input = await spelling('(qualified_x) @expression.member\n(qualified_x field: (super_x) @property)');
			expect(derive([input]).slots.get('expression.member')?.get('property')).toMatchObject({ kinds: new Set(['text:super']), optional: false, multiple: false, scalar: true });
		});

		it('routes nothing for it where the path the kind reads as does not declare the member', async () => {
			const routes = resolveRoutes(await spelling('(qualified_x) @expression.member\n(qualified_x field: (super_x) @property)', { 'expression.member': { object: false } }));
			expect(routes.slots.get('qualified_x')?.find((r) => r.name === 'property')).toBeUndefined();
		});

		it('refuses a capture naming a kind the form does not spell there', async () => {
			await expect(spelling('(qualified_x) @expression.member\n(qualified_x field: (identifier) @property)').then(resolveRoutes)).rejects.toThrow(/qualified_x's @property captures the field field, which no form of qualified_x holds/);
		});
	});

	it('stops codegen at a container selector', async () => {
		await expect(grammar('((wrapper missing: (_) @element) (#set! reason "reads as its element"))').then(resolveRoutes)).rejects.toThrow(/wrapper's container selects the field missing, which no form of wrapper holds/);
	});

	it('judges a container line by every kind it applies to: a line a copy holds is not refused at a base that does not', async () => {
		const input = await grammar('((wrapper missing: (_) @element) (#set! reason "reads as its element"))');
		const model = new Map(input.model);
		model.set('wrapper_copy', node('wrapper_copy', [slot('missing', ['identifier'])], { modelType: 'envelope' }));
		const [base] = input.bindings.containers;
		const copied = { ...input, model, bindings: { ...input.bindings, containers: [base!, { ...base!, kind: 'wrapper_copy' }] } };
		expect(resolveRoutes(copied).containers.get('wrapper_copy')).toMatchObject({ slot: 'missing' });
		expect(resolveRoutes(copied).containers.get('wrapper')).toMatchObject({ slot: 'inner' });
	});
});

describe('a claimed list that unwraps to its element', () => {
	const CONTAINER = '((call_items (_) @element) (#set! reason "one item without a separator reads as itself"))';

	it('unwraps to one value where the claim is its own separator, the one item it holds when the claim fails', async () => {
		const routes = resolveRoutes(await grammar(['(call_items ",") @expression.tuple', CONTAINER].join('\n')));
		expect(routes.containers.get('call_items')).toEqual({ slot: 'item', kinds: ['identifier'], terminals: [], list: false, refined: true });
	});

	it('refuses a claim that is not its own separator, since the list it unwraps to can hold more than one element', async () => {
		await expect(grammar(['((call_items (identifier) @first) @expression.tuple (#eq? @first "a"))', CONTAINER].join('\n')).then(resolveRoutes)).rejects.toThrow(
			/call_items is claimed and also unwraps to its elements, a list; only a list claimed by its own separator holds one element when the claim fails/
		);
	});
});

describe('a claim token', () => {
	const entriesOf = async (bindings: string, kind: string) => resolveRoutes(await grammar(bindings)).readEntries.get(kind) ?? [];

	it('pins the slot that holds it, or is the kind\'s own text', async () => {
		expect((await entriesOf('(binary "+") @expression.binary.add', 'binary')).map((entry) => entry.pins)).toEqual([[{ name: 'operator', slot: 'operator', text: '+' }]]);
		expect((await entriesOf('(true_keyword "true") @literal.boolean.true', 'true_keyword')).map((entry) => entry.pins)).toEqual([[]]);
	});

	it('stops codegen when no slot holds it and the kind\'s own text does not spell it', async () => {
		await expect(entriesOf('(binary "*") @expression.binary.multiply', 'binary')).rejects.toThrow('bindings: binary\'s claim as expression.binary.multiply tests "*", which no slot of binary holds and its own text does not spell');
	});
});

describe("a kind a deep slot's path enters stays in the holder's other grammar slots", () => {
	const ENTERED_MODEL = new Map(
		[
			node("pair", [slot("left", ["wrap"]), slot("right", ["wrap"])]),
			node("wrap", [slot("inner", ["identifier"])]),
			node("identifier")
		].map((n) => [n.kind, n])
	);
	const entered = async (bindings: string): Promise<GrammarInput> => ({
		grammar: "g",
		bindings: await readBindings(bindings),
		model: ENTERED_MODEL,
		textTokens: new Set(),
		layoutSlots: [],
		vocabulary: EMPTY_VOCABULARY
	});

	it("excludes the entered kind only from the slot the path enters it through, by field", async () => {
		const slots = resolveRoutes(await entered("(pair left: (wrap (identifier) @name) right: (_) @value) @declaration.function")).slots.get("pair") ?? [];
		expect(slots.find((m) => m.name === "value")).toEqual({ route: "slot", name: "value", slot: slot("right", ["wrap"]), path: [{ owner: "pair", slot: "right" }] });
		expect(slots.find((m) => m.name === "name")?.path).toEqual([
			{ owner: "pair", slot: "left" },
			{ owner: "wrap", slot: "inner" }
		]);
	});

	it("excludes the entered kind only from the slot the path enters it through, unfielded", async () => {
		const slots = resolveRoutes(await entered("(pair (wrap (identifier) @name) right: (_) @value) @declaration.function")).slots.get("pair") ?? [];
		expect(slots.find((m) => m.name === "value")).toEqual({ route: "slot", name: "value", slot: slot("right", ["wrap"]), path: [{ owner: "pair", slot: "right" }] });
		expect(slots.find((m) => m.name === "name")?.path).toEqual([
			{ owner: "pair", slot: "left" },
			{ owner: "wrap", slot: "inner" }
		]);
	});
});

describe('a slot keeps an arm a capture on it names whole, while a deeper route enters that arm', () => {
	const model = new Map(
		[node('call', [slot('callee', ['identifier', 'member'])]), node('member', [slot('object', ['identifier']), slot('arguments', ['type_arguments'])]), node('identifier'), node('type_arguments')].map((n) => [n.kind, n])
	);
	const routesOf = async (bindings: string) =>
		resolveRoutes({ grammar: 'g', bindings: await readBindings(bindings), model, textTokens: new Set(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY }).slots.get('call') ?? [];
	const claims = ['(call) @expression.call', '(call (identifier) @function)', '(call (member) @function)', '(call (member arguments: (_) @typeArguments))'];

	it('reads the arm in the slot it is captured from and the deeper member through it', async () => {
		const slots = await routesOf(claims.join('\n'));
		expect(slots.find((m) => m.name === 'function')).toEqual({ route: 'slot', name: 'function', slot: slot('callee', ['identifier', 'member']), path: [{ owner: 'call', slot: 'callee' }] });
		expect(slots.find((m) => m.name === 'typeArguments')?.path).toEqual([
			{ owner: 'call', slot: 'callee' },
			{ owner: 'member', slot: 'arguments' }
		]);
	});

	it('takes the arm out of the slot when no capture on it names the arm', async () => {
		const slots = await routesOf(claims.filter((claim) => !claim.includes('(member) @function')).join('\n'));
		expect(slots.find((m) => m.name === 'function')).toEqual(expect.objectContaining({ slot: slot('callee', ['identifier']), except: ['member'] }));
	});
});

describe('vocabularyDiagnostics', () => {
	const model = new Map([node('group', [slot('item', ['call'])]), node('call', [slot('function', ['identifier'])]), node('identifier')].map((n) => [n.kind, n]));
	const declared = (path: string, ...slots: readonly string[]) =>
		[path, { name: path, own: new Map(slots.map((name) => [name, { optional: false, modifier: false }])), parent: undefined, refines: undefined }] as const;
	const vocabulary: Vocabulary = {
		...EMPTY_VOCABULARY,
		kinds: new Map([declared('expression'), declared('expression.call', 'callee')]),
		synonyms: { levels: new Map([['expression', new Map([['call', ['invocation']]])]]), modifiers: new Map() },
		slots: (path) => vocabulary.kinds.get(path)?.own ?? new Map(),
		slotsOfEveryComposition: (path) => vocabulary.kinds.get(path)?.own ?? new Map(),
		emptyListsKeptApart: new Map(),
		composedAs: () => vocabulary
	};
	const diagnosticsOf = async (bindings: string, known: Vocabulary = vocabulary) =>
		vocabularyDiagnostics({
			grammar: 'g',
			bindings: resolveModifiers(canonicalFacts(await readBindings(bindings), known, model), known, model),
			model,
			textTokens: new Set(),
			layoutSlots: [],
			vocabulary: known
		}).map(({ code, severity, canProceed, message }) => ({ code, severity, canProceed, message }));

	it('refuses a claim on a path the vocabulary does not declare', async () => {
		expect(await diagnosticsOf('(call) @expression.nowhere')).toEqual([
			{ code: 'vocabulary-disagreement', severity: 'error', canProceed: false, message: 'expression.nowhere: claimed, but no vocabulary interface has this kind' }
		]);
	});

	it('leaves the slots a path does not declare to the claims that refine it, where the claim on it only names the kind', async () => {
		const undeclared = { code: 'vocabulary-disagreement', severity: 'warning', canProceed: true, message: 'expression.callee: routed, but its interface does not declare it' };
		expect(await diagnosticsOf('(call) @expression\n(call) @expression.call\n(call function: (_) @callee)')).toEqual([]);
		expect(await diagnosticsOf('(call) @expression\n((call) @expression.call (#eq? @expression.call "f()"))\n(call function: (_) @callee)')).toEqual([undeclared]);
		expect(await diagnosticsOf('(call) @expression\n(call function: (_) @callee)')).toEqual([undeclared]);
	});

	it('still warns on a slot of a claim that reads in one holder, beside a claim beneath it that holds everywhere', async () => {
		const member = new Map([...vocabulary.kinds, declared('expression.call.member', 'callee')]);
		const known: Vocabulary = { ...vocabulary, kinds: member, slots: (path) => member.get(path)?.own ?? new Map() };
		expect((await diagnosticsOf('(group item: (call function: (_) @typo) @expression.call)\n(call) @expression.call.member', known)).map(({ message }) => message)).toEqual([
			'expression.call.member.typo: routed, but its interface does not declare it',
			'expression.call.typo: routed, but its interface does not declare it'
		]);
	});

	it('takes a claim on an alias of a namespace, which gives no path, and refuses one on the namespace itself', async () => {
		const aliased = { ...vocabulary, namespaces: new Set(['expression.operation']), aliases: [{ name: 'Expression.Operator', path: 'expression.operator', targetName: 'Expression.Operation.Any', target: 'expression.operation', feature: undefined }] };
		expect(await diagnosticsOf('(call) @expression.operator', aliased)).toEqual([]);
		expect(await diagnosticsOf('(call) @expression.operator\n(call function: (_) @callee)', aliased)).toEqual([]);
		expect((await diagnosticsOf('(call) @expression.operation', aliased)).map(({ message }) => message)).toEqual(['expression.operation: claimed, but no vocabulary interface has this kind']);
	});

	it.each([
		['of some of its nodes', '((call) @expression.operator (#eq? @expression.operator "f()"))'],
		['without a slot', '(call !function) @expression.operator'],
		['in one holder', '(group item: (call) @expression.operator)']
	])('refuses a claim on an alias of a namespace %s, since it names the whole kind', async (_, claimed) => {
		const aliased = { ...vocabulary, namespaces: new Set(['expression.operation']), aliases: [{ name: 'Expression.Operator', path: 'expression.operator', targetName: 'Expression.Operation.Any', target: 'expression.operation', feature: undefined }] };
		expect(await diagnosticsOf(claimed, aliased)).toEqual([
			{
				code: 'vocabulary-disagreement',
				severity: 'error',
				canProceed: false,
				message: 'expression.operator: bindings.scm line 1 claims only some of the nodes of call as it, and an alias of a namespace names a whole kind; claim those beneath expression.operation'
			}
		]);
	});

	it('takes a claim spelled by a synonym as the path it resolves to', async () => {
		expect(await diagnosticsOf('(call function: (_) @callee) @expression.invocation')).toEqual([]);
	});

	it('only warns on a routed slot the path does not declare', async () => {
		expect(await diagnosticsOf('(call function: (_) @target) @expression.call')).toEqual([
			{ code: 'vocabulary-disagreement', severity: 'warning', canProceed: true, message: 'expression.call.target: routed, but its interface does not declare it' }
		]);
	});

	it('raises nothing for a declared path and slot', async () => {
		expect(await diagnosticsOf('(call function: (_) @callee) @expression.call')).toEqual([]);
	});
});

describe('the names of a path\'s forms', () => {
	const refusals = async (bindings: string, vocabulary: Vocabulary = EMPTY_VOCABULARY) => placeDiagnostics({ grammar: 'g', bindings: await readBindings(bindings), vocabulary }).map(({ code, canProceed, message }) => [code, canProceed, message]);
	const qualified = vocabularyWithDefault('identifier.qualified', { place: 'Path' });

	it('are taken on any of several kinds, with a default form or without one', async () => {
		expect(await refusals('(a) @identifier.qualified.Path\n(b) @identifier.qualified.TypePath\n(c) @identifier.qualified', qualified)).toEqual([]);
		expect(await refusals('(a) @expression.assignment.Statement\n(b) @expression.assignment')).toEqual([]);
		expect(await refusals('(a) @identifier.qualified.Path\n((a) @identifier.qualified.Path (#eq? @identifier.qualified.Path "x"))\n(b) @identifier.qualified', qualified)).toEqual([]);
	});

	it('are refused on the only kind of a path', async () => {
		expect(await refusals('(a) @identifier.qualified.Path', qualified)).toEqual([['place-alone', false, 'bindings.scm line 1: a names its form Path, and no other kind claims identifier.qualified; a name tells the kinds of one path apart']]);
	});

	it('are refused twice on one path', async () => {
		expect(await refusals('(a) @identifier.qualified.Path\n(b) @identifier.qualified.Path', qualified)).toEqual([['place-repeated', false, 'bindings.scm line 2: b names its form of identifier.qualified Path, which line 1 names a']]);
	});

	it("have to include the default form's, where several kinds claim a path that has one", async () => {
		expect(await refusals('(a) @identifier.qualified\n(b) @identifier.qualified.TypePath', qualified)).toEqual([
			['default-form-unclaimed', false, 'bindings.scm: a and b claim identifier.qualified, which builds its form Path on its own, and neither has that name; end the claim of one in .Path']
		]);
		expect(await refusals('(a) @identifier.qualified', qualified)).toEqual([]);
	});
});
