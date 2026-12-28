import type { GrammarMap, Slot } from '../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Statement {
	export interface Fixed<G extends GrammarMap, K extends Under<'statement.fixed'> = 'statement.fixed'> extends SubKindOf<V.Statement<G, K>> {
		readonly $path: K;
		readonly declaration: Slot<G, K, 'declaration', V.Declaration.Variable<G>>;
		readonly statements?: Slot<G, K, 'statements', V.Statement.Any<G>>[];
	}
	export namespace Goto {
		export interface Case<G extends GrammarMap, K extends Under<'statement.goto.case'> = 'statement.goto.case'> extends SubKindOf<V.Statement.Goto<G, K>, 'label'> {
			readonly $path: K;
			readonly expression: Slot<G, K, 'expression', V.Expression.Any<G>>;
			readonly label?: never;
		}
		export interface Default<G extends GrammarMap, K extends Under<'statement.goto.default'> = 'statement.goto.default'> extends SubKindOf<V.Statement.Goto<G, K>, 'label'> {
			readonly $path: K;
			readonly label?: never;
		}
	}
	export interface Import<G extends GrammarMap, K extends Under<'statement.import'> = 'statement.import'> {
		readonly global?: Modifier;
		readonly unsafe?: Modifier;
	}
	export namespace Return {
		export interface Generator<G extends GrammarMap, K extends Under<'statement.return.generator'> = 'statement.return.generator'> extends SubKindOf<V.Statement.Return<G, K>, 'expression'> {
			readonly $path: K;
			readonly expression?: never;
		}
	}
}
