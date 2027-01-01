import type { GrammarMap, Slot } from './map.ts';
import type { SubKindOf, Under } from './utils.ts';
import type * as V from './index.ts';
import type * as gate from './utils.ts';
import type * as features from './features/index.ts';
export interface Identifier<G extends GrammarMap, K extends Under<'identifier'> = 'identifier'> {
	readonly $path: K;
}

export interface IdentifierSynonyms {
	readonly qualified: 'dotted' | 'nested' | 'scoped' | 'path';
	readonly receiver: 'self' | 'this';
	readonly super: 'base';
}

export namespace Identifier {
	/** What `build.identifier('x')` builds, and what `{ $path: 'identifier', $value: 'x' }` stands for. */
	export type DefaultForm<G extends GrammarMap> = V.Identifier.Simple<G>;
	export interface Simple<G extends GrammarMap, K extends Under<'identifier.simple'> = 'identifier.simple'> extends SubKindOf<V.Identifier<G, K>> {
		// claimed by prt
		readonly $path: K;
		readonly $value: string;
	}
	export interface Qualified<G extends GrammarMap, K extends Under<'identifier.qualified'> = 'identifier.qualified'> extends SubKindOf<V.Identifier<G, K>> {
		// claimed by prt
		readonly $path: K;
		readonly name: Slot<G, K, 'name', V.Identifier.Any<G> | gate.In<G, features.AttributedTypes, V.Type.Element.Attributed<G>>>;
		readonly qualifier?: Slot<
			G,
			K,
			'qualifier',
			| V.Expression.Any<G>
			| V.Identifier.Any<G>
			| V.Literal.Any<G>
			| string
			| V.Type.Any<G>
		>;
	}
	export namespace Qualified {
		/** The form a qualified name built on its own has, by the name a language's bindings give it: `(scoped_identifier) @identifier.qualified.Path`. */
		export type DefaultForm = 'Path';
	}
}
