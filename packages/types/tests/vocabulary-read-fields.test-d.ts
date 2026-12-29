import type * as V from '../src/vocabulary/index.ts';
import type * as Read from '../src/vocabulary/read/index.ts';
import type { BoundTo, HasModule, Named } from '../src/vocabulary/read/fields.ts';

type Check<T extends true> = T;
type Same<A, B> = [A, B] extends [B, A] ? true : false;
type Core = V.Contract<{}>;
type TypeImport = V.Type.Expression.Call.Import<Core>;
type Member = Read.Expression.Member<Core>;
type App = Read.Expression.Instantiation<Core>;
type FunctionResult = Read.Declaration.Function<Core>['result'];
type GetterResult = Read.Declaration.Member.Accessor.Getter<Core>['result'];

type ModuleOnImport = Check<TypeImport extends HasModule ? true : false>;
type RequiredModule = Check<{} extends Pick<TypeImport, 'module'> ? false : true>;
type NoSource = Check<'source' extends keyof TypeImport ? false : true>;
type MemberName = Check<Member extends Named ? true : false>;
type NameRoute = Check<Same<Member['name'], BoundTo<'property'> | undefined>>;
type AppName = Check<Same<App['name'], BoundTo<'function.name'> | undefined>>;
type AppTarget = Check<Same<App['genericTarget'], BoundTo<'function'>>>;
type FromReturn = Check<Same<FunctionResult, BoundTo<'returnType'> | undefined>>;
type FromGetter = Check<Same<GetterResult, BoundTo<'type'> | undefined>>;
type OperatorResult = Check<Same<Read.Declaration.Member.Operator<Core>['result'], BoundTo<'returnType'>>>;
type PointerResult = Check<Same<Read.Type.Expression.Function.Pointer<Core>['result'], BoundTo<'returnType'>>>;
type DelegateResult = Check<Same<Read.Declaration.Type.Delegate<Core>['result'], BoundTo<'returnType'>>>;
type NotAnInput = Check<'result' extends keyof V.BuildInput<Core, 'declaration.function'> ? false : true>;
type NotAChild = Check<'name' extends keyof V.Expression.Member<Core> ? false : true>;

type Parent = { readonly left?: string | number };
type Unchanged = Check<Same<BoundTo<'left', Parent>, string | number>>;
type Narrowed = Check<Same<BoundTo<'left', Parent, string>, string>>;
// @ts-expect-error a child cannot widen its inherited slot
type Wider = BoundTo<'left', Parent, string | number | boolean>;
// @ts-expect-error a parent binding must name an existing key
type UnknownKey = BoundTo<'lef', Parent>;

type ShiftMap = Omit<Core, 'overrides'> & {
	readonly overrides: { readonly 'expression.binary.shift.left': { readonly operand: 'x'; readonly count: 'n' } };
};
type Shift = Read.Expression.Binary.Shift.Left<ShiftMap>;
type OperandPreserved = Check<Same<Shift['operand'], 'x' | undefined>>;
type CountPreserved = Check<Same<Shift['count'], 'n' | undefined>>;
