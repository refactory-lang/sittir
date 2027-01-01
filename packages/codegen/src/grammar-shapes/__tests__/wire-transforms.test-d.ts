import { describe, it, expectTypeOf } from 'vitest';
import type rustBase from 'tree-sitter-rust/grammar.js';
import type pythonBase from 'tree-sitter-python/grammar.js';
import type { EnrichedGrammar } from '../../dsl/enrich.ts';
import type { IsPath } from '../path-type.ts';
import type { IsPreferencePath } from '../../dsl/primitives/preference-path.ts';
import { wire } from '../../dsl/wire/wire.ts';
import { field, variant, preference } from '../../dsl/index.ts';
import { alias, field as authoringField, role } from '../../dsl/dsl-authoring.ts';
import type { SymbolRule } from '@semmetree/model/grammar-json';
import type { ReplacingFn } from '@semmetree/model/transform';
import { emptyBase } from '../../__tests__/helpers/empty-base.ts';

type RustEnriched = EnrichedGrammar<typeof rustBase>['rules'];
type R<K extends keyof RustEnriched> = RustEnriched[K];
type PythonEnriched = EnrichedGrammar<typeof pythonBase>['rules'];
type Py<K extends keyof PythonEnriched> = PythonEnriched[K];

declare const enriched: EnrichedGrammar<typeof rustBase>;
declare const pythonEnriched: EnrichedGrammar<typeof pythonBase>;

