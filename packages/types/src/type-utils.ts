export type NarrowedKeys<T, Markers = never> = [Extract<Exclude<keyof T, '$type' | Markers>, `_${string}` | `$${string}` | symbol | number>] extends [never] ? Exclude<keyof T, '$type' | Markers> : never;

export type ReadAt<T, P extends PropertyKey> = T extends { readonly [Q in P]: () => infer Read } ? Read : never;

export type IsExactly<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
