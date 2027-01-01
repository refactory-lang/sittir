import { describe, it, expect } from 'vitest';
import { BindingsSyntaxError, bindingPatterns, isNamedSlot, readBindings } from '../index.ts';

describe('readBindings', () => {
	it('reads a second single-segment capture on a node as the presence of that node\'s kind in the slot the first capture names', async () => {
		const facts = await readBindings('(public_field_definition name: (private_property_identifier) @name @private)');
		expect(facts.slots).toEqual([
			{ route: 'rename', owner: 'public_field_definition', name: 'name', field: 'name', kind: null, after: null, anchor: null },
			{ route: 'kind', owner: 'public_field_definition', name: 'private', slot: 'name', kind: 'private_property_identifier' }
		]);
	});
	it('stamps a capture its pattern\'s predicates name as tested, and no other', async () => {
		const facts = await readBindings('((method_declaration name: (identifier) @name body: (_) @body) @declaration.constructor (#eq? @name "__init__"))');
		expect(facts.slots.map((slot) => ['name' in slot ? slot.name : null, slot.tested])).toEqual([
			['name', true],
			['body', undefined]
		]);
		const [container] = (await readBindings('((wrapper (decorator (identifier) @static) (_) @element) (#eq? @static "staticmethod"))')).containers;
		expect(container?.captures.map((capture) => [capture.name, capture.tested])).toEqual([['static', true]]);
	});
	it('reads a single-segment capture beside the top node\'s claim as a further claim: no slot sits on the claimed node itself', async () => {
		const facts = await readBindings('(shorthand_property_identifier) @element.pair @key');
		expect(facts.claims.map((c) => [c.vocab, c.kind])).toEqual([
			['element.pair', 'shorthand_property_identifier'],
			['key', 'shorthand_property_identifier']
		]);
		expect(facts.slots).toEqual([]);
	});
	it('reads a single-segment capture beside a claim on a nested node as a slot of the top claim', async () => {
		const facts = await readBindings('(function_definition body: (block (expression_statement (string) @doc @literal.string.docstring))) @declaration.function');
		expect(facts.claims.map((c) => [c.vocab, c.kind])).toEqual([
			['declaration.function', 'function_definition'],
			['literal.string.docstring', 'string']
		]);
		expect(facts.slots.filter(isNamedSlot).map((m) => [m.route, m.owner, m.name])).toEqual([['nested', 'function_definition', 'doc']]);
	});
	it('still reads a lone single-segment capture on the top node as a claim', async () => {
		const facts = await readBindings('(source_file) @file');
		expect(facts.claims.map((c) => [c.vocab, c.kind])).toEqual([['file', 'source_file']]);
		expect(facts.slots).toEqual([]);
	});
	it('keeps a presence capture\'s token text beside its name', async () => {
		const facts = await readBindings('(function_item "async" @isAsync) @declaration.function');
		expect(facts.slots).toEqual([{ route: 'presence', owner: 'function_item', name: 'isAsync', token: 'async', via: [], claims: [0] }]);
	});
	it('keeps a property predicate that tests no capture', async () => {
		const facts = await readBindings('((identifier) @identifier.local (#is-not? local))');
		expect(facts.claims[0]?.predicates).toEqual([{ operator: 'is-not', capture: null, arguments: [{ text: 'local' }], subject: null }]);
	});
	it('keeps every predicate with its operator, capture and arguments, a captured argument with where it sits, and leaves directives out', async () => {
		const facts = await readBindings(
			'((identifier) @identifier.receiver (#match? @identifier.receiver "^self$") (#lua-match? @identifier.receiver "%a") (#eq? @identifier.receiver @identifier.receiver) (#set! reason "x"))'
		);
		expect(facts.claims[0]?.predicates).toEqual([
			{ operator: 'match', capture: 'identifier.receiver', arguments: [{ text: '^self$' }], subject: { up: 0, down: [] } },
			{ operator: 'lua-match', capture: 'identifier.receiver', arguments: [{ text: '%a' }], subject: { up: 0, down: [] } },
			{ operator: 'eq', capture: 'identifier.receiver', arguments: [{ capture: 'identifier.receiver', site: { up: 0, down: [] } }], subject: { up: 0, down: [] } }
		]);
	});

	it('places a predicate\'s capture relative to the claimed node: the claim itself, a node under it, or one under an enclosing node', async () => {
		const facts = await readBindings(
			[
				'((boolean) @literal.boolean.true (#eq? @literal.boolean.true "true"))',
				'((string (string_start) @_p) @literal.string.interpolated (#match? @_p "^[a-zA-Z]*[fFtT]"))',
				'((decorated_definition (decorator (identifier) @_d) (function_definition) @declaration.method.static) (#eq? @_d "staticmethod"))'
			].join('\n')
		);
		expect(facts.claims.map((c) => c.predicates.map((p) => p.subject))).toEqual([
			[{ up: 0, down: [] }],
			[{ up: 0, down: [{ field: null, kind: 'string_start', after: null, anchor: null }] }],
			[
				{
					up: 1,
					down: [
						{ field: null, kind: 'decorator', after: null, anchor: null },
						{ field: null, kind: 'identifier', after: null, anchor: null }
					]
				}
			]
		]);
	});

	it('keeps the field a claimed node sits under in its enclosing node', async () => {
		const facts = await readBindings(['(closure_parameters (_) @declaration.parameter)', '(let_declaration pattern: (_) @declaration.variable)'].join('\n'));
		expect(facts.claims.map((c) => [c.kind, c.field, c.within])).toEqual([
			['_', null, ['closure_parameters']],
			['_', 'pattern', ['let_declaration']]
		]);
	});

	it('reads claims, slot captures, field literals, quantifiers, containers and predicates', async () => {
		const facts = await readBindings(
			[
				'(function_definition (parameters (identifier)* @names)) @declaration.function',
				'(binary_expression operator: "+") @expression.binary.arithmetic.add',
				'(decorated_definition (decorator)* @decorators definition: (_) @element)',
				'((function_definition name: (identifier) @name) @declaration.constructor (#eq? @name "__init__"))'
			].join('\n')
		);
		expect(facts.claims.map((c) => [c.vocab, c.kind, c.predicates, c.toplevel])).toEqual([
			['declaration.function', 'function_definition', [], true],
			['expression.binary.arithmetic.add', 'binary_expression', [], true],
			[
				'declaration.constructor',
				'function_definition',
				[
					{
						operator: 'eq',
						capture: 'name',
						arguments: [{ text: '__init__' }],
						subject: { up: 0, down: [{ field: 'name', kind: 'identifier', after: null, anchor: null }] }
					}
				],
				true
			]
		]);
		expect(facts.claims[1]?.fieldLiterals).toEqual({ operator: '+' });
		expect(facts.slots).toEqual([
			{
				route: 'nested',
				owner: 'function_definition',
				name: 'names',
				parent: 'parameters',
				multiple: true,
				via: [{ field: null, kind: 'parameters', after: null, anchor: null }],
				field: null,
				kind: 'identifier',
				after: null,
				anchor: null,
				claims: [0]
			},
			{ route: 'rename', owner: 'function_definition', name: 'name', field: 'name', kind: 'identifier', after: null, anchor: null, claims: [2], tested: true }
		]);
		expect(facts.containers).toEqual([
			{
				kind: 'decorated_definition',
				element: { field: 'definition', kind: null, after: null, anchor: null },
				captures: [{ name: 'decorators', token: null, multiple: true, field: null, kind: 'decorator', after: null, anchor: null }],
				dropped: [],
				reason: null,
				pattern: { line: 3, source: '(decorated_definition (decorator)* @decorators definition: (_) @element)' }
			}
		]);
	});

	it('reads a slot a container drops on purpose, from a pattern grouped with its reason', async () => {
		const source =
			'((attributed_argument (attribute_item)* @dropped (_) @element) (#set! reason "the element is a supertype"))';
		expect((await readBindings(source)).containers).toEqual([
			{
				kind: 'attributed_argument',
				element: { field: null, kind: null, after: { field: null, kind: 'attribute_item', after: null, anchor: null }, anchor: null },
				captures: [],
				dropped: [{ field: null, kind: 'attribute_item', after: null, anchor: null }],
				reason: 'the element is a supertype',
				pattern: { line: 1, source }
			}
		]);
	});

	it('reads a grammar slot a claim drops on purpose as a dropped slot of the claimed kind, never a slot named dropped', async () => {
		const facts = await readBindings('(binary left: (_) @dropped) @expression.binary');
		expect(facts.slots).toEqual([{ route: 'dropped', owner: 'binary', field: 'left', kind: null, after: null, anchor: null, claims: [0] }]);
	});

	it('keeps the spelling of a dropped anonymous token so it identifies its slot', async () => {
		const facts = await readBindings('(constraint "extends" @dropped) @clause.bounds');
		expect(facts.slots).toEqual([
			{ route: 'dropped', owner: 'constraint', field: null, kind: null, after: null, anchor: null, token: 'extends', claims: [0] }
		]);
	});

	it('reads each node below a claimed node as a test of its kind at its site', async () => {
		const facts = await readBindings('(call_expression function: (field_expression) @function) @expression.call.member');
		expect(facts.claims[0]?.children).toEqual([
			{ subject: { up: 0, down: [{ field: 'function', kind: 'field_expression', after: null, anchor: null }] }, kinds: ['field_expression'], captured: true }
		]);
	});

	it('reads no test from a subtree that places another claim', async () => {
		const facts = await readBindings('(trait_item bounds: (_)? @extends (declaration_list (function_item) @declaration.method)) @declaration.interface.trait');
		expect(facts.claims.find((c) => c.vocab === 'declaration.interface.trait')?.children).toEqual([]);
	});

	it('reads no presence test from a slot capture on a wildcard: a slot may be absent', async () => {
		const facts = await readBindings('(let_declaration value: (_) @value) @declaration.variable');
		expect(facts.claims[0]?.children).toEqual([]);
	});

	it('reads an alternation of nodes as one test of the union of their kinds', async () => {
		const facts = await readBindings('(scope [(super) (in_path)]) @modifier.restricted');
		expect(facts.claims[0]?.children).toEqual([{ subject: { up: 0, down: [{ field: null, kind: 'super', after: null, anchor: null }] }, kinds: ['super', 'in_path'], captured: false }]);
	});

	it('reads a field literal below a child as a text test through the child, and a field wildcard as a presence', async () => {
		const facts = await readBindings('(comparison (comparator operators: "==") right: (_)) @expression.equal');
		const comparator = { field: null, kind: 'comparator', after: null, anchor: null };
		expect(facts.claims[0]?.children).toEqual([
			{
				subject: { up: 0, down: [] },
				siblings: [
					{ selector: comparator, bare: false },
					{ selector: { field: 'right', kind: null, after: null, anchor: null }, bare: true }
				]
			},
			{ subject: { up: 0, down: [comparator] }, kinds: ['comparator'], captured: false },
			{ subject: { up: 0, down: [comparator, { field: 'operators', kind: null, after: null, anchor: null }] }, text: '==' },
			{ subject: { up: 0, down: [{ field: 'right', kind: null, after: null, anchor: null }] }, present: true }
		]);
	});

	it('reads no test from a node the pattern makes optional or repeats from zero, nor from anything below it', async () => {
		const facts = await readBindings('(type_parameter bounds: (bounds (bound))? @constraint (attribute)*) @declaration.type_parameter');
		expect(facts.claims[0]?.children).toEqual([]);
	});

	it('reads no test from the path to a presence capture: the modifier is a slot, not a condition of the claim', async () => {
		const facts = await readBindings('(function_definition (modifiers "async" @isAsync)) @declaration.function');
		expect(facts.claims[0]?.children).toEqual([]);
	});

	it('keeps a token below a claimed node that no field places at the site of the node holding it', async () => {
		const facts = await readBindings('(outer (inner "-")) @expression.outer');
		const inner = { up: 0, down: [{ field: null, kind: 'inner', after: null, anchor: null }] };
		expect(facts.claims[0]?.children).toEqual([{ subject: inner, kinds: ['inner'], captured: false }, { subject: inner, token: '-' }]);
	});

	it('keeps the text of a token a container captures', async () => {
		const { containers } = await readBindings('(ambient_declaration "declare" @declare (_) @element)');
		expect(containers[0]?.captures.map((c) => [c.name, c.token])).toEqual([['declare', 'declare']]);
	});

	it('selects an unfielded wildcard by its position after the node pattern before it, never after a token', async () => {
		const { slots, containers } = await readBindings(
			[
				'(index_expression (_) @object (_) @index) @expression.subscript',
				'(unary_expression "-" (_) @argument) @expression.unary.negation',
				'(attributed_parameter (attribute_item)? (_) @element)'
			].join('\n')
		);
		const first = { field: null, kind: null, after: null, anchor: null };
		expect(slots).toEqual([
			{ route: 'rename', owner: 'index_expression', name: 'object', ...first, claims: [0] },
			{ route: 'rename', owner: 'index_expression', name: 'index', field: null, kind: null, after: first, anchor: null, claims: [0] },
			{ route: 'rename', owner: 'unary_expression', name: 'argument', ...first, claims: [1] }
		]);
		expect(containers.map((c) => c.element)).toEqual([
			{ field: null, kind: null, after: { field: null, kind: 'attribute_item', after: null, anchor: null }, anchor: null }
		]);
	});

	it('reads an unclaimed pattern as its kind and its reason, never a claim', async () => {
		const facts = await readBindings('((string_start) @unclaimed (#set! reason "string delimiter, not content"))');
		expect(facts.unclaimed).toEqual([{ kind: 'string_start', reason: 'string delimiter, not content' }]);
		expect(facts.claims).toEqual([]);
	});

	it('records the kinds enclosing a claim below the top, nearest first', async () => {
		const { claims } = await readBindings(
			[
				'(closure_parameters (_) @declaration.parameter)',
				'(impl_item_body (declaration_list (function_item) @declaration.method))'
			].join('\n')
		);
		expect(claims.map((c) => [c.vocab, c.kind, c.toplevel, c.within])).toEqual([
			['declaration.parameter', '_', false, ['closure_parameters']],
			['declaration.method', 'function_item', false, ['declaration_list', 'impl_item_body']]
		]);
	});

	it('reads a template regex as its literal runs and named holes', async () => {
		const { templates } = await readBindings(
			'((function_definition name: (identifier) @name) @declaration.method.special (#match? @name "^__(?<stem>.*)__$"))'
		);
		expect(templates).toEqual([
			{ vocabs: ['declaration.method.special'], target: 'name', template: '__${string}__', holes: ['stem'], match: '^__(?<stem>.*)__$' }
		]);
	});

	it('reads a token capture as the presence of the token', async () => {
		const { slots } = await readBindings('(expression_statement ";" @semi) @statement.expression');
		expect(slots).toEqual([{ route: 'presence', owner: 'expression_statement', name: 'semi', token: ';', via: [], claims: [0] }]);
	});

	it('gives each option of an alternation the field and the captures of the alternation', async () => {
		const { slots } = await readBindings('(foo name: [(a) (b)] @x) @y.z');
		expect(slots).toEqual([
			{ route: 'rename', owner: 'foo', name: 'x', field: 'name', kind: 'a', after: null, anchor: null, claims: [0] },
			{ route: 'rename', owner: 'foo', name: 'x', field: 'name', kind: 'b', after: null, anchor: null, claims: [0] }
		]);
	});

	it('reads a keyword or punctuation capture in claim position as a token class, never a claim', async () => {
		const { claims, slots } = await readBindings(
			[
				'["def" "class"] @keyword.declaration',
				'(crate) @keyword.import',
				'(crate) @identifier',
				'(lexical_declaration kind: _ @keyword) @declaration.variable'
			].join('\n')
		);
		expect(claims.map((c) => c.vocab)).toEqual(['identifier', 'declaration.variable']);
		expect(slots).toEqual([
			{ route: 'rename', owner: 'lexical_declaration', name: 'keyword', field: 'kind', kind: null, after: null, anchor: null, claims: [1] }
		]);
	});

	it("reads a token class beneath a sub-grammar's root as it does a bare one, and a kind beneath the same root as a claim", async () => {
		const { claims, slots } = await readBindings(
			[
				'(index_type_query "keyof" @type.keyword.operator) @type.expression.unary.index',
				'(rest_pattern "..." @pattern.keyword.operator) @pattern.element.rest',
				'(token_tree ["(" ")"] @macro.punctuation.delimiter)',
				'(crate) @type.keyword.import',
				'(crate) @type.identifier'
			].join('\n')
		);
		expect(claims.map((c) => [c.vocab, c.kind])).toEqual([
			['type.expression.unary.index', 'index_type_query'],
			['pattern.element.rest', 'rest_pattern'],
			['type.identifier', 'crate']
		]);
		expect(slots).toEqual([]);
	});

	it('reads a top-level alternation as one pattern per option', async () => {
		const { claims } = await readBindings('[(true) (false)] @literal.boolean');
		expect(claims.map((c) => [c.vocab, c.kind])).toEqual([
			['literal.boolean', 'true'],
			['literal.boolean', 'false']
		]);
	});

	it('ignores comments, including one that holds quotes and parentheses', async () => {
		const { claims } = await readBindings('; a comment with "quotes" and (parens\n(identifier) @identifier');
		expect(claims.map((c) => c.vocab)).toEqual(['identifier']);
	});

	it('refuses a file that does not parse, naming the line', async () => {
		await expect(readBindings('(call [ (identifier) (number)')).rejects.toThrow(BindingsSyntaxError);
		await expect(readBindings('(identifier) @identifier\n(call [ (identifier) (number)')).rejects.toThrow(/line 2/);
	});

	it.each([
		['an extra closing parenthesis after a pattern', '(identifier) @identifier\n(number) @number)\n(string) @string', 'line 2'],
		['an extra closing parenthesis closing the file', '(identifier) @identifier\n((number) @number))', 'line 2'],
		['an extra opening parenthesis', '(identifier) @identifier\n(((number) @number)\n(string) @string', 'line']
	])('refuses %s, naming the line, in the facts and the patterns alike', async (_name, text, where) => {
		await expect(readBindings(text)).rejects.toThrow(BindingsSyntaxError);
		await expect(bindingPatterns(text)).rejects.toThrow(BindingsSyntaxError);
		await expect(bindingPatterns(text)).rejects.toThrow(where);
	});

	it('marks each step a slot descends through with the anchor that pins it to its parent\'s first child', async () => {
		const { slots } = await readBindings(
			'(function_definition body: (suite_block (block . (simple_statements (simple_statements_elements . item: (expression_statement (string) @doc))))))'
		);
		expect(slots).toEqual([
			{
				route: 'nested',
				owner: 'function_definition',
				name: 'doc',
				parent: 'expression_statement',
				multiple: false,
				via: [
					{ field: 'item', kind: 'expression_statement', after: null, anchor: 'first' },
					{ field: null, kind: 'simple_statements_elements', after: null, anchor: null },
					{ field: null, kind: 'simple_statements', after: null, anchor: 'first' },
					{ field: null, kind: 'block', after: null, anchor: null },
					{ field: 'body', kind: 'suite_block', after: null, anchor: null }
				],
				field: null,
				kind: 'string',
				after: null,
				anchor: null
			}
		]);
	});

	it('pins a child to its parent\'s last child when the anchor follows it', async () => {
		const { slots } = await readBindings('(block (expression_statement) @last .) @statement.block');
		expect(slots).toEqual([
			{ route: 'rename', owner: 'block', name: 'last', field: null, kind: 'expression_statement', after: null, anchor: 'last', claims: [0] }
		]);
	});

	it('keeps an anchor below the claimed node on the slot that descends through it', async () => {
		const { claims, slots } = await readBindings(
			'(impl_item_body (declaration_list (function_item (parameters (parameters_elements . (attributed_parameter (self_parameter) @receiver)))) @declaration.method))'
		);
		expect(claims.map((c) => [c.vocab, c.within])).toEqual([['declaration.method', ['declaration_list', 'impl_item_body']]]);
		expect(slots.map((m) => [m.route, m.owner])).toEqual([['nested', 'function_item']]);
		expect(slots.flatMap((m) => (m.route === 'nested' ? m.via.map((step) => [step.kind, step.anchor]) : []))).toEqual([
			['attributed_parameter', 'first'],
			['parameters_elements', null],
			['parameters', null]
		]);
	});

	it('owns a capture below a placed claim by the claimed node, not by the pattern\'s top', async () => {
		const { slots } = await readBindings(
			'(impl_item_body (declaration_list (function_item (visibility_modifier (visibility_modifier_pub (visibility_modifier_pub_scope [(super) (visibility_modifier_pub_scope_in_path)]) @scope))) @declaration.method.public.restricted))'
		);
		expect(slots).toEqual([
			{
				route: 'nested',
				owner: 'function_item',
				name: 'scope',
				parent: 'visibility_modifier_pub',
				multiple: false,
				via: [
					{ field: null, kind: 'visibility_modifier_pub', after: null, anchor: null },
					{ field: null, kind: 'visibility_modifier', after: null, anchor: null }
				],
				field: null,
				kind: 'visibility_modifier_pub_scope',
				after: null,
				anchor: null,
				holds: ['super', 'visibility_modifier_pub_scope_in_path'],
				claims: [0]
			}
		]);
	});

	it.each([
		['the claimed node', '(parameters (parameters_elements . (identifier) @declaration.parameter.receiver))'],
		['a node enclosing the claim', '(block . (expression_statement (identifier) @identifier.statement))']
	])('refuses an anchor on %s: an anchor constrains only a step below the claim', async (_where, pattern) => {
		await expect(readBindings(`(module) @file\n${pattern}`)).rejects.toThrow(/line 2: .*anchor.*@(declaration\.parameter\.receiver|identifier\.statement)/);
	});

	it.each([
		['a field', '(instanceof_expression final: (_) (instanceof_expression_arm) @declaration.variable.constant)', 'final: \\(_\\) at instanceof_expression'],
		['a token', '(import_declaration "static" (scoped_identifier) @clause.import.static)', '"static" at import_declaration'],
		['a negated field', '(holder !value (item) @declaration.variable)', '!value at holder'],
		['a kind', '(holder value: (number) (item) @declaration.variable)', 'value: \\(number\\) at holder'],
		['a test two nodes up', '(outer flag: (_) (middle (inner) @declaration.variable))', 'flag: \\(_\\) at outer'],
		['a test beside a predicate\'s site', '((holder flag: (_) (decorator (identifier) @_d) (item) @declaration.method.static) (#eq? @_d "staticmethod"))', 'flag: \\(_\\) at holder'],
		['a negated field on a node that holds the claim and a predicate\'s site', '((holder !value (decorator (identifier) @_d) (item) @declaration.method.static) (#eq? @_d "staticmethod"))', '!value at holder']
	])('refuses a claim placed below %s the placement cannot keep, naming it', async (_what, pattern, condition) => {
		await expect(readBindings(`(module) @file\n${pattern}`)).rejects.toThrow(new RegExp(`line 2: ${condition} constrains the placed claim @`));
	});

	it.each([
		['nothing but the path to it', '(holder value: (_)? @value (item) @declaration.variable)'],
		['only what a predicate\'s site keeps', '((holder (decorator (identifier) @_d) (item) @declaration.variable) (#eq? @_d "staticmethod"))']
	])('places a claim whose enclosing nodes test %s', async (_what, pattern) => {
		const { claims } = await readBindings(pattern);
		expect(claims).toMatchObject([{ vocab: 'declaration.variable', kind: 'item', within: ['holder'] }]);
	});

	const step = (selector: { readonly field?: string; readonly kind?: string }) => ({ field: null, kind: null, after: null, anchor: null, ...selector });

	it('keeps the fields each node of a predicate\'s site negates, so a claim it places tests that they are absent', async () => {
		const { claims } = await readBindings('((holder (decorator !value path: (name !qualifier (identifier) @_d)) (item) @declaration.method.static) (#eq? @_d "staticmethod"))');
		expect(claims).toMatchObject([
			{
				vocab: 'declaration.method.static',
				within: ['holder'],
				absent: [],
				children: [
					{ subject: { up: 1, down: [step({ kind: 'decorator' }), step({ field: 'value' })] }, absent: true },
					{ subject: { up: 1, down: [step({ kind: 'decorator' }), step({ field: 'path', kind: 'name' }), step({ field: 'qualifier' })] }, absent: true }
				]
			}
		]);
	});

	it('keeps a field a node below the claimed one negates', async () => {
		const { claims } = await readBindings('(item (decorator !value)) @declaration.method');
		expect(claims[0]).toMatchObject({
			absent: [],
			children: [
				{ subject: { up: 0, down: [step({ kind: 'decorator' })] }, kinds: ['decorator'] },
				{ subject: { up: 0, down: [step({ kind: 'decorator' }), step({ field: 'value' })] }, absent: true }
			]
		});
	});

	it('pins a child anchored on both sides to its parent\'s only named child', async () => {
		const { slots } = await readBindings('(block . (expression_statement) @only .) @statement.block');
		expect(slots).toEqual([
			{ route: 'rename', owner: 'block', name: 'only', field: null, kind: 'expression_statement', after: null, anchor: 'only', claims: [0] }
		]);
	});

	it('ties two children an anchor joins as adjacent, each naming the other', async () => {
		const { slots } = await readBindings('(block (comment) @a . (expression_statement) @b) @statement.block');
		const comment = { field: null, kind: 'comment', after: null, anchor: null };
		const statement = { field: null, kind: 'expression_statement', after: null, anchor: null };
		expect(slots).toEqual([
			{ route: 'rename', owner: 'block', name: 'a', ...comment, adjacent: { next: statement }, claims: [0] },
			{ route: 'rename', owner: 'block', name: 'b', ...statement, adjacent: { previous: comment }, claims: [0] }
		]);
	});

	it('states the order of the node children below the claimed node, with their anchors, when an anchor or a shared slot can matter', async () => {
		const facts = await readBindings('(comparison . (_) . (comparator operators: "<") .) @expression.less');
		const first = { field: null, kind: null, after: null, anchor: null };
		const comparator = { field: null, kind: 'comparator', after: null, anchor: null };
		expect(facts.claims[0]?.children).toContainEqual({
			subject: { up: 0, down: [] },
			siblings: [
				{ selector: { ...first, anchor: 'first', adjacent: { next: comparator } }, bare: true },
				{ selector: { ...comparator, anchor: 'last', adjacent: { previous: first } }, bare: false }
			]
		});
	});

	it('refuses an anchor next to a token: tree-sitter anchors name nodes', async () => {
		await expect(readBindings('(block "{" . (expression_statement)) @statement.block')).rejects.toThrow(/line 1: .*anchor.*token/);
	});

	it('refuses an anchor between two grouped patterns: it ties siblings that share no parent below a claim', async () => {
		await expect(readBindings('((comment) . (function_definition)) @declaration.function')).rejects.toThrow(/line 1: .*anchor.*sibling/);
	});
});

