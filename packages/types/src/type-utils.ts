type NarrowingKeys = '$type' | '__slotHints__' | '__draftSlots__';

export type NarrowedKeys<T, Markers = never> = [Extract<Exclude<keyof T, NarrowingKeys | Markers>, `_${string}` | `$${string}` | symbol | number>] extends [never] ? Exclude<keyof T, NarrowingKeys | Markers> : never;

export type ReadAt<T, P extends PropertyKey> = T extends { readonly [Q in P]: () => infer Read } ? Read : never;

export type ItemOfRead<Read> = Read extends readonly (infer Item)[] ? Item : Read;

export type IsExactly<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

export type IsKindConstant<V extends number> = `${V}` extends `${infer N extends number}` ? (IsExactly<V, N> extends true ? false : true) : false;
