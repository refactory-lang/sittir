import { describe, expectTypeOf, it } from 'vitest';
import type { FieldRule, PatternRule, SeqRule, StringRule, SymbolRule, TokenRule } from '@sittir/model/grammar-json';
import { enrich, field, wire } from '../dsl-authoring.ts';
import type { WithEnrichedShape } from '../enrich.ts';
import type { LayerConfig } from '../layer.ts';

declare const base: {
	readonly name: 'fixture';
	readonly rules: {
		readonly program: SeqRule<[StringRule<'let'>, SymbolRule<'item'>]>;
		readonly item: PatternRule<'[a-z]+'>;
	};
};

describe('wire() checks its edits against the base enrich() gives it', () => {
	it('accepts a path the base kind has', () => {
		grammar(enrich(base), wire({ edits: { program: { 1: field('item') } } }));
	});

	it('rejects a path the base kind lacks', () => {
		// @ts-expect-error — program has no member 5
		grammar(enrich(base), wire({ edits: { program: { 5: field('item') } } }));
	});

	it('checks no path against a base that is a layer, whose type names no kind', () => {
		const below = grammar(enrich(base), wire({}));
		grammar(enrich(below), wire({ edits: { program: { 5: field('item') } } }));
	});
});

declare const nested: {
	readonly name: 'fixture';
	readonly rules: {
		readonly program: SeqRule<[StringRule<'let'>, SymbolRule<'pair'>]>;
		readonly pair: SeqRule<[SymbolRule<'item'>, StringRule<','>, SymbolRule<'item'>]>;
		readonly item: PatternRule<'[a-z]+'>;
	};
};

describe('wire() leaves an edit on a rule its rules: block writes to the run time', () => {
	it('accepts any path on a rule the rules: block writes', () => {
		grammar(enrich(nested), wire({ rules: { pair: ($) => seq($.item) }, edits: { pair: { 7: field('x') } } }));
	});

	it('still checks an edit on a rule the rules: block does not write', () => {
		// @ts-expect-error — program has no member 5
		grammar(enrich(nested), wire({ rules: { pair: ($) => seq($.item) }, edits: { program: { 5: field('x') } } }));
	});

	it('checks every edit when the rules: block is typed as a wide map, which names no rule it writes', () => {
		const rules: NonNullable<LayerConfig<typeof nested>['rules']> = { pair: ($) => seq($.item) };
		// @ts-expect-error — program has no member 5
		grammar(enrich(nested), wire({ rules, edits: { program: { 5: field('x') } } }));
	});

	it('walks the base body of an edited rule a path enters', () => {
		grammar(enrich(nested), wire({ edits: { pair: { 0: field('left') }, program: { '(pair)/2': field('right') } } }));
		// @ts-expect-error — pair has no member 3, edited or not
		grammar(enrich(nested), wire({ edits: { pair: { 0: field('left') }, program: { '(pair)/3': field('right') } } }));
	});

	it('types $ in a rules: callback beside an edits block', () => {
		grammar(
			enrich(nested),
			wire({
				rules: {
					pair: ($) => {
						// @ts-expect-error — $.item is a symbol, not a number
						const _wrong: number = $.item;
						return seq($.item);
					}
				},
				edits: { program: { 1: field('pair') } }
			})
		);
	});
});

declare const shaped: {
	readonly name: 'fixture';
	readonly rules: {
		readonly program: SeqRule<[StringRule<'let'>, SymbolRule<'item'>]>;
		readonly item: TokenRule<PatternRule<'[a-z]+'>>;
	};
} & WithEnrichedShape<{
	readonly name: 'fixture';
	readonly rules: {
		readonly program: SeqRule<[StringRule<'let'>, FieldRule<'item', SymbolRule<'item'>>]>;
		readonly item: TokenRule<SeqRule<[PatternRule<'[a-z]+'>]>>;
	};
}>;

describe("a rules: callback's previous is the body the run time passes it", () => {
	it('is the enriched body for a rule the layer pass writes', () => {
		grammar(
			enrich(shaped),
			wire({
				rules: {
					program: ($, previous) => {
						expectTypeOf(previous).toEqualTypeOf<SeqRule<[StringRule<'let'>, FieldRule<'item', SymbolRule<'item'>>]>>();
						return previous;
					}
				}
			})
		);
	});

	it('is the enriched body for a token rule too, as only a reauthored() callback gets the upstream token', () => {
		grammar(
			enrich(shaped),
			wire({
				rules: {
					item: ($, previous) => {
						expectTypeOf(previous).toEqualTypeOf<TokenRule<SeqRule<[PatternRule<'[a-z]+'>]>>>();
						return previous;
					}
				}
			})
		);
	});
});