describe('IsPath accepts what applyPath walks and rejects what it throws on', () => {
	it('index and negative index on a sequence are bounds-checked', () => {
		expectTypeOf<IsPath<R<'parameter'>, '1', never, RustEnriched>>().toEqualTypeOf<true>();
		expectTypeOf<IsPath<R<'parameter'>, '-1', never, RustEnriched>>().toEqualTypeOf<true>();
		expectTypeOf<IsPath<R<'parameter'>, '9', never, RustEnriched>>().toEqualTypeOf<false>();
		expectTypeOf<IsPath<R<'parameter'>, '-9', never, RustEnriched>>().toEqualTypeOf<false>();
	});

	it('a choice index is bounds-checked against the enriched shape, through the group lifts enrich makes', () => {
		expectTypeOf<IsPath<R<'or_pattern'>, '0/0', never, RustEnriched>>().toEqualTypeOf<true>();
		expectTypeOf<IsPath<R<'or_pattern'>, '1/1', never, RustEnriched>>().toEqualTypeOf<true>();
		expectTypeOf<IsPath<R<'or_pattern'>, '1/9', never, RustEnriched>>().toEqualTypeOf<false>();
		expectTypeOf<IsPath<R<'line_comment'>, '1/3', never, RustEnriched>>().toEqualTypeOf<true>();
	});

	it('wildcard descends into every member and needs one to accept the rest', () => {
		expectTypeOf<IsPath<R<'function_modifiers'>, '_', never, RustEnriched>>().toEqualTypeOf<true>();
		expectTypeOf<IsPath<R<'or_pattern'>, '_/1', never, RustEnriched>>().toEqualTypeOf<true>();
		expectTypeOf<IsPath<R<'or_pattern'>, '_/9', never, RustEnriched>>().toEqualTypeOf<false>();
	});

	it('a field segment names the field wrapper it sits on', () => {
		expectTypeOf<IsPath<R<'await_expression'>, '0/expression:', never, RustEnriched>>().toEqualTypeOf<true>();
		expectTypeOf<IsPath<R<'await_expression'>, '0/nope:', never, RustEnriched>>().toEqualTypeOf<false>();
		expectTypeOf<IsPath<R<'await_expression'>, 'expression:', never, RustEnriched>>().toEqualTypeOf<true>();
	});

	it('a field segment on a node that is no field names every field of that name below it, without crossing another field or a symbol', () => {
		type Nested = {
			readonly type: 'SEQ';
			readonly members: readonly [{ readonly type: 'FIELD'; readonly name: 'outer'; readonly content: { readonly type: 'FIELD'; readonly name: 'value'; readonly content: { readonly type: 'SYMBOL'; readonly name: 'a' } } }];
		};
		expectTypeOf<IsPath<Py<'with_item'>, 'value:', never, PythonEnriched>>().toEqualTypeOf<true>();
		expectTypeOf<IsPath<Py<'with_item'>, 'value:/(expression)', never, PythonEnriched>>().toEqualTypeOf<true>();
		expectTypeOf<IsPath<Py<'with_item'>, 'missing:', never, PythonEnriched>>().toEqualTypeOf<false>();
		expectTypeOf<IsPath<Nested, 'value:'>>().toEqualTypeOf<false>();
		expectTypeOf<IsPath<Nested, 'outer:/value:'>>().toEqualTypeOf<true>();
	});

	it('a wildcard skips a member that skips, but no wildcard skips the error a field of another name raises', () => {
		type Sym<N extends string> = { readonly type: 'SYMBOL'; readonly name: N };
		type Fld<N extends string, C> = { readonly type: 'FIELD'; readonly name: N; readonly content: C };
		type FieldOrText = { readonly type: 'CHOICE'; readonly members: readonly [Fld<'a', Sym<'x'>>, { readonly type: 'STRING'; readonly value: ';' }] };
		type TwoFields = { readonly type: 'CHOICE'; readonly members: readonly [Fld<'a', Sym<'x'>>, Fld<'b', Sym<'y'>>] };
		type OneMatchErrs = {
			readonly type: 'CHOICE';
			readonly members: readonly [{ readonly type: 'SEQ'; readonly members: readonly [Fld<'a', Fld<'b', Sym<'x'>>>, Fld<'a', Fld<'c', Sym<'y'>>>] }, Fld<'a', Fld<'b', Sym<'w'>>>];
		};
		expectTypeOf<IsPath<FieldOrText, '_/a:'>>().toEqualTypeOf<true>();
		expectTypeOf<IsPath<TwoFields, '_/a:'>>().toEqualTypeOf<false>();
		expectTypeOf<IsPath<OneMatchErrs, '_/a:/b:'>>().toEqualTypeOf<false>();
	});

	it('a match that skips before one that errs leaves the member skipped, as the walker stops at the skip', () => {
		type Sym<N extends string> = { readonly type: 'SYMBOL'; readonly name: N };
		type Fld<N extends string, C> = { readonly type: 'FIELD'; readonly name: N; readonly content: C };
		type SkipThenErr = {
			readonly type: 'CHOICE';
			readonly members: readonly [
				{ readonly type: 'SEQ'; readonly members: readonly [Fld<'a', { readonly type: 'STRING'; readonly value: ';' }>, Fld<'a', Fld<'c', Sym<'x'>>>] },
				Fld<'a', { readonly type: 'SEQ'; readonly members: readonly [Fld<'b', Sym<'w'>>] }>
			];
		};
		expectTypeOf<IsPath<SkipThenErr, '_/a:/b:'>>().toEqualTypeOf<true>();
	});

	it('a label an earlier map minted names a field on a bare node, or the new name of the field it sits on', () => {
		expectTypeOf<IsPath<R<'await_expression'>, 'expression:/0', 'expression'>>().toEqualTypeOf<true>();
		expectTypeOf<IsPath<R<'await_expression'>, 'expression:/0', never, RustEnriched>>().toEqualTypeOf<false>();
		expectTypeOf<IsPath<R<'await_expression'>, 'expression:/0', 'other'>>().toEqualTypeOf<false>();
		expectTypeOf<IsPath<R<'await_expression'>, 'expression:/9', 'expression'>>().toEqualTypeOf<false>();
		expectTypeOf<IsPath<R<'await_expression'>, '0/nope:', 'nope'>>().toEqualTypeOf<true>();
	});

	it('a literal segment names a string member', () => {
		expectTypeOf<IsPath<R<'await_expression'>, '"."', never, RustEnriched>>().toEqualTypeOf<true>();
		expectTypeOf<IsPath<R<'await_expression'>, '"!"', never, RustEnriched>>().toEqualTypeOf<false>();
	});

	it('a kind match finds a symbol anywhere below, except under a field the layer authored', () => {
		expectTypeOf<IsPath<R<'or_pattern'>, '(_pattern)', never, RustEnriched>>().toEqualTypeOf<true>();
		expectTypeOf<IsPath<R<'or_pattern'>, '(_expression)', never, RustEnriched>>().toEqualTypeOf<false>();
		expectTypeOf<IsPath<R<'await_expression'>, '(_expression)', never, RustEnriched>>().toEqualTypeOf<true>();
		expectTypeOf<IsPath<Py<'with_item'>, 'value:/(identifier)', never, PythonEnriched>>().toEqualTypeOf<false>();
	});

	it('a token distributes into arms, so a numeric segment below one resolves', () => {
		expectTypeOf<IsPath<R<'integer_literal'>, '0', never, RustEnriched>>().toEqualTypeOf<true>();
		expectTypeOf<IsPath<R<'integer_literal'>, '3', never, RustEnriched>>().toEqualTypeOf<true>();
		expectTypeOf<IsPath<R<'escape_sequence'>, '2', never, RustEnriched>>().toEqualTypeOf<true>();
		expectTypeOf<IsPath<R<'integer_literal'>, '"x"', never, RustEnriched>>().toEqualTypeOf<false>();
	});

	it('(kind as name) enters the rule it names, and a symbol a step reached matches its own kind', () => {
		expectTypeOf<IsPath<R<'trait_item'>, 'body:/(declaration_list as trait_body)/(function_item)', never, RustEnriched>>().toEqualTypeOf<true>();
		expectTypeOf<IsPath<R<'trait_item'>, 'body:/(declaration_list)/(function_item)', never, RustEnriched>>().toEqualTypeOf<true>();
		expectTypeOf<IsPath<R<'trait_item'>, 'body:/(declaration_list as trait_body)/(block)', never, RustEnriched>>().toEqualTypeOf<false>();
		expectTypeOf<IsPath<R<'trait_item'>, 'body:/(block as trait_body)/(function_item)', never, RustEnriched>>().toEqualTypeOf<false>();
	});

	it('a kind match enters hidden rules to find its kind, under a field too, but never matches a symbol a field holds', () => {
		expectTypeOf<IsPath<R<'await_expression'>, '(binary_expression)', never, RustEnriched>>().toEqualTypeOf<true>();
		expectTypeOf<IsPath<R<'trait_item'>, '(function_item)', never, RustEnriched>>().toEqualTypeOf<false>();
	});

	it('a kind segment matches a visible group by the name it shows and enters the rule it holds', () => {
		expectTypeOf<IsPath<Py<'import_statement'>, '(names)/name:/(aliased_import)', never, PythonEnriched>>().toEqualTypeOf<true>();
		expectTypeOf<IsPath<Py<'import_statement'>, '(names)/name:/(identifier)', never, PythonEnriched>>().toEqualTypeOf<false>();
		expectTypeOf<IsPath<Py<'import_statement'>, '(names)/nope:', never, PythonEnriched>>().toEqualTypeOf<false>();
		expectTypeOf<IsPath<Py<'import_statement'>, '(_import_list)/name:/(aliased_import)', never, PythonEnriched>>().toEqualTypeOf<false>();
	});

	it('the root path is always a path', () => {
		expectTypeOf<IsPath<R<'metavariable'>, '.', never, RustEnriched>>().toEqualTypeOf<true>();
	});

	it('a deep authored path resolves', () => {
		expectTypeOf<IsPath<R<'visibility_modifier'>, '1/1/0/1/3/0', never, RustEnriched>>().toEqualTypeOf<true>();
	});
});

