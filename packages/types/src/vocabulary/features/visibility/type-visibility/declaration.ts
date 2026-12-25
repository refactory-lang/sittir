import type { GrammarMap } from '../../../map.ts';
import type { RefinedBy, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export namespace Type {
		export namespace Class {
			export interface Private<G extends GrammarMap, K extends Under<'declaration.type.class.private'> = 'declaration.type.class.private'> extends RefinedBy<V.Declaration.Type.Class<G, K>, V.Modifier.Visibility.Private<G>> {
				readonly $path: K;
			}
			export interface Protected<G extends GrammarMap, K extends Under<'declaration.type.class.protected'> = 'declaration.type.class.protected'> extends RefinedBy<V.Declaration.Type.Class<G, K>, V.Modifier.Visibility.Protected<G>> {
				readonly $path: K;
			}
			export interface Public<G extends GrammarMap, K extends Under<'declaration.type.class.public'> = 'declaration.type.class.public'> extends RefinedBy<V.Declaration.Type.Class<G, K>, V.Modifier.Visibility.Public<G>> {
				readonly $path: K;
			}
			export namespace Record {
				export interface Private<G extends GrammarMap, K extends Under<'declaration.type.class.record.private'> = 'declaration.type.class.record.private'> extends RefinedBy<V.Declaration.Type.Class.Record<G, K>, V.Modifier.Visibility.Private<G>> {
					readonly $path: K;
				}
				export interface Protected<G extends GrammarMap, K extends Under<'declaration.type.class.record.protected'> = 'declaration.type.class.record.protected'> extends RefinedBy<V.Declaration.Type.Class.Record<G, K>, V.Modifier.Visibility.Protected<G>> {
					readonly $path: K;
				}
				export interface Public<G extends GrammarMap, K extends Under<'declaration.type.class.record.public'> = 'declaration.type.class.record.public'> extends RefinedBy<V.Declaration.Type.Class.Record<G, K>, V.Modifier.Visibility.Public<G>> {
					readonly $path: K;
				}
			}
		}
		export namespace Enum {
			export interface Protected<G extends GrammarMap, K extends Under<'declaration.type.enum.protected'> = 'declaration.type.enum.protected'> extends RefinedBy<V.Declaration.Type.Enum<G, K>, V.Modifier.Visibility.Protected<G>> {
				readonly $path: K;
			}
		}
		export namespace Interface {
			export interface Private<G extends GrammarMap, K extends Under<'declaration.type.interface.private'> = 'declaration.type.interface.private'> extends RefinedBy<V.Declaration.Type.Interface<G, K>, V.Modifier.Visibility.Private<G>> {
				readonly $path: K;
			}
			export interface Protected<G extends GrammarMap, K extends Under<'declaration.type.interface.protected'> = 'declaration.type.interface.protected'> extends RefinedBy<V.Declaration.Type.Interface<G, K>, V.Modifier.Visibility.Protected<G>> {
				readonly $path: K;
			}
			export interface Public<G extends GrammarMap, K extends Under<'declaration.type.interface.public'> = 'declaration.type.interface.public'> extends RefinedBy<V.Declaration.Type.Interface<G, K>, V.Modifier.Visibility.Public<G>> {
				readonly $path: K;
			}
		}
	}
}
