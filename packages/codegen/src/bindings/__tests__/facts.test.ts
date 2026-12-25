import { describe, expect, it } from 'vitest';
import { type BindingFacts, type BoundNaming, type ClaimFact, bindFacts, refineClaims } from '../index.ts';
import { boundNameAt } from '../../dsl/bind.ts';

const NO_NAMESPACES: ReadonlySet<string> = new Set();
const NO_NAMING: BoundNaming = { shortened: new Set(), subNamespaces: new Set() };

const claim = (vocab: string, kind: string | null, extra: Partial<ClaimFact> = {}): ClaimFact => ({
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

describe('bindFacts', () => {
	const facts: BindingFacts = {
		claims: [claim('declaration.function', 'function_item', { within: ['impl_item'] }), claim('expression', '_')],
		slots: [
			{ route: 'rename', owner: 'function_item', name: 'name', field: 'name', kind: 'identifier', after: { field: null, kind: 'fn', after: null, anchor: null }, anchor: null },
			{ route: 'presence', owner: 'function_item', name: 'isAsync', token: 'async', via: [{ field: null, kind: 'function_modifiers', after: null, anchor: null }] },
			{ route: 'nested', owner: 'function_item', name: 'body', parent: 'block', multiple: false, via: [{ field: null, kind: 'block', after: null, anchor: null }], field: null, kind: 'statement', after: null, anchor: null }
		],
		containers: [
			{
				kind: 'impl_item',
				element: { field: null, kind: 'function_item', after: null, anchor: null },
				captures: [{ name: 'attributes', token: null, multiple: true, field: null, kind: 'attribute_item', after: null, anchor: null }],
				dropped: [{ field: null, kind: 'line_comment', after: null, anchor: null }],
				reason: null,
				pattern: { line: 1, source: '(impl_item)' }
			}
		],
		templates: [{ vocabs: ['declaration.function'], target: 'function_item', template: '', holes: [], match: '^$' }],
		unclaimed: [{ kind: 'line_comment', reason: null }]
	};
	const bound = bindFacts(facts, (kind) => `bound_${kind}`, NO_NAMING);

	it('binds field selectors against their owning kinds through nested routes', () => {
		const step = (field: string, kind: string) => ({ field, kind, after: null, anchor: null });
		const fields: Record<string, Record<string, string>> = {
			function_item: { name: 'declaration_name', body: 'suite' },
			block: { name: 'block_name', value: 'expression' },
			impl_item: { name: 'implementation_name' }
		};
		const mapped = bindFacts(
			{
				...facts,
				slots: [
					{ route: 'rename', owner: 'function_item', name: 'name', ...step('name', 'identifier') },
					{
						route: 'nested',
						owner: 'function_item',
						name: 'body',
						parent: 'block',
						multiple: false,
						via: [step('body', 'block')],
						...step('value', 'identifier')
					}
				],
				claims: [
					claim('declaration.function', 'function_item', {
						within: ['impl_item'],
						field: 'name',
						fieldLiterals: { name: 'f' },
						predicates: [
							{
								operator: 'eq',
								capture: 'v',
								arguments: [{ text: 'x' }],
								subject: { up: 0, down: [step('body', 'block'), step('name', 'identifier')] }
							}
						]
					})
				]
			},
			(kind) => kind,
			NO_NAMING,
			(owner: string, field: string) => fields[owner]?.[field] ?? field
		);
		expect(mapped.slots).toEqual([
			{ route: 'rename', owner: 'function_item', name: 'name', ...step('declaration_name', 'identifier') },
			{
				route: 'nested',
				owner: 'function_item',
				name: 'body',
				parent: 'block',
				multiple: false,
				via: [step('suite', 'block')],
				...step('expression', 'identifier')
			}
		]);
		expect(mapped.claims[0]?.field).toBe('implementation_name');
		expect(mapped.claims[0]?.fieldLiterals).toEqual({ declaration_name: 'f' });
		expect(mapped.claims[0]?.predicates[0]?.subject).toEqual({
			up: 0,
			down: [step('suite', 'block'), step('block_name', 'identifier')]
		});
	});

	it('binds each step of a slot’s via against the kind that holds it, walking from the owner outward though via is nearest first', () => {
		const step = (field: string, kind: string) => ({ field, kind, after: null, anchor: null });
		const fields: Record<string, Record<string, string>> = {
			required_parameter: { pattern: 'name' },
			object_pattern: { elements: 'items' }
		};
		const via = [step('elements', 'pair_pattern'), step('pattern', 'object_pattern')];
		const mapped = bindFacts(
			{
				...facts,
				slots: [
					{ route: 'nested', owner: 'required_parameter', name: 'key', parent: 'pair_pattern', multiple: false, via, ...step('key', 'property_identifier') },
					{ route: 'presence', owner: 'required_parameter', name: 'shorthand', token: '...', via }
				]
			},
			(kind) => kind,
			NO_NAMING,
			(owner: string, field: string) => fields[owner]?.[field] ?? field
		);
		const bound = [step('items', 'pair_pattern'), step('name', 'object_pattern')];
		expect(mapped.slots.map((m) => ('via' in m ? m.via : undefined))).toEqual([bound, bound]);
	});

	it('names every claimed kind and placement by its bound kind, and leaves a wildcard claim as it is', () => {
		expect(bound.claims.map((c) => [c.kind, c.within])).toEqual([
			['bound_function_item', ['bound_impl_item']],
			['_', []]
		]);
	});

	it("names the kinds each claim's child tests and predicates read, and the steps to them, by their bound kinds", () => {
		const step = { field: null, kind: 'block', after: null, anchor: null };
		const [claimed] = bindFacts(
			{
				...facts,
				claims: [
					claim('declaration.function', 'function_item', {
						predicates: [{ operator: 'kind-eq', capture: 'r', arguments: [{ text: 'self' }], subject: { up: 0, down: [step] } }],
						children: [
							{ subject: { up: 0, down: [step] }, kinds: ['block'], captured: false },
							{ subject: { up: 0, down: [step] }, text: '+' }
						]
					})
				]
			},
			(kind) => `bound_${kind}`,
			NO_NAMING
		).claims;
		const boundStep = { ...step, kind: 'bound_block' };
		expect(claimed?.predicates).toEqual([{ operator: 'kind-eq', capture: 'r', arguments: [{ text: 'bound_self' }], subject: { up: 0, down: [boundStep] } }]);
		expect(claimed?.children).toEqual([
			{ subject: { up: 0, down: [boundStep] }, kinds: ['bound_block'], captured: false },
			{ subject: { up: 0, down: [boundStep] }, text: '+' }
		]);
	});

	it("names the kinds a claim's sibling order and its anchors' neighbours select by their bound kinds", () => {
		const op = { field: null, kind: 'cmp_op', after: null, anchor: null };
		const [claimed] = bindFacts(
			{
				...facts,
				claims: [
					claim('expression.binary.chain', 'cmp', {
						children: [{ subject: { up: 0, down: [] }, siblings: [{ selector: op, bare: true }, { selector: { ...op, adjacent: { previous: op } }, bare: true }] }]
					})
				]
			},
			(kind) => `bound_${kind}`,
			NO_NAMING
		).claims;
		const boundOp = { ...op, kind: 'bound_cmp_op' };
		expect(claimed?.children).toEqual([
			{ subject: { up: 0, down: [] }, siblings: [{ selector: boundOp, bare: true }, { selector: { ...boundOp, adjacent: { previous: boundOp } }, bare: true }] }
		]);
	});

	it("names each slot route's owner, path and selected kinds by their bound kinds", () => {
		expect(bound.slots).toEqual([
			{ route: 'rename', owner: 'bound_function_item', name: 'name', field: 'name', kind: 'bound_identifier', after: { field: null, kind: 'bound_fn', after: null, anchor: null }, anchor: null },
			{ route: 'presence', owner: 'bound_function_item', name: 'isAsync', token: 'async', via: [{ field: null, kind: 'bound_function_modifiers', after: null, anchor: null }] },
			{ route: 'nested', owner: 'bound_function_item', name: 'body', parent: 'bound_block', multiple: false, via: [{ field: null, kind: 'bound_block', after: null, anchor: null }], field: null, kind: 'bound_statement', after: null, anchor: null }
		]);
	});

	it('names each container, its element, its captures and its dropped slots by their bound kinds', () => {
		const [container] = bound.containers;
		expect(container?.kind).toBe('bound_impl_item');
		expect(container?.element.kind).toBe('bound_function_item');
		expect(container?.captures.map((c) => c.kind)).toEqual(['bound_attribute_item']);
		expect(container?.dropped.map((c) => c.kind)).toEqual(['bound_line_comment']);
		expect(bound.unclaimed).toEqual([{ kind: 'bound_line_comment', reason: null }]);
	});
});

const SAME = (kind: string): readonly string[] => [kind];
const UNMOUNTED = (): readonly string[] => [];

describe('refineClaims', () => {
	it('marks a claim that extends another claim of the same kind and placement as its refinement', () => {
		const [parent, child] = refineClaims(
			[claim('expression.binary', 'binary_expression'), claim('expression.binary.add', 'binary_expression', { fieldLiterals: { operator: '+' } })],
			SAME,
			UNMOUNTED,
			NO_NAMESPACES
		);
		expect([parent?.refines, parent?.refinement]).toEqual([null, null]);
		expect([child?.refines, child?.refinement]).toEqual(['expression.binary', 'field-literal']);
	});

	it('refines the deepest claimed ancestor path in either order, and not a claim placed elsewhere', () => {
		const claims = [
			claim('literal.number', 'number'),
			claim('literal.number.integer', 'number', { tokens: ['0x'] }),
			claim('literal.number.integer.hex', 'number', { tokens: ['0x'] }),
			claim('literal.number.integer.big', 'number', { within: ['call'], tokens: ['n'] })
		];
		const expected = [null, 'literal.number', 'literal.number.integer', null];
		expect(refineClaims(claims, SAME, UNMOUNTED, NO_NAMESPACES).map((c) => c.refines)).toEqual(expected);
		expect(refineClaims([...claims].reverse(), SAME, UNMOUNTED, NO_NAMESPACES).map((c) => c.refines)).toEqual([...expected].reverse());
	});

	it('names how a refinement tells its nodes apart: predicate, field literal, token, negated field or child pattern', () => {
		const claims = refineClaims(
			[
				claim('identifier', 'identifier'),
				claim('identifier.receiver', 'identifier', { predicates: [{ operator: 'eq', capture: 'identifier.receiver', arguments: [{ text: 'self' }], subject: { up: 0, down: [] } }] }),
				claim('identifier.receiver.token', 'identifier', { tokens: ['self'] }),
				claim('identifier.receiver.token.child', 'identifier'),
				claim('identifier.receiver.untyped', 'identifier', { absent: ['type'] })
			],
			SAME,
			UNMOUNTED,
			NO_NAMESPACES
		);
		expect(claims.map((c) => c.refinement)).toEqual([null, 'predicate', 'token', 'child-pattern', 'negated-field']);
	});

	it("refines a form's claim by its supertype's claim: a claim with a test of its own is a refinement, a plain one names the form", () => {
		const formsOf = (kind: string): readonly string[] =>
			kind === '_struct' ? ['_struct', 'struct_named', 'struct_unit'] : [kind];
		const unit = { subject: { up: 0, down: [] }, kinds: ['unit_marker'], captured: false };
		const claims = refineClaims(
			[claim('declaration.struct', '_struct'), claim('declaration.struct.named', 'struct_named'), claim('declaration.struct.unit', 'struct_unit', { children: [unit] })],
			formsOf,
			UNMOUNTED,
			NO_NAMESPACES
		);
		expect(claims.map((c) => [c.refines, c.refinement])).toEqual([
			[null, null],
			['declaration.struct', null],
			['declaration.struct', 'child-pattern']
		]);
	});

	it("refines a mounted kind's claim by its holder's claim, names the holder, and takes no child pattern for its refinement", () => {
		const holders = (kind: string): readonly string[] => (kind === 'yield_from_clause' ? ['yield'] : []);
		const operand = { subject: { up: 0, down: [] }, kinds: ['expression'], captured: true };
		const [holder, delegate] = refineClaims([claim('expression.yield', 'yield'), claim('expression.yield.delegate', 'yield_from_clause', { children: [operand] })], SAME, holders, NO_NAMESPACES);
		expect([holder?.refines, holder?.mountedIn]).toEqual([null, null]);
		expect([delegate?.refines, delegate?.refinement, delegate?.mountedIn]).toEqual(['expression.yield', null, 'yield']);
		expect(refineClaims([claim('expression.yield.delegate', 'yield_from_clause', { children: [operand] })], SAME, holders, NO_NAMESPACES)[0]?.refines).toBeNull();
	});

	it('refuses a mounted claim that refines one parent through one holder and another through another', () => {
		const holders = (kind: string): readonly string[] => (kind === 'negative' ? ['pattern', 'key'] : []);
		const claims = [claim('literal', 'pattern'), claim('literal.number', 'key'), claim('literal.number.negative', 'negative')];
		expect(() => refineClaims(claims, SAME, holders, NO_NAMESPACES)).toThrow('bindings: negative is mounted by pattern and key');
		expect(refineClaims([claim('literal.number', 'pattern'), claim('literal.number', 'key'), claim('literal.number.negative', 'negative')], SAME, holders, NO_NAMESPACES)[2]?.refines).toBe('literal.number');
	});

	it("refuses a mounted claim that reaches its parent through two holders, both forms of the parent's kind", () => {
		const forms = (kind: string): readonly string[] => (kind === 'pattern' ? ['pattern', 'pattern_a', 'pattern_b'] : [kind]);
		const holders = (kind: string): readonly string[] => (kind === 'negative' ? ['pattern_a', 'pattern_b'] : []);
		expect(() => refineClaims([claim('literal', 'pattern'), claim('literal.negative', 'negative')], forms, holders, NO_NAMESPACES)).toThrow(
			'bindings: negative is mounted by pattern_a and pattern_b, both forms of pattern, so literal.negative reaches literal through two holders'
		);
	});

	it("keeps an unrefined claim's own predicate, field literal or token as its refinement kind", () => {
		const [claimed] = refineClaims([claim('identifier.receiver', 'identifier', { tokens: ['self'] })], SAME, UNMOUNTED, NO_NAMESPACES);
		expect([claimed?.refines, claimed?.refinement]).toEqual([null, 'token']);
	});
});

describe('bindFacts names a placed claim through the aliases at its sites', () => {
	const aliases = [
		{ kind: 'alias', from: 'declaration_list', to: 'impl_body', scope: 'impl_item' },
		{ kind: 'alias', from: 'function_item', to: 'method_declaration', scope: 'impl_body' },
		{ kind: 'alias', from: 'declaration_list', to: 'trait_body', scope: 'trait_item' },
		{ kind: 'alias', from: 'function_item', to: 'method_declaration', scope: 'trait_body' }
	] as const;
	const same = (kind: string): string => kind;
	const bound = bindFacts(
		{
			claims: [
				claim('declaration.method', 'function_item', { toplevel: false, within: ['declaration_list', 'impl_item'] }),
				claim('declaration.method', 'function_item', { toplevel: false, within: ['declaration_list', 'trait_item'] }),
				claim('declaration.method.private', 'function_item', { toplevel: false, within: ['declaration_list', 'impl_item'] }),
				claim('declaration.function', 'function_item')
			],
			slots: [{ route: 'rename', owner: 'function_item', name: 'name', field: 'name', kind: 'identifier', after: null, anchor: null, claims: [0, 3] }],
			containers: [],
			templates: [],
			unclaimed: []
		},
		same,
		NO_NAMING,
		undefined,
		boundNameAt(same, aliases)
	);

	it('unplaces the claim that named the alias as a claim at its pattern root, keeps every other placement in the names the sites give, and leaves an unplaced claim on its base kind', () => {
		expect(bound.claims.map((c) => [c.vocab, c.kind, c.within, c.toplevel])).toEqual([
			['declaration.method', 'method_declaration', [], true],
			['declaration.method', 'method_declaration', [], true],
			['declaration.method.private', 'method_declaration', ['impl_body', 'impl_item'], false],
			['declaration.function', 'function_item', [], true]
		]);
	});

	it('places a claim through a group lift under the owner the lift sits in, so a claim at the alias the owner shows turns unplaced', () => {
		const shown = [{ kind: 'alias', from: 'attributed_argument', to: 'argument', scope: 'arguments' }] as const;
		const placed = { claims: [claim('argument', 'attributed_argument', { toplevel: false, within: ['arguments_elements', 'arguments'] })], slots: [], containers: [], templates: [], unclaimed: [] };
		const row = (facts: BindingFacts) => facts.claims.map((c) => [c.vocab, c.kind, c.within, c.toplevel]);
		expect(row(bindFacts(placed, same, NO_NAMING, undefined, boundNameAt(same, shown, new Set(['arguments_elements']))))).toEqual([['argument', 'argument', [], true]]);
		expect(row(bindFacts(placed, same, NO_NAMING, undefined, boundNameAt(same, shown)))).toEqual([['argument', 'attributed_argument', ['arguments_elements', 'arguments'], false]]);
	});

	it('names a claim at a site that shows its kind under two names by the name its own path binds to, and refuses one whose path names neither', () => {
		const beside = [...aliases.slice(0, 2), { kind: 'alias', from: 'function_item', to: 'constructor_declaration', scope: 'impl_body' }] as const;
		const placed = (vocab: string) => claim(vocab, 'function_item', { toplevel: false, within: ['declaration_list', 'impl_item'] });
		const bindAll = (vocabs: readonly string[]) =>
			bindFacts({ claims: vocabs.map(placed), slots: [], containers: [], templates: [], unclaimed: [] }, same, NO_NAMING, undefined, boundNameAt(same, beside));
		expect(bindAll(['declaration.method', 'declaration.constructor']).claims.map((c) => [c.vocab, c.kind, c.within, c.toplevel])).toEqual([
			['declaration.method', 'method_declaration', [], true],
			['declaration.constructor', 'constructor_declaration', [], true]
		]);
		expect(() => bindAll(['declaration.method.private'])).toThrow('bindings: function_item shows as method_declaration and constructor_declaration in impl_body; a claim placed there must name one of them by its own path');
	});

	it('gives a slot shared by claims at different sites one fact per bound owner', () => {
		expect(bound.slots.map((m) => [m.owner, m.claims])).toEqual([
			['method_declaration', [0]],
			['function_item', [3]]
		]);
	});
});
