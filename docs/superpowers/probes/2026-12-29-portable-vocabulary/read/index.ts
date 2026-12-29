import type * as V from '../index.ts';
import type { GrammarMap, Slot } from '../map.ts';
import type { BoundTo, Declared, HasGenericTarget, HasResult, Name, Named } from './fields.ts';

type WrittenName = Named<Declared<V.Identifier<GrammarMap> | string>>;

export interface Identifier<K extends 'identifier' | `identifier.${string}` = 'identifier'> {
	readonly $path: K;
}

export namespace Identifier {
	export interface Simple extends Identifier<'identifier.simple'>, WrittenName {
		readonly $value: string;
		readonly name: BoundTo<'$value'>;
	}

	export interface Qualified<G extends GrammarMap>
		extends Identifier<'identifier.qualified'>, Pick<V.Identifier.Qualified<G>, 'segment' | 'qualifier'>, WrittenName {
		readonly name?: BoundTo<'segment.name'>;
	}
}

export namespace Expression {
	export namespace Member {
		export interface Default<G extends GrammarMap> extends V.Expression.Member<G>, WrittenName {
			readonly name: BoundTo<'property'>;
		}
		export interface Indexed<G extends GrammarMap> extends V.Expression.Member<G, 'expression.member.indexed'> {}
	}

	export namespace MemberReference {
		export interface Default<G extends GrammarMap> extends V.Expression.MemberReference<G>, WrittenName {
			readonly name: BoundTo<'method'>;
		}
		export interface Constructor<G extends GrammarMap> extends V.Expression.MemberReference<
			G,
			'expression.member_reference.constructor'
		> {}
	}

	export interface Instantiation<G extends GrammarMap>
		extends V.Expression.Instantiation<G>, WrittenName, HasGenericTarget<V.Expression.Instantiation<G>['function']> {
		readonly genericTarget: BoundTo<'function'>;
		readonly name?: BoundTo<'function.name'>;
	}

	export interface Function<G extends GrammarMap>
		extends V.Expression.Function<G>, HasResult<V.Expression.Function<G>['returnType']> {
		readonly result?: BoundTo<'returnType'>;
	}

	export interface Lambda<G extends GrammarMap>
		extends V.Expression.Lambda<G>, HasResult<V.Expression.Lambda<G>['returnType']> {
		readonly name: Name.Anonymous;
		readonly result?: BoundTo<'returnType'>;
	}

	export namespace Binary {
		export namespace Shift {
			export interface Left<G extends GrammarMap> extends V.Expression.Binary.Shift.Left<G> {
				readonly operand?: BoundTo<'left', V.Expression.Binary<G, 'expression.binary.shift.left'>>;
				readonly count?: BoundTo<'right', V.Expression.Binary<G, 'expression.binary.shift.left'>>;
			}

			export interface Right<G extends GrammarMap> extends V.Expression.Binary.Shift.Right<G> {
				readonly operand?: BoundTo<'left', V.Expression.Binary<G, 'expression.binary.shift.right'>>;
				readonly count?: BoundTo<'right', V.Expression.Binary<G, 'expression.binary.shift.right'>>;
			}

			export interface RightUnsigned<G extends GrammarMap> extends V.Expression.Binary.Shift.RightUnsigned<G> {
				readonly operand?: BoundTo<'left', V.Expression.Binary<G, 'expression.binary.shift.right_unsigned'>>;
				readonly count?: BoundTo<'right', V.Expression.Binary<G, 'expression.binary.shift.right_unsigned'>>;
			}
		}
	}
}

export namespace Type {
	export namespace Element {
		export interface Attributed<G extends GrammarMap> extends V.Type.Element.Attributed<G>, WrittenName {
			readonly name?: BoundTo<'type.name'>;
		}
	}

	export namespace Expression {
		export interface Instantiation<G extends GrammarMap>
			extends
				V.Type.Expression.Instantiation<G>,
				WrittenName,
				HasGenericTarget<V.Type.Expression.Instantiation<G>['type']> {
			readonly genericTarget?: BoundTo<'type'>;
			readonly name?: BoundTo<'type.name'>;
		}

		export namespace Instantiation {
			export interface Turbofish<G extends GrammarMap> extends V.Type.Expression.Instantiation.Turbofish<G> {
				readonly type: BoundTo<
					'type',
					V.Type.Expression.Instantiation<G, 'type.expression.instantiation.turbofish'>,
					Slot<G, 'type.expression.instantiation.turbofish', 'type', V.Identifier.Any<G>>
				>;
			}
		}