describe('readBindings: the match tree of an anchored capture', () => {
	const RUST = '(function_item (parameters (parameters_elements . (attributed_parameter (self_parameter)) @receiver))) @declaration.method';
	const slotNamed = async (text: string, name: string) => (await readBindings(text)).slots.find((m) => m.route !== 'dropped' && m.name === name);

	it('reads an unfielded restriction of the captured item, with the claim line', async () => {
		expect((await slotNamed(`\n${RUST}`, 'receiver'))?.leadMatch).toEqual({
			line: 2,
			match: { kind: 'attributed_parameter', within: { field: null, admits: [{ kind: 'self_parameter' }] } }
		});
	});
	it('reads a fielded restriction of the captured item', async () => {
		const text = '(method_definition parameters: (formal_parameters (formal_parameters_elements . (required_parameter pattern: (this)) @receiver))) @declaration.method';
		expect((await slotNamed(text, 'receiver'))?.leadMatch).toEqual({
			line: 1,
			match: { kind: 'required_parameter', within: { field: 'pattern', admits: [{ kind: 'this' }] } }
		});
	});
	it('refuses an alternation with tested arms below a captured anchored node, as everywhere', async () => {
		const text = '(function_item (parameters (parameters_elements . (attributed_parameter [(self_parameter) (parameter name: (self))]) @receiver))) @declaration.method';
		await expect(readBindings(text)).rejects.toThrow(/alternation below the claimed node tests only named nodes/);
	});
	it('reads no match for a capture that is not anchored first', async () => {
		expect((await slotNamed('(function_item (parameters (parameters_elements (attributed_parameter) @receiver))) @declaration.method', 'receiver'))?.leadMatch).toBeUndefined();
	});
	it.each([
		['a quantifier', '(attributed_parameter (attribute_item)? (self_parameter))'],
		['a text test', '(attributed_parameter "mut")'],
		['a wildcard', '(attributed_parameter (_))'],
		['a second restriction on one kind', '(required_parameter pattern: (this) type: (type_annotation))']
	])('refuses %s in the match tree, with the claim line', async (reason, item) => {
		const text = `(function_item (parameters (parameters_elements . ${item} @receiver))) @declaration.method`;
		expect((await slotNamed(text, 'receiver'))?.leadMatch).toEqual({ line: 1, refused: reason });
	});
	it('refuses a negated field in the match tree, so a claim with one joins no variant', async () => {
		const text = '(function_item (parameters (parameters_elements . (required_parameter pattern: (this) !type) @receiver))) @declaration.method\n(required_parameter pattern: (this) !type) @parameter.untyped';
		const facts = await readBindings(text);
		expect(facts.slots.find((m) => m.route !== 'dropped' && m.name === 'receiver')?.leadMatch).toEqual({ line: 1, refused: 'a negated field' });
		expect(facts.claims[1]?.match).toBeUndefined();
	});
	it('reads the fields a claim negates', async () => {
		const facts = await readBindings('(required_parameter pattern: (this) !type) @parameter.untyped');
		expect(facts.claims[0]?.absent).toEqual(['type']);
	});
	it('refuses an alternation whose options sit under different fields', async () => {
		const text = '(function_item (parameters (parameters_elements . (required_parameter [pattern: (this) type: (identifier)]) @receiver))) @declaration.method';
		expect((await slotNamed(text, 'receiver'))?.leadMatch).toEqual({ line: 1, refused: 'an alternation over two fields' });
	});
	it('refuses a negated kind predicate on a node of the match tree', async () => {
		const text = '((function_item (parameters (parameters_elements . (attributed_parameter (_) @_p) @receiver))) @declaration.method (#not-kind-eq? @_p "self_parameter"))';
		expect((await slotNamed(text, 'receiver'))?.leadMatch).toEqual({ line: 1, refused: 'a negated kind' });
	});
	it('reads a claim\'s own restriction as its match, for the variant-name join', async () => {
		const facts = await readBindings('(required_parameter pattern: (this)) @parameter.this\n(required_parameter) @parameter');
		expect(facts.claims.map((c) => c.match)).toEqual([{ kind: 'required_parameter', within: { field: 'pattern', admits: [{ kind: 'this' }] } }, undefined]);
	});
});

