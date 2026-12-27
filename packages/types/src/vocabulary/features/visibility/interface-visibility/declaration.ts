import type { GrammarMap } from '../../../map.ts';
import type { RefinedBy, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export namespace Type {
		export namespace Interface {
			export interface Private<G extends GrammarMap, K extends Under<'declaration.type.interface.private'> = 'declaration.type.interface.private'> extends RefinedBy<V.Declaration.Type.Interface<G, K>, V.Modifier.Visibility.Private<G>> {
				readonly $path: K;
			}
			export interface Public<G extends GrammarMap, K extends Under<'declaration.type.interface.public'> = 'declaration.type.interface.public'> extends RefinedBy<V.Declaration.Type.Interface<G, K>, V.Modifier.Visibility.Public<G>> {
				readonly $path: K;
			}
		}
	}
}
