import type * as T from '../src/types.ts';
import type { TSKindId } from '../src/types.ts';

type Equals<A, B> = (<X>() => X extends A ? 1 : 2) extends <X>() => X extends B ? 1 : 2 ? true : false;
function expectTrue<_T extends true>(): void {}

export function importNamesKeepTheirOwnType(): void {
	expectTrue<Equals<T.Names.Bound['$type'], TSKindId.Names>>();
	expectTrue<Equals<T.Names.Parsed['$type'], TSKindId.Names>>();
	expectTrue<Equals<T.Names['_delimiter'], T.ImportList['_delimiter']>>();
}

export function aMethodReadsThroughItsWrappers(): void {
	expectTrue<Equals<ReturnType<T.MethodDeclaration['parameters']>, ReturnType<T.FunctionDefinition['parameters']>>>();
}
