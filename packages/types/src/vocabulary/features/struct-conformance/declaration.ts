import type { GrammarMap, Slot } from '../../map.ts';
import type { Under } from '../../utils.ts';
import type * as V from '../../index.ts';
import type * as gate from '../../utils.ts';
import type * as features from '../index.ts';
export namespace Declaration {
	export namespace Type {
		export interface Struct<G extends GrammarMap, K extends Under<'declaration.type.struct'> = 'declaration.type.struct'> {
			readonly implements?: Slot<G, K, 'implements', V.Identifier.Any<G> | V.Type.Any<G> | gate.In<G, features.CsharpDeclarations, V.Expression.Call.Construct<G>>>[];
		}
	}
}
