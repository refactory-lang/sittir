import { CHOICE, FIELD, OPTIONAL, REPEAT, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { describe, it, expect, vi, afterEach, beforeAll, afterAll } from 'vitest';
import { enrich } from '../enrich.ts';
import type { Rule } from '@semmetree/model/rule';
import { installFakeDsl, restoreFakeDsl } from './_test-helpers.ts';
import { readAnnotations } from '@semmetree/model/annotations';

// Minimal helper: build a tree-sitter grammar result in the shape our
// grammarFn produces — `{ grammar: { name, rules } }`.
function mkGrammar(rules: Record<string, Rule<'evaluate'>>) {
	return { grammar: { name: 'test', rules } };
}

// enrich() returns a new grammar with enriched rules in place.
function runEnrich(input: ReturnType<typeof mkGrammar>) {
	return enrich(input) as unknown as {
		grammar: { name: string; rules: Record<string, Rule<'evaluate'>> };
	};
}

describe('enrich()', () => {
	beforeAll(() => {
		installFakeDsl();
	});
	afterAll(() => {
		restoreFakeDsl();
	});
	afterEach(() => {
		vi.restoreAllMocks();
	});

	describe('purity & non-mutation', () => {
		it('does not mutate the input grammar', () => {
			const input = mkGrammar({
				call: {
					type: SEQ,
					members: [
						{ type: SYMBOL, name: 'function' },
						{ type: STRING, value: '(' },
						{ type: SYMBOL, name: 'arguments' },
						{ type: STRING, value: ')' }
					]
				}
			});
			const snapshot = JSON.stringify(input);
			enrich(input);
			expect(JSON.stringify(input)).toBe(snapshot);
		});

		it('is idempotent — enrich(enrich(g)) ≡ enrich(g)', () => {
			const input = mkGrammar({
				call: {
					type: SEQ,
					members: [
						{ type: SYMBOL, name: 'function' },
						{ type: STRING, value: '(' },
						{ type: SYMBOL, name: 'arguments' },
						{ type: STRING, value: ')' }
					]
				}
			});
			const once = enrich(input);
			const twice = enrich(once);
			expect(JSON.stringify(twice)).toBe(JSON.stringify(once));
		});
	});

	describe('kind-to-name field wrapping', () => {
		it('wraps unambiguous symbol references as named fields', () => {
			const input = mkGrammar({
				call: {
					type: SEQ,
					members: [
						{ type: SYMBOL, name: 'function' },
						{ type: STRING, value: '(' },
						{ type: SYMBOL, name: 'arguments' },
						{ type: STRING, value: ')' }
					]
				}
			});
			const out = runEnrich(input);
			const rule = out.grammar.rules.call as { type: 'SEQ'; members: Rule[] };
			expect(rule.members[0]).toMatchObject({
				type: 'FIELD',
				name: 'function',
				content: { type: 'SYMBOL', name: 'function' }
			});
			expect(readAnnotations(rule.members[0])?.fieldSource).toBe('enriched');
			expect(rule.members[2]).toMatchObject({
				type: 'FIELD',
				name: 'arguments',
				content: { type: 'SYMBOL', name: 'arguments' }
			});
			expect(readAnnotations(rule.members[2])?.fieldSource).toBe('enriched');
			// String delimiters untouched
			expect(rule.members[1]).toMatchObject({ type: 'STRING', value: '(' });
			expect(rule.members[3]).toMatchObject({ type: 'STRING', value: ')' });
		});

		it('skips when a field with the same name already exists', () => {
			const savedQuiet = process.env.SMTREE_QUIET;
			delete process.env.SMTREE_QUIET;
			try {
				const stdoutSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
				const input = mkGrammar({
					foo: {
						type: SEQ,
						members: [
							{
								type: FIELD,
								name: 'expression',
								content: { type: STRING, value: '(' }
							},
							{ type: SYMBOL, name: 'expression' }
						]
					}
				});
				const out = runEnrich(input);
				const rule = out.grammar.rules.foo as { type: 'SEQ'; members: Rule[] };
				// Second member (bare symbol) stays bare — already-taken name
				expect(rule.members[1]).toMatchObject({
					type: 'SYMBOL',
					name: 'expression'
				});
				const calls = stdoutSpy.mock.calls.map((c) => String(c[0]));
				// Pass was renamed kind-to-name → symbol-to-field in 80ee7ad9
				// (passes 1+3 merged into one symbol-to-field pass + fixed-point loop).
				expect(calls.some((c) => c.includes('skipped symbol-to-field on foo'))).toBe(true);
			} finally {
				if (savedQuiet !== undefined) process.env.SMTREE_QUIET = savedQuiet;
			}
		});

		it('numbers duplicate references — same kind appears multiple times', () => {
			// Tree-sitter records field tags per-occurrence; the validator
			// and downstream codegen need distinct field names to route each
			// child correctly. The legacy behavior left duplicates bare,
			// which lost positional information; numbered suffixes
			// (`<name>1`, `<name>2`, …) preserve it.
			const input = mkGrammar({
				binary_expr: {
					type: SEQ,
					members: [
						{ type: SYMBOL, name: 'expression' },
						{ type: STRING, value: '+' },
						{ type: SYMBOL, name: 'expression' }
					]
				}
			});
			const out = runEnrich(input);
			const rule = out.grammar.rules.binary_expr as {
				type: 'SEQ';
				members: Rule[];
			};
			expect(rule.members[0]).toMatchObject({
				type: 'FIELD',
				name: 'expression1',
				content: { type: 'SYMBOL', name: 'expression' }
			});
			expect(readAnnotations(rule.members[0])?.fieldSource).toBe('enriched');
			expect(rule.members[2]).toMatchObject({
				type: 'FIELD',
				name: 'expression2',
				content: { type: 'SYMBOL', name: 'expression' }
			});
			expect(readAnnotations(rule.members[2])?.fieldSource).toBe('enriched');
		});

		it('fields both the leading and repeated occurrence of a separated-list element with the same name', () => {
			// python `dotted_name: prec(1, sep1($.identifier, '.'))` =
			//   `seq($.identifier, repeat(seq('.', $.identifier)))`.
			// `fieldSeparatedListElements` fields BOTH the leading and the
			// repeat's per-iteration occurrence with the SAME name — tree-sitter
			// merges same-named fields at different positions into one
			// array-valued field, so `import a.b.c` reads back as a single
			// `identifier: [a, b, c]` field rather than splitting across
			// field/children storage (verified against python's real
			// `dotted_name` via probe-kind).
			const input = mkGrammar({
				dotted_name: {
					type: SEQ,
					members: [
						{ type: SYMBOL, name: 'identifier' },
						{
							type: REPEAT,
							content: {
								type: SEQ,
								members: [
									{ type: STRING, value: '.' },
									{ type: SYMBOL, name: 'identifier' }
								]
							}
						}
					]
				}
			});
			const out = runEnrich(input);
			const rule = out.grammar.rules.dotted_name as {
				type: 'SEQ';
				members: Rule[];
			};
			expect(rule.members[0]).toMatchObject({
				type: 'FIELD',
				name: 'identifier',
				content: { type: 'SYMBOL', name: 'identifier' }
			});
			const repeatContent = (rule.members[1] as unknown as { content: { members: Rule[] } }).content;
			expect(repeatContent.members[1]).toMatchObject({
				type: 'FIELD',
				name: 'identifier',
				content: { type: 'SYMBOL', name: 'identifier' }
			});
		});

		it('mints the element choice of a separated list as a supertype with the fielded arm as its own kind, so the list fields uniformly', () => {
			const element = (): Rule<'evaluate'> =>
				({
					type: CHOICE,
					members: [
						{ type: FIELD, name: 'name', content: { type: SYMBOL, name: '_name' } },
						{ type: SYMBOL, name: 'assignment' }
					]
				}) as Rule<'evaluate'>;
			const input = mkGrammar({
				_elems: {
					type: SEQ,
					members: [
						element(),
						{ type: REPEAT, content: { type: SEQ, members: [{ type: STRING, value: ',' }, element()] } },
						{ type: OPTIONAL, content: { type: STRING, value: ',' } }
					]
				} as Rule<'evaluate'>,
				_name: { type: STRING, value: 'x' } as Rule<'evaluate'>,
				assignment: { type: STRING, value: 'y' } as Rule<'evaluate'>
			});
			const rules = runEnrich(input).grammar.rules;
			const body = JSON.stringify(rules._elems);
			expect(body).toContain('"name":"item"');
			expect(body).toContain('"name":"_elems_element"');
			expect(body).not.toContain('"name":"name"');
			expect(rules.elems_element_name).toMatchObject({ type: FIELD, name: 'name', content: { type: SYMBOL, name: '_name' } });
		});

		it('reads a terminated list whose last element is an optional of several arms, as tree-sitter builds choice(a, b, blank())', () => {
			const element = (): Rule<'evaluate'> => ({ type: CHOICE, members: [{ type: SYMBOL, name: 'a' }, { type: SYMBOL, name: 'b' }] }) as Rule<'evaluate'>;
			const input = mkGrammar({
				items: {
					type: SEQ,
					members: [
						{ type: SEQ, members: [element(), { type: STRING, value: ';' }] },
						{ type: REPEAT, content: { type: SEQ, members: [element(), { type: STRING, value: ';' }] } },
						{ type: CHOICE, members: [{ type: SYMBOL, name: 'a' }, { type: SYMBOL, name: 'b' }, { type: 'BLANK' }] }
					]
				} as Rule<'evaluate'>,
				a: { type: STRING, value: 'a' } as Rule<'evaluate'>,
				b: { type: STRING, value: 'b' } as Rule<'evaluate'>
			});
			const tail = (runEnrich(input).grammar.rules.items as { members: Rule<'evaluate'>[] }).members[2];
			expect(tail).toMatchObject({ type: CHOICE, members: [{}, { type: 'BLANK' }] });
			expect((tail as { members: unknown[] }).members).toHaveLength(2);
		});

		it('leaves a separated list alone when its element may be absent, so the span field keeps the holes', () => {
			const element = (): Rule<'evaluate'> =>
				({
					type: OPTIONAL,
					content: {
						type: CHOICE,
						members: [
							{ type: SYMBOL, name: 'expression' },
							{ type: SYMBOL, name: 'spread_element' }
						]
					}
				}) as Rule<'evaluate'>;
			const input = mkGrammar({
				array: {
					type: SEQ,
					members: [
						{ type: STRING, value: '[' },
						element(),
						{ type: REPEAT, content: { type: SEQ, members: [{ type: STRING, value: ',' }, element()] } },
						{ type: STRING, value: ']' }
					]
				} as Rule<'evaluate'>,
				expression: { type: STRING, value: 'x' } as Rule<'evaluate'>,
				spread_element: { type: STRING, value: 'y' } as Rule<'evaluate'>
			});
			const body = JSON.stringify(runEnrich(input).grammar.rules.array);
			expect(body).not.toContain('"FIELD"');
		});

		it('leaves a separated list alone when its element is a prec-wrapped optional', () => {
			const element = (): Rule<'evaluate'> =>
				({
					type: 'PREC',
					value: 1,
					content: {
						type: OPTIONAL,
						content: {
							type: CHOICE,
							members: [
								{ type: SYMBOL, name: 'expression' },
								{ type: SYMBOL, name: 'spread_element' }
							]
						}
					}
				}) as unknown as Rule<'evaluate'>;
			const input = mkGrammar({
				array: {
					type: SEQ,
					members: [
						{ type: STRING, value: '[' },
						element(),
						{ type: REPEAT, content: { type: SEQ, members: [{ type: STRING, value: ',' }, element()] } },
						{ type: STRING, value: ']' }
					]
				} as Rule<'evaluate'>,
				expression: { type: STRING, value: 'x' } as Rule<'evaluate'>,
				spread_element: { type: STRING, value: 'y' } as Rule<'evaluate'>
			});
			const body = JSON.stringify(runEnrich(input).grammar.rules.array);
			expect(body).not.toContain('"FIELD"');
		});

		it('skips hidden-kind references (leading underscore)', () => {
			const input = mkGrammar({
				foo: {
					type: SEQ,
					members: [
						{ type: SYMBOL, name: '_statement' },
						{ type: STRING, value: ';' }
					]
				}
			});
			const out = runEnrich(input);
			const rule = out.grammar.rules.foo as { type: 'SEQ'; members: Rule[] };
			// Hidden kind stays bare — semmetree Link handles alias resolution
			expect(rule.members[0]).toMatchObject({
				type: 'SYMBOL',
				name: '_statement'
			});
		});

		it('leaves existing field wrappers in place', () => {
			const input = mkGrammar({
				assign: {
					type: SEQ,
					members: [
						{
							type: FIELD,
							name: 'left',
							content: { type: SYMBOL, name: 'expression' }
						},
						{ type: STRING, value: '=' },
						{ type: SYMBOL, name: 'rhs' }
					]
				}
			});
			const out = runEnrich(input);
			const rule = out.grammar.rules.assign as { type: 'SEQ'; members: Rule[] };
			// Existing field preserved
			expect(rule.members[0]).toMatchObject({ type: 'FIELD', name: 'left' });
			// rhs promoted
			expect(rule.members[2]).toMatchObject({
				type: 'FIELD',
				name: 'rhs'
			});
			expect(readAnnotations(rule.members[2])?.fieldSource).toBe('enriched');
		});
	});

	describe('optional keyword-prefix promotion (pass 2)', () => {
		it('promotes optional(identifier-shaped string) to optional(field)', () => {
			const input = mkGrammar({
				function_definition: {
					type: SEQ,
					members: [
						{ type: OPTIONAL, content: { type: STRING, value: 'async' } },
						{ type: STRING, value: 'def' },
						{ type: SYMBOL, name: 'name' }
					]
				}
			});
			const out = runEnrich(input);
			const rule = out.grammar.rules.function_definition as {
				type: 'SEQ';
				members: Rule[];
			};
			// optional(field('<kw>', SYMBOL(_kw_<kw>))) —
			// the FIELD's content is a synthesized SYMBOL reference so
			// tree-sitter's normalizer preserves it. The field is named by
			// the keyword itself; the `_kw_`
			// prefix is the reserved-namespace convention shared with
			// dsl/primitives/field.ts and dsl/wire/wire.ts.
			expect(rule.members[0]).toMatchObject({
				type: 'OPTIONAL',
				content: {
					type: 'FIELD',
					name: 'async',
					content: { type: 'SYMBOL', name: '_kw_async' }
				}
			});
			expect(
				readAnnotations((rule.members[0] as { content?: { type: string } }).content)?.fieldSource
			).toBe('enriched');
			// 'def' is NOT promoted — bare leading literal, only the
			// optional variant is handled (spec 006 restriction).
			expect(rule.members[1]).toMatchObject({ type: 'STRING', value: 'def' });
		});

		it('does not promote non-identifier-shaped literals', () => {
			const input = mkGrammar({
				conditional: {
					type: SEQ,
					members: [
						{ type: OPTIONAL, content: { type: STRING, value: '::' } },
						{ type: SYMBOL, name: 'path' }
					]
				}
			});
			const out = runEnrich(input);
			const rule = out.grammar.rules.conditional as {
				type: 'SEQ';
				members: Rule[];
			};
			// '::' is punctuation — untouched
			expect(rule.members[0]).toMatchObject({
				type: 'OPTIONAL',
				content: { type: 'STRING', value: '::' }
			});
		});

		it('skips when a field with the same name already exists, and notes it on stdout', () => {
			const savedQuiet = process.env.SMTREE_QUIET;
			delete process.env.SMTREE_QUIET;
			try {
				const stdoutSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
				const input = mkGrammar({
					decorated_fn: {
						type: SEQ,
						members: [
							{
								type: FIELD,
								name: 'async',
								content: { type: STRING, value: 'async' }
							},
							{ type: OPTIONAL, content: { type: STRING, value: 'async' } }
						]
					}
				});
				const out = runEnrich(input);
				const rule = out.grammar.rules.decorated_fn as {
					type: 'SEQ';
					members: Rule[];
				};
				// Second member stays unpromoted — `async` collides
				// with the existing FIELD on member 0.
				expect(rule.members[1]).toMatchObject({
					type: 'OPTIONAL',
					content: { type: 'STRING', value: 'async' }
				});
				const calls = stdoutSpy.mock.calls.map((c) => String(c[0]));
				expect(calls.some((c) => c.includes('skipped optional-keyword-prefix on decorated_fn'))).toBe(true);
			} finally {
				if (savedQuiet !== undefined) process.env.SMTREE_QUIET = savedQuiet;
			}
		});

		it('reuses an existing base-grammar rule at `_kw_<x>` instead of minting a duplicate', () => {
			const input = mkGrammar({
				_kw_async: { type: STRING, value: 'async' },
				function_definition: {
					type: SEQ,
					members: [
						{ type: OPTIONAL, content: { type: STRING, value: 'async' } },
						{ type: STRING, value: 'function' },
						{ type: SYMBOL, name: 'name' }
					]
				}
			});
			const out = runEnrich(input);
			const rule = out.grammar.rules.function_definition as { type: 'SEQ'; members: Rule[] };
			expect(rule.members[0]).toMatchObject({
				type: 'OPTIONAL',
				content: {
					type: 'FIELD',
					name: 'async',
					content: { type: 'SYMBOL', name: '_kw_async' }
				}
			});
			// The pre-existing base-grammar rule is untouched, not replaced —
			// confirms reuse rather than a mint-over-it.
			expect(out.grammar.rules._kw_async).toMatchObject({ type: 'STRING', value: 'async' });
		});

		it('declines the promotion when an existing `_kw_<x>` rule has different content, and notes it on stdout', () => {
			const savedQuiet = process.env.SMTREE_QUIET;
			delete process.env.SMTREE_QUIET;
			try {
				const stdoutSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
				const input = mkGrammar({
					_kw_async: { type: STRING, value: 'unrelated_content' },
					function_definition: {
						type: SEQ,
						members: [
							{ type: OPTIONAL, content: { type: STRING, value: 'async' } },
							{ type: STRING, value: 'function' },
							{ type: SYMBOL, name: 'name' }
						]
					}
				});
				const out = runEnrich(input);
				const rule = out.grammar.rules.function_definition as { type: 'SEQ'; members: Rule[] };
				// Left unpromoted — the reserved name collides with unrelated content.
				expect(rule.members[0]).toMatchObject({
					type: 'OPTIONAL',
					content: { type: 'STRING', value: 'async' }
				});
				// The colliding base-grammar rule is untouched, not overwritten.
				expect(out.grammar.rules._kw_async).toMatchObject({ type: 'STRING', value: 'unrelated_content' });
				const calls = stdoutSpy.mock.calls.map((c) => String(c[0]));
				expect(
					calls.some(
						(c) =>
							c.includes('skipped optional-keyword-prefix on function_definition') &&
							c.includes("rule '_kw_async' already exists in base.grammar.rules with different content")
					)
				).toBe(true);
			} finally {
				if (savedQuiet !== undefined) process.env.SMTREE_QUIET = savedQuiet;
			}
		});

		it('recurses into choice members', () => {
			const input = mkGrammar({
				stmt: {
					type: CHOICE,
					members: [
						{
							type: SEQ,
							members: [
								{ type: OPTIONAL, content: { type: STRING, value: 'let' } },
								{ type: SYMBOL, name: 'binding' }
							]
						},
						{
							type: SEQ,
							members: [
								{
									type: OPTIONAL,
									content: { type: STRING, value: 'const' }
								},
								{ type: SYMBOL, name: 'binding' }
							]
						}
					]
				}
			});
			const out = runEnrich(input);
			// Structured multi-slot choice arms are group-lifted by
			// mintStructuredChoiceArm into synthesized visible rules
			// referenced by symbol — the promotion recurses into
			// the arms FIRST and lands inside the lifted rules, each
			// `optional('<kw>')` becoming
			// `optional(field('<kw>', $._kw_<kw>))`.
			const rule = out.grammar.rules.stmt as {
				type: 'CHOICE';
				members: Array<{ type: 'SYMBOL'; name: string }>;
			};
			expect(rule.members[0]).toMatchObject({ type: 'SYMBOL', name: 'stmt_arm1' });
			expect(rule.members[1]).toMatchObject({ type: 'SYMBOL', name: 'stmt_arm2' });
			const group1 = out.grammar.rules.stmt_arm1 as { type: 'SEQ'; members: Rule[] };
			const group2 = out.grammar.rules.stmt_arm2 as { type: 'SEQ'; members: Rule[] };
			expect(group1.members[0]).toMatchObject({
				type: 'OPTIONAL',
				content: { type: 'FIELD', name: 'let' }
			});
			expect(group2.members[0]).toMatchObject({
				type: 'OPTIONAL',
				content: { type: 'FIELD', name: 'const' }
			});
		});

		it('recurses into nested wrappers (optional/repeat)', () => {
			const input = mkGrammar({
				block: {
					type: REPEAT,
					content: {
						type: SEQ,
						members: [
							{ type: OPTIONAL, content: { type: STRING, value: 'pub' } },
							{ type: SYMBOL, name: 'item' }
						]
					}
				}
			});
			const out = runEnrich(input);
			// The promoted marker makes the repeated element a two-slot seq, so
			// it is lifted into a visible group that keeps each marker paired
			// with its item; the promotion lives in the group body.
			const rule = out.grammar.rules.block as { type: 'REPEAT'; content: { type: 'SYMBOL'; name: string } };
			expect(rule.content.type).toBe('SYMBOL');
			const group = out.grammar.rules[rule.content.name] as { type: 'SEQ'; members: Rule[] };
			expect(group.type).toBe('SEQ');
			expect(group.members[0]).toMatchObject({
				type: 'OPTIONAL',
				content: { type: 'FIELD', name: 'pub' }
			});
		});

		it('descends through prec(...) wrappers (rust closure_expression)', () => {
			// closure_expression: prec(closure, seq(
			//   optional('static'), optional('async'), optional('move'),
			//   field('parameters', ...), ...))
			// Without prec descent, the optional puncts inside the prec'd
			// seq would NOT be auto-promoted at the codegen surface.
			const input = mkGrammar({
				closure_expression: {
					type: 'PREC',
					value: 1,
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'OPTIONAL',
								content: { type: 'STRING', value: 'static' }
							},
							{ type: 'OPTIONAL', content: { type: 'STRING', value: 'async' } },
							{ type: 'OPTIONAL', content: { type: 'STRING', value: 'move' } },
							{ type: 'SYMBOL', name: 'parameters' }
						]
					}
				} as unknown as Rule
			});
			const out = runEnrich(input);
			const rule = out.grammar.rules.closure_expression as unknown as {
				type: 'PREC';
				value: number;
				content: { type: 'SEQ'; members: Rule[] };
			};
			// prec wrapper preserved (we ride the wrapper back on top, not strip it).
			expect(rule.type).toBe('PREC');
			expect(rule.value).toBe(1);
			// Each optional-keyword promoted as `<token>`.
			expect(rule.content.members[0]).toMatchObject({
				type: 'OPTIONAL',
				content: { type: 'FIELD', name: 'static' }
			});
			expect(rule.content.members[1]).toMatchObject({
				type: 'OPTIONAL',
				content: { type: 'FIELD', name: 'async' }
			});
			expect(rule.content.members[2]).toMatchObject({
				type: 'OPTIONAL',
				content: { type: 'FIELD', name: 'move' }
			});
		});

		it('descends through prec.left(...) wrappers (python for_in_clause)', () => {
			// for_in_clause: prec.left(seq(optional('async'), 'for', ...)).
			const input = mkGrammar({
				for_in_clause: {
					type: 'PREC_LEFT',
					value: 1,
					content: {
						type: 'SEQ',
						members: [
							{ type: 'OPTIONAL', content: { type: 'STRING', value: 'async' } },
							{ type: 'STRING', value: 'for' },
							{ type: 'SYMBOL', name: 'pattern' }
						]
					}
				} as unknown as Rule
			});
			const out = runEnrich(input);
			const rule = out.grammar.rules.for_in_clause as unknown as {
				type: 'PREC_LEFT';
				value: number;
				content: { type: 'SEQ'; members: Rule[] };
			};
			expect(rule.type).toBe('PREC_LEFT');
			expect(rule.content.members[0]).toMatchObject({
				type: 'OPTIONAL',
				content: { type: 'FIELD', name: 'async' }
			});
		});

		it('descends through prec.right(...) wrappers (ts assignment_expression)', () => {
			// assignment_expression: prec.right('assign', seq(
			//   optional('using'), field('left', ...), '=', field('right', ...)))
			const input = mkGrammar({
				assignment_expression: {
					type: 'PREC_RIGHT',
					value: 'assign',
					content: {
						type: 'SEQ',
						members: [
							{ type: 'OPTIONAL', content: { type: 'STRING', value: 'using' } },
							{
								type: 'FIELD',
								name: 'left',
								content: { type: 'SYMBOL', name: 'expression' }
							},
							{ type: 'STRING', value: '=' },
							{
								type: 'FIELD',
								name: 'right',
								content: { type: 'SYMBOL', name: 'expression' }
							}
						]
					}
				} as unknown as Rule
			});
			const out = runEnrich(input);
			const rule = out.grammar.rules.assignment_expression as unknown as {
				type: 'PREC_RIGHT';
				value: string;
				content: { type: 'SEQ'; members: Rule[] };
			};
			expect(rule.type).toBe('PREC_RIGHT');
			expect(rule.content.members[0]).toMatchObject({
				type: 'OPTIONAL',
				content: { type: 'FIELD', name: 'using' }
			});
			// Existing `field('left', ...)` and `field('right', ...)` untouched.
			expect(rule.content.members[1]).toMatchObject({
				type: 'FIELD',
				name: 'left'
			});
			expect(rule.content.members[3]).toMatchObject({
				type: 'FIELD',
				name: 'right'
			});
		});

		it('descends through prec.dynamic(...) wrappers', () => {
			const input = mkGrammar({
				dyn_rule: {
					type: 'PREC_DYNAMIC',
					value: 5,
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'OPTIONAL',
								content: { type: 'STRING', value: 'extern' }
							},
							{ type: 'SYMBOL', name: 'body' }
						]
					}
				} as unknown as Rule
			});
			const out = runEnrich(input);
			const rule = out.grammar.rules.dyn_rule as unknown as {
				type: 'PREC_DYNAMIC';
				value: number;
				content: { type: 'SEQ'; members: Rule[] };
			};
			expect(rule.type).toBe('PREC_DYNAMIC');
			expect(rule.content.members[0]).toMatchObject({
				type: 'OPTIONAL',
				content: { type: 'FIELD', name: 'extern' }
			});
		});

		describe('a minted body carries the static precedence its steps had in place, and no dynamic precedence', () => {
			const namedArgument = (outer: Rule<'evaluate'>['type'], outerValue: number): Rule<'evaluate'> =>
				({
					type: outer,
					value: outerValue,
					content: {
						type: SEQ,
						members: [
							{
								type: CHOICE,
								members: [
									{
										type: 'PREC',
										value: 2,
										content: {
											type: SEQ,
											members: [
												{ type: FIELD, name: 'name', content: { type: SYMBOL, name: 'identifier' } },
												{ type: CHOICE, members: [{ type: STRING, value: ':' }, { type: STRING, value: '=' }] }
											]
										}
									},
									{ type: 'BLANK' }
								]
							},
							{ type: SYMBOL, name: 'expression' }
						]
					}
				}) as unknown as Rule<'evaluate'>;
			const listUnder = (wrap: (content: Rule<'evaluate'>) => Rule<'evaluate'>): Rule<'evaluate'> =>
				wrap({
					type: SEQ,
					members: [
						{ type: SYMBOL, name: 'a' },
						{
							type: REPEAT,
							content: {
								type: SEQ,
								members: [
									{ type: STRING, value: ',' },
									{ type: FIELD, name: 'x', content: { type: SYMBOL, name: 'b' } },
									{ type: FIELD, name: 'y', content: { type: SYMBOL, name: 'c' } }
								]
							}
						}
					]
				} as Rule<'evaluate'>);
			const prec = (type: string, value: number) => (content: Rule<'evaluate'>) => ({ type, value, content }) as unknown as Rule<'evaluate'>;

			it('gives a stacked arm its static precedence and leaves the dynamic one on the reference', () => {
				const arm = (keyword: string): Rule<'evaluate'> =>
					({
						type: SEQ,
						members: [
							{ type: OPTIONAL, content: { type: STRING, value: keyword } },
							{ type: SYMBOL, name: 'binding' }
						]
					}) as Rule<'evaluate'>;
				const out = runEnrich(
					mkGrammar({
						stmt: {
							type: CHOICE,
							members: [
								{ type: 'PREC', value: 1, content: arm('let') },
								{ type: 'PREC', value: -3, content: { type: 'PREC_DYNAMIC', value: -1, content: arm('const') } }
							]
						} as unknown as Rule<'evaluate'>
					})
				);
				expect(out.grammar.rules.stmt_arm1).toMatchObject({ type: 'PREC', value: 1, content: { type: 'SEQ' } });
				expect(out.grammar.rules.stmt_arm2).toMatchObject({ type: 'PREC', value: -3, content: { type: 'SEQ' } });
				expect((out.grammar.rules.stmt as unknown as { members: Rule[] }).members[1]).toMatchObject({
					type: 'PREC',
					value: -3,
					content: { type: 'PREC_DYNAMIC', value: -1, content: { type: 'SYMBOL', name: 'stmt_arm2' } }
				});
			});

			it("gives an arm the innermost number when the owner's precedence is separated from it by a sequence", () => {
				const out = runEnrich(mkGrammar({ argument: namedArgument('PREC', -1) }));
				expect(out.grammar.rules.argument_arm).toMatchObject({ type: 'PREC', value: 2, content: { type: 'SEQ' } });
			});

			it("keeps an outer associativity under an inner precedence that sets none", () => {
				const out = runEnrich(mkGrammar({ argument: namedArgument('PREC_LEFT', -1) }));
				expect(out.grammar.rules.argument_arm).toMatchObject({ type: 'PREC_LEFT', value: 2, content: { type: 'SEQ' } });
			});

			it('leaves a group minted under a dynamic precedence alone bare', () => {
				const out = runEnrich(mkGrammar({ list: listUnder(prec('PREC_DYNAMIC', 2)) }));
				expect(out.grammar.rules.list_group).toMatchObject({ type: 'SEQ' });
			});

			it('gives a group minted under a static and a dynamic precedence the static one alone', () => {
				const out = runEnrich(mkGrammar({ list: listUnder((content) => prec('PREC', 1)(prec('PREC_DYNAMIC', 2)(content))) }));
				expect(out.grammar.rules.list_group).toMatchObject({ type: 'PREC', value: 1, content: { type: 'SEQ' } });
			});

			it('merges directly nested wrappers as tree-sitter does, the outer value winning', () => {
				const out = runEnrich(mkGrammar({ list: listUnder((content) => prec('PREC_LEFT', 7)(prec('PREC_RIGHT', 2)(content))) }));
				expect(out.grammar.rules.list_group).toMatchObject({ type: 'PREC_LEFT', value: 7, content: { type: 'SEQ' } });
			});

			it('gives a directly nested associativity with no number the outer number', () => {
				const out = runEnrich(mkGrammar({ list: listUnder((content) => prec('PREC', 7)(prec('PREC_LEFT', 0)(content))) }));
				expect(out.grammar.rules.list_group).toMatchObject({ type: 'PREC_LEFT', value: 7, content: { type: 'SEQ' } });
			});

			it('merges two wrappers a field sits between, as tree-sitter does', () => {
				const fielded = (content: Rule<'evaluate'>) => ({ type: FIELD, name: 'f', content: prec('PREC', 2)(content) }) as unknown as Rule<'evaluate'>;
				const out = runEnrich(mkGrammar({ list: listUnder((content) => prec('PREC', 7)(fielded(content))) }));
				const minted = Object.keys(out.grammar.rules).filter((name) => name.startsWith('list_'));
				expect(minted.map((name) => out.grammar.rules[name])).toEqual([expect.objectContaining({ type: 'PREC', value: 7 })]);
			});

			it("keeps a minted body's own precedence over an owner's precedence a sequence separates from it", () => {
				const pair = {
					type: SEQ,
					members: [
						{ type: STRING, value: ',' },
						{ type: FIELD, name: 'x', content: { type: SYMBOL, name: 'b' } },
						{ type: FIELD, name: 'y', content: { type: SYMBOL, name: 'c' } }
					]
				};
				const list = prec('PREC', 1)({
					type: SEQ,
					members: [{ type: SYMBOL, name: 'a' }, { type: OPTIONAL, content: { type: 'PREC', value: 5, content: pair } }]
				} as unknown as Rule<'evaluate'>);
				const out = runEnrich(mkGrammar({ list }));
				const minted = Object.keys(out.grammar.rules).filter((name) => name.startsWith('list_'));
				expect(minted.map((name) => out.grammar.rules[name])).toEqual([expect.objectContaining({ type: 'PREC', value: 5 })]);
			});
		});

		it('respects pre-existing field-name claims on the inner seq of a prec wrapper', () => {
			// prec-wrapped seq with an existing `field('async', ...)`
			// on a sibling position — the optional('async') below MUST be
			// skipped (collision) instead of silently double-binding the name.
			const savedQuiet = process.env.SMTREE_QUIET;
			delete process.env.SMTREE_QUIET;
			try {
				const stdoutSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
				const input = mkGrammar({
					wrapped: {
						type: 'PREC',
						value: 1,
						content: {
							type: 'SEQ',
							members: [
								{
									type: 'FIELD',
									name: 'async',
									content: { type: 'STRING', value: 'async' }
								},
								{ type: 'OPTIONAL', content: { type: 'STRING', value: 'async' } }
							]
						}
					} as unknown as Rule
				});
				const out = runEnrich(input);
				const rule = out.grammar.rules.wrapped as unknown as {
					type: 'PREC';
					content: { type: 'SEQ'; members: Rule[] };
				};
				// Second member stays unpromoted — collision with member 0.
				expect(rule.content.members[1]).toMatchObject({
					type: 'OPTIONAL',
					content: { type: 'STRING', value: 'async' }
				});
				const calls = stdoutSpy.mock.calls.map((c) => String(c[0]));
				expect(calls.some((c) => c.includes('skipped optional-keyword-prefix on wrapped'))).toBe(true);
			} finally {
				if (savedQuiet !== undefined) process.env.SMTREE_QUIET = savedQuiet;
			}
		});
	});

	describe('non-seq rules', () => {
		it('labels the arms of a choice rule and changes nothing else', () => {
			const input = mkGrammar({
				expr: {
					type: CHOICE,
					members: [
						{ type: SYMBOL, name: 'a' },
						{ type: SYMBOL, name: 'b' }
					]
				}
			});
			const out = runEnrich(input);
			const label = (variant: string) => ({ annotations: { definedBy: 'enrich', variant, variantOf: 'expr' } });
			expect(out.grammar.rules.expr).toEqual({
				type: CHOICE,
				members: [
					{ type: SYMBOL, name: 'a', ...label('a') },
					{ type: SYMBOL, name: 'b', ...label('b') }
				]
			});
		});

		it('passes through bare symbol rules unchanged', () => {
			const input = mkGrammar({
				alias_rule: { type: SYMBOL, name: 'target' }
			});
			const out = runEnrich(input);
			expect(out.grammar.rules.alias_rule).toEqual(input.grammar.rules.alias_rule);
		});
	});

	describe('field-enum synthesis', () => {
		it('detects enum from choice of strings and synthesizes hidden enum rule', () => {
			const input = mkGrammar({
				binary_expression: {
					type: SEQ,
					members: [
						{ type: FIELD, name: 'left', content: { type: SYMBOL, name: 'identifier' } },
						{
							type: FIELD,
							name: 'operator',
							content: {
								type: CHOICE,
								members: [
									{ type: STRING, value: '+' },
									{ type: STRING, value: '-' },
									{ type: STRING, value: '*' },
									{ type: STRING, value: '/' }
								]
							}
						},
						{ type: FIELD, name: 'right', content: { type: SYMBOL, name: 'identifier' } }
					]
				},
				identifier: { type: SYMBOL, name: 'identifier' }
			});
			const out = runEnrich(input);
			const binExpr = out.grammar.rules.binary_expression as { type: 'SEQ'; members: Rule[] };
			const operatorField = binExpr.members.find(
				(m) => (m as { type: string; name?: string }).type === 'FIELD' && (m as { name?: string }).name === 'operator'
			) as { type: 'FIELD'; name: string; content: Rule } | undefined;
			// Field content is now a SymbolRule pointing to the synthesized kind.
			expect(operatorField!.content).toEqual({ type: 'SYMBOL', name: '_binary_expression_operator' });
			// The synthesized enum rule exists in the enriched rules bag as the plain
			// choice: wire inlines it, so no precedence ranks it against other uses
			// of the same literal.
			expect(out.grammar.rules._binary_expression_operator).toEqual({
				type: 'CHOICE',
				members: ['+', '-', '*', '/'].map((value) => ({
					type: 'STRING',
					value,
					annotations: { definedBy: 'enrich', variantOf: '_binary_expression_operator' }
				}))
			});
		});

		it('reuses an existing rule with an identical member set instead of minting a duplicate', () => {
			const input = mkGrammar({
				accessibility_modifier: {
					type: CHOICE,
					members: [
						{ type: STRING, value: 'public' },
						{ type: STRING, value: 'private' },
						{ type: STRING, value: 'protected' }
					]
				},
				public_field_definition: {
					type: FIELD,
					name: 'modifier',
					content: {
						type: CHOICE,
						members: [
							{ type: STRING, value: 'public' },
							{ type: STRING, value: 'private' },
							{ type: STRING, value: 'protected' }
						]
					}
				}
			});
			const out = runEnrich(input);
			const field = out.grammar.rules.public_field_definition as { type: 'FIELD'; content: Rule };
			// Reuses the pre-existing VISIBLE rule directly -- no new
			// `_public_field_definition_modifier` (or similarly prefixed)
			// duplicate gets minted alongside it.
			expect(field.content).toEqual({ type: 'SYMBOL', name: 'accessibility_modifier' });
			expect(Object.keys(out.grammar.rules)).not.toContain('_public_field_definition_modifier');
		});
	});

	describe('visible-group naming', () => {
		it('names a visible group after its wrapping field when one exists at enrich time', () => {
			const input = mkGrammar({
				call: {
					type: FIELD,
					name: 'body',
					content: {
						type: OPTIONAL,
						content: {
							type: SEQ,
							members: [
								{ type: SYMBOL, name: 'a' },
								{ type: SYMBOL, name: 'b' }
							]
						}
					}
				},
				a: { type: STRING, value: 'a' },
				b: { type: STRING, value: 'b' }
			});
			const out = runEnrich(input);
			// Named after the field it fills (`call_body`), not an opaque
			// `_call_group1` ordinal.
			expect(out.grammar.rules.call_body).toMatchObject({
				type: 'SEQ',
				members: [
					{ type: 'SYMBOL', name: 'a' },
					{ type: 'SYMBOL', name: 'b' }
				]
			});
			expect(out.grammar.rules._call_group1).toBeUndefined();
			expect(out.grammar.rules.call_group1).toBeUndefined();
			const field = out.grammar.rules.call as { type: 'FIELD'; content: Rule };
			expect(field.content).toMatchObject({
				type: 'OPTIONAL',
				content: { type: 'SYMBOL', name: 'call_body' }
			});
		});

		it('falls back to the ordinal name when the wrapping field name collides with an existing rule', () => {
			const input = mkGrammar({
				call: {
					type: FIELD,
					name: 'body',
					content: {
						type: OPTIONAL,
						content: {
							type: SEQ,
							members: [
								{ type: SYMBOL, name: 'a' },
								{ type: SYMBOL, name: 'b' }
							]
						}
					}
				},
				// Collides with the field-derived name `call_body`.
				call_body: { type: STRING, value: 'unrelated' },
				a: { type: STRING, value: 'a' },
				b: { type: STRING, value: 'b' }
			});
			const out = runEnrich(input);
			expect(out.grammar.rules.call_group).toMatchObject({
				type: 'SEQ',
				members: [
					{ type: 'SYMBOL', name: 'a' },
					{ type: 'SYMBOL', name: 'b' }
				]
			});
			// The pre-existing colliding rule is untouched.
			expect(out.grammar.rules.call_body).toMatchObject({ type: 'STRING', value: 'unrelated' });
		});

		it('names a visible group after its wrapping field for optional(choice(...)) content, not just optional(seq(...))', () => {
			// `optional(seq(...))` is peeled to the seq body before the mint path
			// below ever runs (a separate branch above this one) — this covers the
			// sibling case: a non-seq (CHOICE) body directly inside the field's
			// optional, which reaches mintStructuredChoiceArm via the "optional
			// position with a non-seq body" path and must carry the same
			// enclosing-field name through. Both choice arms are symbol-bearing
			// (matching rust's real `attribute`: `optional(choice(seq('=', value),
			// arguments))`) so the choice has two real slots and isn't collapsed
			// to a single inline-safe slot before reaching the outer arm mint.
			const input = mkGrammar({
				call: {
					type: FIELD,
					name: 'body',
					content: {
						type: OPTIONAL,
						content: {
							type: CHOICE,
							members: [
								{
									type: SEQ,
									members: [
										{ type: STRING, value: '=' },
										{ type: SYMBOL, name: 'value' }
									]
								},
								{ type: SYMBOL, name: 'arguments' }
							]
						}
					}
				},
				value: { type: STRING, value: 'v' },
				arguments: { type: STRING, value: 'args' }
			});
			const out = runEnrich(input);
			expect(out.grammar.rules.call_body).toBeDefined();
			expect(out.grammar.rules._call_group1).toBeUndefined();
			expect(out.grammar.rules.call_group1).toBeUndefined();
		});

		it('falls back to the ordinal when a DIFFERENT group body already claimed the field-derived name', () => {
			// Two distinct choice arms under the same parent each wrap a
			// STRUCTURALLY DIFFERENT optional(seq(...)) in field('body', ...) —
			// both compute the same candidate name `call_body`. The first claims
			// it; `rulesBag` alone can't see that (a synthesized hidden name only
			// ever lands in `clauseGroupRules`), so without checking
			// `clauseGroupRules` too, the second silently overwrites the first
			// arm's body instead of falling back to an ordinal.
			const input = mkGrammar({
				call: {
					type: CHOICE,
					members: [
						{
							type: SEQ,
							members: [
								{ type: STRING, value: 'k1' },
								{
									type: FIELD,
									name: 'body',
									content: {
										type: OPTIONAL,
										content: {
											type: SEQ,
											members: [
												{ type: SYMBOL, name: 'a' },
												{ type: SYMBOL, name: 'b' }
											]
										}
									}
								}
							]
						},
						{
							type: SEQ,
							members: [
								{ type: STRING, value: 'k2' },
								{
									type: FIELD,
									name: 'body',
									content: {
										type: OPTIONAL,
										content: {
											type: SEQ,
											members: [
												{ type: SYMBOL, name: 'c' },
												{ type: SYMBOL, name: 'd' }
											]
										}
									}
								}
							]
						}
					]
				},
				a: { type: STRING, value: 'a' },
				b: { type: STRING, value: 'b' },
				c: { type: STRING, value: 'c' },
				d: { type: STRING, value: 'd' }
			});
			const out = runEnrich(input);
			// The first arm's body claims `call_body` and keeps its own content.
			expect(out.grammar.rules.call_body).toMatchObject({
				type: 'SEQ',
				members: [
					{ type: 'SYMBOL', name: 'a' },
					{ type: 'SYMBOL', name: 'b' }
				]
			});
			// The second arm falls back to an ordinal instead of overwriting it.
			expect(out.grammar.rules.call_group).toMatchObject({
				type: 'SEQ',
				members: [
					{ type: 'SYMBOL', name: 'c' },
					{ type: 'SYMBOL', name: 'd' }
				]
			});
		});

		it('does not dedupe identical content registered under different ambient precedence', () => {
			// `rule_a`'s hoisted body sits under an enclosing PREC_LEFT wrapper;
			// `rule_b`'s body is byte-for-byte identical but has no such wrapper.
			// Deduping by the BARE content (ignoring the registered body's own
			// ambientPrec) would make whichever rule enriches first silently
			// donate — or withhold — its precedence to the other, since the
			// dedupe-hit path reuses the first-registered hidden rule's body
			// wholesale. The key must be computed on the REGISTERED body
			// (content + ambientPrec), not the bare content, so these two stay
			// distinct hidden rules.
			const sharedBody = {
				type: OPTIONAL,
				content: {
					type: SEQ,
					members: [
						{ type: SYMBOL, name: 'a' },
						{ type: SYMBOL, name: 'b' }
					]
				}
			};
			const input = mkGrammar({
				rule_a: {
					type: 'PREC_LEFT',
					value: -2,
					content: { type: FIELD, name: 'body', content: sharedBody }
				} as unknown as Rule<'evaluate'>,
				rule_b: {
					type: FIELD,
					name: 'body',
					content: sharedBody
				},
				a: { type: STRING, value: 'a' },
				b: { type: STRING, value: 'b' }
			});
			const out = runEnrich(input);
			expect(out.grammar.rules.rule_a_body).toMatchObject({
				type: 'PREC_LEFT',
				value: -2,
				content: {
					type: 'SEQ',
					members: [
						{ type: 'SYMBOL', name: 'a' },
						{ type: 'SYMBOL', name: 'b' }
					]
				}
			});
			expect(out.grammar.rules.rule_b_body).toMatchObject({
				type: 'SEQ',
				members: [
					{ type: 'SYMBOL', name: 'a' },
					{ type: 'SYMBOL', name: 'b' }
				]
			});
		});

		it('does NOT use a field name from a seq/choice member position (only the direct enclosing field)', () => {
			const input = mkGrammar({
				// `field('items', ...)` wraps a SEQ; the optional(seq(...)) inside
				// one of that seq's OWN members is a distinct position, not "the
				// field's content" as a whole, so it must fall back to `_group1`.
				call: {
					type: FIELD,
					name: 'items',
					content: {
						type: SEQ,
						members: [
							{ type: SYMBOL, name: 'head' },
							{
								type: OPTIONAL,
								content: {
									type: SEQ,
									members: [
										{ type: SYMBOL, name: 'a' },
										{ type: SYMBOL, name: 'b' }
									]
								}
							}
						]
					}
				},
				head: { type: STRING, value: 'head' },
				a: { type: STRING, value: 'a' },
				b: { type: STRING, value: 'b' }
			});
			const out = runEnrich(input);
			expect(out.grammar.rules.call_group).toMatchObject({
				type: 'SEQ',
				members: [
					{ type: 'SYMBOL', name: 'a' },
					{ type: 'SYMBOL', name: 'b' }
				]
			});
			expect(out.grammar.rules.call_items).toBeUndefined();
		});
	});
});