describe('wire() checks patch keys per rule, from the base it is given', () => {
	it('accepts authored keys, alone and in the array form, beside rule callbacks', () => {
		wire({ name: 'rust', edits: { parameter: { '1': field('name') } } }, enriched);
		wire({ name: 'rust', edits: { or_pattern: [{ '0/0': field('left') }, { '0': variant('binary') }] } }, enriched);
		wire(
			{
				name: 'rust',
				rules: { parameter: ($, previous) => previous },
				edits: { parameter: { '1': field('name') } }
			},
			enriched
		);
	});

	it('rejects a key the walker would throw on', () => {
		// @ts-expect-error — parameter has no member 9
		wire({ name: 'rust', edits: { parameter: { '9': field('name') } } }, enriched);
		// @ts-expect-error — the second patch set names a member or_pattern's arm 1 lacks
		wire({ name: 'rust', edits: { or_pattern: [{ '0/0': field('left') }, { '1/9': variant('x') }] } }, enriched);
	});

	it('a later map may walk through a label an earlier map minted, and only that label', () => {
		wire({ name: 'rust', edits: { or_pattern: [{ '1': authoringField('rhs') }, { '1/rhs:/0': variant('x') }] } }, enriched);
		// @ts-expect-error — no earlier map minted `rhs`
		wire({ name: 'rust', edits: { or_pattern: [{}, { '1/rhs:/0': variant('x') }] } }, enriched);
		// @ts-expect-error — the earlier map minted `rhs`, not `lhs`
		wire({ name: 'rust', edits: { or_pattern: [{ '1': authoringField('rhs') }, { '1/lhs:/0': variant('x') }] } }, enriched);
		// @ts-expect-error — a label is never minted by the map that walks through it
		wire({ name: 'rust', edits: { or_pattern: [{ '1/rhs:/0': variant('x'), '1': authoringField('rhs') }] } }, enriched);
	});

	it('a later map may walk under a member an earlier map replaced with a function, and only under that member', () => {
		wire({ name: 'rust', edits: { or_pattern: [{ '1': ($, member) => member }, { '1/9': variant('x') }] } }, enriched);
		// @ts-expect-error — the earlier map replaced member 1, not member 0
		wire({ name: 'rust', edits: { or_pattern: [{ '1': ($, member) => member }, { '0/9': variant('x') }] } }, enriched);
		// @ts-expect-error — a member is never replaced by the map that walks under it
		wire({ name: 'rust', edits: { or_pattern: [{ '1/9': variant('x'), '1': ($) => $._pattern }] } }, enriched);
	});

	it('a later map may walk anywhere in a rule an earlier map replaced whole with a function', () => {
		wire({ name: 'rust', edits: { or_pattern: [{ '.': ($, rule) => rule }, { '1/9': variant('x') }] } }, enriched);
	});

	it('an array of maps, whose order the type cannot see, gives each map the replacements every map makes', () => {
		const keep: ReplacingFn = (_$, rule) => rule;
		const maps = [{ '.': keep }, { '1/9': variant('x') }];
		wire({ name: 'rust', edits: { or_pattern: maps } }, enriched);
	});

	it('accepts a key whose path enters a visible group, and still rejects one that names no member there', () => {
		wire({ name: 'python', edits: { import_statement: { '(names)/name:/(aliased_import)': alias('dotted_as_name') } } }, pythonEnriched);
		// @ts-expect-error — the name fields of the list python's import_statement shows as names hold no identifier
		wire({ name: 'python', edits: { import_statement: { '(names)/name:/(identifier)': alias('dotted_as_name') } } }, pythonEnriched);
	});

	it('an unshaped base checks nothing', () => {
		wire({ name: 'loose', edits: { anything: { '99/99': field('x') } } }, emptyBase);
	});
});