describe('bindingPatterns', () => {
	it('slices each top-level pattern by its byte span, after multibyte comments', async () => {
		const patterns = await bindingPatterns('; ── file ──\n(module) @file\n; ── é\n(identifier) @identifier\n');
		expect(patterns.map((p) => [p.line, p.source])).toEqual([
			[2, '(module) @file'],
			[4, '(identifier) @identifier']
		]);
	});
});

describe('a directive the bindings do not read', () => {
	it('refuses it by name', async () => {
		await expect(readBindings('((token_tree_paren) @macro.token_tree (#set! fallback))')).rejects.toThrow(/#set! fallback is not a bindings directive; the bindings read claim, default, empty, part, reason and value/);
	});
});

describe('the part directive', () => {
	it("stamps a claim at the pattern's top with the path whose part it reads as", async () => {
		const facts = await readBindings('((char_literal) @literal.character (#set! part "literal.string.escape"))');
		expect(facts.claims.map((c) => [c.vocab, c.part])).toEqual([['literal.character', 'literal.string.escape']]);
	});
	it('refuses a part that names no path', async () => {
		await expect(readBindings('((char_literal) @literal.character (#set! part))')).rejects.toThrow(/#set! part names the path whose part the capture reads as/);
	});
});

describe('the default directive', () => {
	it("marks a claim at the pattern's top as its path's default kind", async () => {
		const facts = await readBindings('((scoped_identifier) @identifier.scoped.Path (#set! default))\n(other) @identifier.scoped');
		expect(facts.claims.map((c) => [c.vocab, c.default])).toEqual([['identifier.scoped', true], ['identifier.scoped', undefined]]);
	});
	it('refuses a value, a claim below the top, and a claim that names no kind', async () => {
		await expect(readBindings('((scoped_identifier) @identifier.scoped (#set! default yes))')).rejects.toThrow(/line 1: #set! default takes no value/);
		await expect(readBindings('((owner (child) @identifier.scoped) (#set! default))')).rejects.toThrow(/line 1: #set! default stands on a top-level claim of a kind/);
		await expect(readBindings('((_) @identifier.scoped (#set! default))')).rejects.toThrow(/line 1: #set! default stands on a top-level claim of a kind/);
	});
});

describe.each(['default', 'part "literal.string.escape"', 'value true'])('#set! %s, which a claim carries', (directive) => {
	const mark = directive.split(' ')[0];
	it.each([
		['a pattern that claims nothing', '(scoped_identifier path: (_) @qualifier)'],
		['a kind marked as unclaimed', '(scoped_identifier) @unclaimed'],
		["a container's elements", '(block (_)* @element)'],
		['a claim below the top', '(owner (child) @identifier.scoped)']
	])('is refused on %s', async (_what, pattern) => {
		await expect(readBindings(`(other) @identifier.scoped\n(${pattern} (#set! ${directive}))`)).rejects.toThrow(new RegExp(`line 2: #set! ${mark} stands on a top-level claim`));
	});
});

describe('the value directive', () => {
	it("stamps a claim at the pattern's top with the boolean it declares", async () => {
		const facts = await readBindings('((true) @literal.boolean.true (#set! value true))\n((false) @literal.boolean.false (#set! value false))');
		expect(facts.claims.map((c) => [c.vocab, c.value])).toEqual([
			['literal.boolean.true', true],
			['literal.boolean.false', false]
		]);
	});
	it('stamps a claim with the number it declares', async () => {
		const facts = await readBindings('((true) @literal.number.integer (#set! value 0))');
		expect(facts.claims.map((c) => [c.vocab, c.value])).toEqual([['literal.number.integer', 0]]);
	});
	it('reads a final PascalCase segment as the narrowing of the top-level claim only', async () => {
		const facts = await readBindings('(scoped_type_identifier) @identifier.scoped.TypePath\n(other) @identifier.scoped.typePath');
		expect(facts.claims.map((c) => [c.vocab, c.place])).toEqual([['identifier.scoped', 'TypePath'], ['identifier.scoped.typePath', undefined]]);
		await expect(readBindings('(owner (child) @identifier.scoped.TypePath)')).rejects.toThrow(/top-level/);
		await expect(readBindings('((scoped_type_identifier) @identifier.scoped (#set! place type))')).rejects.toThrow(/#set! place is not a bindings directive/);
	});
	it('states the list a kind never holds with #set! empty, and refuses it without one slot name, on more than one kind or a capture, or twice for a slot', async () => {
		const facts = await readBindings('(element) @declaration.member.method.signature\n((element) (#set! empty parameters))\n((element) (#set! empty thrown))');
		expect(facts.emptySlots).toEqual([
			{ owner: 'element', name: 'parameters', line: 2 },
			{ owner: 'element', name: 'thrown', line: 3 }
		]);
		expect(facts.claims).toHaveLength(1);
		for (const directive of ['#set! empty', '#set! empty a b', '#set! empty "a"']) await expect(readBindings(`((element) (${directive}))`)).rejects.toThrow(/#set! empty names the one slot of the kind that is always an empty list/);
		for (const pattern of ['(element) @declaration.member.method.signature', '(element name: (_))', '(_)', '(element !name)', '(element)?', '(element)+', '[(element) (other)]', '(element) (other)', '(element (MISSING identifier))', '(element) (MISSING identifier)', '(element) (#set! reason "x")']) await expect(readBindings(`(${pattern} (#set! empty parameters))`)).rejects.toThrow(/#set! empty stands on a pattern of one kind and nothing else/);
		await expect(readBindings('[((element) (#set! empty parameters)) ((other) (#set! empty parameters))]')).rejects.toThrow(/#set! empty stands on a pattern of one kind and nothing else/);
		await expect(readBindings('((element) (#set! empty parameters))\n((element) (#set! empty parameters))')).rejects.toThrow(/#set! empty names parameters of element, which line 1 states already/);
	});
	it('says that a number is read by its exact value, and states no value then', async () => {
		const facts = await readBindings('((float_literal) @literal.number.float (#set! value exact))');
		expect(facts.claims.map((c) => [c.vocab, c.value, c.exact])).toEqual([['literal.number.float', undefined, true]]);
	});
	it('refuses a value that is not true, false or a number', async () => {
		await expect(readBindings('((true) @literal.boolean.true (#set! value yes))')).rejects.toThrow(/#set! value takes true, false, a number or exact, not yes/);
	});
});