		export interface Function<G extends GrammarMap>
			extends V.Type.Expression.Function<G>, HasResult<V.Type.Expression.Function<G>['returnType']> {
			readonly result?: BoundTo<'returnType'>;
		}

		export namespace Function {
			export interface Pointer<G extends GrammarMap>
				extends V.Type.Expression.Function.Pointer<G>, HasResult<V.Type.Expression.Function.Pointer<G>['returnType']> {
				readonly result: BoundTo<'returnType'>;
			}

			export interface Constructor<G extends GrammarMap>
				extends
					V.Type.Expression.Function.Constructor<G>,
					HasResult<V.Type.Expression.Function.Constructor<G>['type']> {
				readonly result: BoundTo<'type'>;
			}
		}
	}
}

export namespace Pattern {
	export namespace Expression {
		export interface Instantiation<G extends GrammarMap>
			extends
				V.Pattern.Expression.Instantiation<G>,
				WrittenName,
				HasGenericTarget<V.Pattern.Expression.Instantiation<G>['type']> {
			readonly genericTarget: BoundTo<'type'>;
			readonly name?: BoundTo<'type.name'>;
		}
	}
}

export namespace Declaration {
	export namespace Parameter {
		export interface Receiver<G extends GrammarMap> extends V.Declaration.Parameter.Receiver<G> {
			readonly name: Name.Receiver;
		}
	}

	export namespace Type {
		export interface Delegate<G extends GrammarMap>
			extends V.Declaration.Type.Delegate<G>, HasResult<V.Declaration.Type.Delegate<G>['returnType']> {
			readonly result: BoundTo<'returnType'>;
		}
	}

	export interface Function<G extends GrammarMap>
		extends V.Declaration.Function<G>, HasResult<V.Declaration.Function<G>['returnType']> {
		readonly result?: BoundTo<'returnType'>;
	}

	export namespace Function {
		export interface Signature<G extends GrammarMap>
			extends V.Declaration.Function.Signature<G>, HasResult<V.Declaration.Function.Signature<G>['returnType']> {
			readonly result?: BoundTo<'returnType'>;
		}
	}

	export namespace Member {
		export interface Operator<G extends GrammarMap>
			extends V.Declaration.Member.Operator<G>, HasResult<V.Declaration.Member.Operator<G>['returnType']> {
			readonly result: BoundTo<'returnType'>;
		}

		export interface Constructor<G extends GrammarMap>
			extends V.Declaration.Member.Constructor<G>, HasResult<V.Declaration.Member.Constructor<G>['returnType']> {
			readonly result?: BoundTo<'returnType'>;
		}

		export interface Method<G extends GrammarMap>
			extends V.Declaration.Member.Method<G>, HasResult<V.Declaration.Member.Method<G>['returnType']> {
			readonly result?: BoundTo<'returnType'>;
		}

		export namespace Method {
			export interface Signature<G extends GrammarMap>
				extends
					V.Declaration.Member.Method.Signature<G>,
					HasResult<V.Declaration.Member.Method.Signature<G>['returnType']> {
				readonly result?: BoundTo<'returnType'>;
			}

			export namespace Signature {
				export interface Abstract<G extends GrammarMap>
					extends
						V.Declaration.Member.Method.Signature.Abstract<G>,
						HasResult<V.Declaration.Member.Method.Signature.Abstract<G>['returnType']> {
					readonly result?: BoundTo<'returnType'>;
				}
			}
		}

		export namespace Signature {
			export interface Call<G extends GrammarMap>
				extends
					V.Declaration.Member.Signature.Call<G>,
					HasResult<V.Declaration.Member.Signature.Call<G>['returnType']> {
				readonly result?: BoundTo<'returnType'>;
			}

			export interface Construct<G extends GrammarMap>
				extends
					V.Declaration.Member.Signature.Construct<G>,
					HasResult<V.Declaration.Member.Signature.Construct<G>['type']> {
				readonly result?: BoundTo<'type'>;
			}
		}

		export namespace Accessor {
			export interface Getter<G extends GrammarMap>
				extends V.Declaration.Member.Accessor.Getter<G>, HasResult<V.Declaration.Member.Accessor.Getter<G>['type']> {
				readonly result?: BoundTo<'type'>;
			}

			export interface Setter<G extends GrammarMap>
				extends
					V.Declaration.Member.Accessor.Setter<G>,
					HasResult<V.Declaration.Member.Accessor.Setter<G>['returnType']> {
				readonly result?: BoundTo<'returnType'>;
			}
		}
	}
}