describe('wire() checks the options block', () => {
	it('accepts paths, declarations and bindings that resolve', () => {
		wire(
			{
				name: 'rust',
				options: {
					body: { before: preference('indent'), after: preference('dedent') },
					block: { '"{"/after': preference('space'), 'statements:/(_)/after': preference('newline') },
					_: { '_/separator/","/before': preference('tight'), '"/="/after': preference('space') },
					_labels: { 'block/"{"/after': 'body/before' }
				}
			},
			enriched
		);
	});

	it('rejects a binding whose label is not declared', () => {
		wire(
			{
				name: 'rust',
				options: {
					body: { before: preference('indent') },
					// @ts-expect-error — body/after is declared nowhere
					_labels: { 'block/"{"/after': 'body/after' }
				}
			},
			enriched
		);
	});

	it('rejects a label rooted at a real kind', () => {
		wire(
			{
				name: 'rust',
				options: {
					block: { before: preference('space') },
					// @ts-expect-error — block is a rule of the grammar, a label's kind is virtual
					_labels: { 'match_block/before': 'block/before' }
				}
			},
			enriched
		);
	});

	it('rejects a key that is not a path', () => {
		// @ts-expect-error — a segment may not hold a space
		wire({ name: 'rust', options: { block: { 'a b/after': preference('space') } } }, enriched);
	});
});

describe('IsPreferencePath mirrors parsePreferencePath', () => {
	it('admits every segment form', () => {
		expectTypeOf<IsPreferencePath<'statements:/(_)/after'>>().toEqualTypeOf<true>();
		expectTypeOf<IsPreferencePath<'_/separator/","/before'>>().toEqualTypeOf<true>();
		expectTypeOf<IsPreferencePath<'"/="/after'>>().toEqualTypeOf<true>();
		expectTypeOf<IsPreferencePath<'-1/0/before'>>().toEqualTypeOf<true>();
	});

	it('refuses an empty segment or punctuation in a bare one', () => {
		expectTypeOf<IsPreferencePath<''>>().toEqualTypeOf<false>();
		expectTypeOf<IsPreferencePath<'block/'>>().toEqualTypeOf<false>();
		expectTypeOf<IsPreferencePath<'a b'>>().toEqualTypeOf<false>();
		expectTypeOf<IsPreferencePath<'(:)/after'>>().toEqualTypeOf<false>();
	});
});

describe('the authoring role() takes a symbol', () => {
	it('is typed as a symbol reference plus one of the four role names', () => {
		expectTypeOf(role).parameter(0).toEqualTypeOf<SymbolRule<string>>();
		expectTypeOf(role).parameter(1).toEqualTypeOf<'indent' | 'dedent' | 'newline' | 'sentinel' | 'lookahead'>();
	});
});
