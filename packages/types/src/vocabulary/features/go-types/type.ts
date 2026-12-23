import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Type {
	export interface Channel<G extends GrammarMap, K extends Under<'type.channel'> = 'type.channel'> extends SubKindOf<V.Type<G, K>> {
		readonly $path: K;
		readonly element: Slot<G, K, 'element', V.Type.Any<G>>;
	}
	export namespace Channel {
		export interface SendOnly<G extends GrammarMap, K extends Under<'type.channel.send_only'> = 'type.channel.send_only'> extends SubKindOf<V.Type.Channel<G, K>> {
			readonly $path: K;
		}
		export interface ReceiveOnly<G extends GrammarMap, K extends Under<'type.channel.receive_only'> = 'type.channel.receive_only'> extends SubKindOf<V.Type.Channel<G, K>> {
			readonly $path: K;
		}
	}
	export namespace Declaration {
		export interface Interface<G extends GrammarMap, K extends Under<'type.declaration.interface'> = 'type.declaration.interface'> extends SubKindOf<V.Type<G, K>> {
			readonly $path: K;
			readonly extends?: Slot<G, K, 'extends', V.Type.Any<G>>[];
			readonly members?: Slot<G, K, 'members', V.Declaration.Member.Any<G>>[];
		}
	}
	export namespace Expression {
		export namespace Unary {
			export interface Underlying<G extends GrammarMap, K extends Under<'type.expression.unary.underlying'> = 'type.expression.unary.underlying'> extends SubKindOf<V.Type.Expression.Unary<G, K>, 'type'> {
				readonly $path: K;
				readonly type: Slot<G, K, 'type', V.Type.Any<G>>;
			}
		}
	}
}
