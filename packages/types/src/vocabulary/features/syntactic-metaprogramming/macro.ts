import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Macro {
	export namespace Clause {
		export namespace Case {
			export interface Match<G extends GrammarMap, K extends Under<'macro.clause.case.match'> = 'macro.clause.case.match'> extends SubKindOf<V.Macro<G, K>> {
				// claimed by r
				readonly $path: K;
				readonly matcher: Slot<G, K, 'matcher', V.Macro.TokenTree.Paren<G> | V.Macro.TokenTree.Bracket<G> | V.Macro.TokenTree.Brace<G>>;
				readonly transcriber: Slot<G, K, 'transcriber', V.Macro.TokenTree.Paren<G> | V.Macro.TokenTree.Bracket<G> | V.Macro.TokenTree.Brace<G>>;
			}
		}
	}
	export interface Group<G extends GrammarMap, K extends Under<'macro.group'> = 'macro.group'> extends SubKindOf<V.Macro<G, K>> {
		// claimed by r
		readonly $path: K;
		readonly tokens?: Slot<G, K, 'tokens', V.Identifier.Any<G> | V.Literal.Any<G> | string | V.Macro.Group.Any<G>>[];
	}
	export namespace Group {
		export interface Brace<G extends GrammarMap, K extends Under<'macro.group.brace'> = 'macro.group.brace'> extends SubKindOf<V.Macro.Group<G, K>> {
			// claimed by r
			readonly $path: K;
		}
		export interface Bracket<G extends GrammarMap, K extends Under<'macro.group.bracket'> = 'macro.group.bracket'> extends SubKindOf<V.Macro.Group<G, K>> {
			// claimed by r
			readonly $path: K;
		}
		export interface Paren<G extends GrammarMap, K extends Under<'macro.group.paren'> = 'macro.group.paren'> extends SubKindOf<V.Macro.Group<G, K>> {
			// claimed by r
			readonly $path: K;
		}
	}
	export namespace Identifier {
		export interface Metavariable<G extends GrammarMap, K extends Under<'macro.identifier.metavariable'> = 'macro.identifier.metavariable'> extends SubKindOf<V.Macro<G, K>> {
			// claimed by r
			readonly $path: K;
			readonly $value: string;
		}
		export namespace Metavariable {
			export interface Block<G extends GrammarMap, K extends Under<'macro.identifier.metavariable.block'> = 'macro.identifier.metavariable.block'> extends SubKindOf<V.Macro.Identifier.Metavariable<G, K>, '$value'> {
				// claimed by r
				readonly $path: K;
				readonly $value?: never;
				readonly name: Slot<G, K, 'name', V.Macro.Identifier.Metavariable<G>>;
			}
			export interface Expression<G extends GrammarMap, K extends Under<'macro.identifier.metavariable.expression'> = 'macro.identifier.metavariable.expression'> extends SubKindOf<V.Macro.Identifier.Metavariable<G, K>, '$value'> {
				// claimed by r
				readonly $path: K;
				readonly $value?: never;
				readonly name: Slot<G, K, 'name', V.Macro.Identifier.Metavariable<G>>;
			}
			export namespace Expression {
				export interface Edition2021<G extends GrammarMap, K extends Under<'macro.identifier.metavariable.expression.edition_2021'> = 'macro.identifier.metavariable.expression.edition_2021'> extends SubKindOf<V.Macro.Identifier.Metavariable.Expression<G, K>> {
					// claimed by r
					readonly $path: K;
				}
			}
			export interface Identifier<G extends GrammarMap, K extends Under<'macro.identifier.metavariable.identifier'> = 'macro.identifier.metavariable.identifier'> extends SubKindOf<V.Macro.Identifier.Metavariable<G, K>, '$value'> {
				// claimed by r
				readonly $path: K;
				readonly $value?: never;
				readonly name: Slot<G, K, 'name', V.Macro.Identifier.Metavariable<G>>;
			}
			export interface Item<G extends GrammarMap, K extends Under<'macro.identifier.metavariable.item'> = 'macro.identifier.metavariable.item'> extends SubKindOf<V.Macro.Identifier.Metavariable<G, K>, '$value'> {
				// claimed by r
				readonly $path: K;
				readonly $value?: never;
				readonly name: Slot<G, K, 'name', V.Macro.Identifier.Metavariable<G>>;
			}
			export interface Lifetime<G extends GrammarMap, K extends Under<'macro.identifier.metavariable.lifetime'> = 'macro.identifier.metavariable.lifetime'> extends SubKindOf<V.Macro.Identifier.Metavariable<G, K>, '$value'> {
				// claimed by r
				readonly $path: K;
				readonly $value?: never;
				readonly name: Slot<G, K, 'name', V.Macro.Identifier.Metavariable<G>>;
			}
			export interface Literal<G extends GrammarMap, K extends Under<'macro.identifier.metavariable.literal'> = 'macro.identifier.metavariable.literal'> extends SubKindOf<V.Macro.Identifier.Metavariable<G, K>, '$value'> {
				// claimed by r
				readonly $path: K;
				readonly $value?: never;
				readonly name: Slot<G, K, 'name', V.Macro.Identifier.Metavariable<G>>;
			}
			export interface Meta<G extends GrammarMap, K extends Under<'macro.identifier.metavariable.meta'> = 'macro.identifier.metavariable.meta'> extends SubKindOf<V.Macro.Identifier.Metavariable<G, K>, '$value'> {
				// claimed by r
				readonly $path: K;
				readonly $value?: never;
				readonly name: Slot<G, K, 'name', V.Macro.Identifier.Metavariable<G>>;
			}
			export interface Path<G extends GrammarMap, K extends Under<'macro.identifier.metavariable.path'> = 'macro.identifier.metavariable.path'> extends SubKindOf<V.Macro.Identifier.Metavariable<G, K>, '$value'> {
				// claimed by r
				readonly $path: K;
				readonly $value?: never;
				readonly name: Slot<G, K, 'name', V.Macro.Identifier.Metavariable<G>>;
			}
			export interface Pattern<G extends GrammarMap, K extends Under<'macro.identifier.metavariable.pattern'> = 'macro.identifier.metavariable.pattern'> extends SubKindOf<V.Macro.Identifier.Metavariable<G, K>, '$value'> {
				// claimed by r
				readonly $path: K;
				readonly $value?: never;
				readonly name: Slot<G, K, 'name', V.Macro.Identifier.Metavariable<G>>;
			}
			export namespace Pattern {
				export interface Parameter<G extends GrammarMap, K extends Under<'macro.identifier.metavariable.pattern.parameter'> = 'macro.identifier.metavariable.pattern.parameter'> extends SubKindOf<V.Macro.Identifier.Metavariable.Pattern<G, K>> {
					// claimed by r
					readonly $path: K;
				}
			}
			export interface Statement<G extends GrammarMap, K extends Under<'macro.identifier.metavariable.statement'> = 'macro.identifier.metavariable.statement'> extends SubKindOf<V.Macro.Identifier.Metavariable<G, K>, '$value'> {
				// claimed by r
				readonly $path: K;
				readonly $value?: never;
				readonly name: Slot<G, K, 'name', V.Macro.Identifier.Metavariable<G>>;
			}
			export interface TokenTree<G extends GrammarMap, K extends Under<'macro.identifier.metavariable.token_tree'> = 'macro.identifier.metavariable.token_tree'> extends SubKindOf<V.Macro.Identifier.Metavariable<G, K>, '$value'> {
				// claimed by r
				readonly $path: K;
				readonly $value?: never;
				readonly name: Slot<G, K, 'name', V.Macro.Identifier.Metavariable<G>>;
			}
			export interface Type<G extends GrammarMap, K extends Under<'macro.identifier.metavariable.type'> = 'macro.identifier.metavariable.type'> extends SubKindOf<V.Macro.Identifier.Metavariable<G, K>, '$value'> {
				// claimed by r
				readonly $path: K;
				readonly $value?: never;
				readonly name: Slot<G, K, 'name', V.Macro.Identifier.Metavariable<G>>;
			}
			export interface Visibility<G extends GrammarMap, K extends Under<'macro.identifier.metavariable.visibility'> = 'macro.identifier.metavariable.visibility'> extends SubKindOf<V.Macro.Identifier.Metavariable<G, K>, '$value'> {
				// claimed by r
				readonly $path: K;
				readonly $value?: never;
				readonly name: Slot<G, K, 'name', V.Macro.Identifier.Metavariable<G>>;
			}
		}
	}
	export interface Repetition<G extends GrammarMap, K extends Under<'macro.repetition'> = 'macro.repetition'> extends SubKindOf<V.Macro<G, K>> {
		readonly $path: K;
		readonly separator?: Slot<G, K, 'separator', string>;
		readonly tokens?: Slot<
			G,
			K,
			'tokens',
			| V.Identifier.Any<G>
			| V.Literal.Any<G>
			| string
			| V.Macro.Identifier.Metavariable.Any<G>
			| V.Macro.Repetition.Any<G>
			| V.Macro.TokenTree.Any<G>
		>[];
	}
	export namespace Repetition {
		export interface OneOrMore<G extends GrammarMap, K extends Under<'macro.repetition.one_or_more'> = 'macro.repetition.one_or_more'> extends SubKindOf<V.Macro.Repetition<G, K>> {
			// claimed by r
			readonly $path: K;
		}
		export interface ZeroOrMore<G extends GrammarMap, K extends Under<'macro.repetition.zero_or_more'> = 'macro.repetition.zero_or_more'> extends SubKindOf<V.Macro.Repetition<G, K>> {
			// claimed by r
			readonly $path: K;
		}
		export interface ZeroOrOne<G extends GrammarMap, K extends Under<'macro.repetition.zero_or_one'> = 'macro.repetition.zero_or_one'> extends SubKindOf<V.Macro.Repetition<G, K>> {
			// claimed by r
			readonly $path: K;
		}
	}
	export interface TokenTree<G extends GrammarMap, K extends Under<'macro.token_tree'> = 'macro.token_tree'> extends SubKindOf<V.Macro<G, K>> {
		// claimed by r
		readonly $path: K;
		readonly tokens?: Slot<
			G,
			K,
			'tokens',
			| V.Identifier.Any<G>
			| V.Literal.Any<G>
			| string
			| V.Macro.Identifier.Metavariable.Any<G>
			| V.Macro.Repetition.Any<G>
			| V.Macro.TokenTree.Any<G>
		>[];
	}
	export namespace TokenTree {
		export interface Brace<G extends GrammarMap, K extends Under<'macro.token_tree.brace'> = 'macro.token_tree.brace'> extends SubKindOf<V.Macro.TokenTree<G, K>> {
			// claimed by r
			readonly $path: K;
		}
		export interface Bracket<G extends GrammarMap, K extends Under<'macro.token_tree.bracket'> = 'macro.token_tree.bracket'> extends SubKindOf<V.Macro.TokenTree<G, K>> {
			// claimed by r
			readonly $path: K;
		}
		export interface Paren<G extends GrammarMap, K extends Under<'macro.token_tree.paren'> = 'macro.token_tree.paren'> extends SubKindOf<V.Macro.TokenTree<G, K>> {
			// claimed by r
			readonly $path: K;
		}
	}
}
