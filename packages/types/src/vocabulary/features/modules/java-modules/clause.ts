import type { GrammarMap, Slot } from '../../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
import type * as Fields from '../../../read/fields.ts';
export namespace Clause {
	export namespace Module {
		export interface Requires<G extends GrammarMap, K extends Under<'clause.module.requires'> = 'clause.module.requires'> extends SubKindOf<V.Clause<G, K>>, Fields.HasModule {
			readonly $path: K;
			readonly module: Slot<G, K, 'module', V.Identifier.Any<G>>;
			readonly static?: Modifier;
			readonly transitive?: Modifier;
		}
		export interface Exports<G extends GrammarMap, K extends Under<'clause.module.exports'> = 'clause.module.exports'> extends SubKindOf<V.Clause<G, K>> {
			readonly $path: K;
			readonly package: Slot<G, K, 'package', V.Identifier.Any<G>>;
			readonly modules?: Slot<G, K, 'modules', V.Identifier<G> | V.Identifier.Qualified<G>>[];
		}
		export interface Opens<G extends GrammarMap, K extends Under<'clause.module.opens'> = 'clause.module.opens'> extends SubKindOf<V.Clause<G, K>> {
			readonly $path: K;
			readonly package: Slot<G, K, 'package', V.Identifier.Any<G>>;
			readonly modules?: Slot<G, K, 'modules', V.Identifier<G> | V.Identifier.Qualified<G>>[];
		}
		export interface Uses<G extends GrammarMap, K extends Under<'clause.module.uses'> = 'clause.module.uses'> extends SubKindOf<V.Clause<G, K>> {
			readonly $path: K;
			readonly service: Slot<G, K, 'service', V.Identifier.Any<G>>;
		}
		export interface Provides<G extends GrammarMap, K extends Under<'clause.module.provides'> = 'clause.module.provides'> extends SubKindOf<V.Clause<G, K>> {
			readonly $path: K;
			readonly service: Slot<G, K, 'service', V.Identifier.Any<G>>;
			readonly providers: Slot<G, K, 'providers', V.Type.Any<G>>[];
		}
	}
}
