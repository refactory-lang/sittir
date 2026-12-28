// Type-only proposal for the two name-bearing branches of the portable
// vocabulary. No changes to grammar node types or the runtime. The production
// Qualified member types keep their Slot<G, K, ...> definitions.
export interface Identifier {
  readonly $path: 'identifier.simple' | 'identifier.qualified' | `identifier.qualified.${string}`;
}

export namespace Identifier {
  export interface Simple extends Identifier {
    readonly $path: 'identifier.simple';
    readonly $value: string;
  }

  export interface Qualified<Name = Simple, Prefix = Simple>
    extends Identifier {
    readonly $path: 'identifier.qualified' | `identifier.qualified.${string}`;
    readonly name: Name;
    readonly qualifier?: Prefix | Qualified<Name, Prefix>;
    readonly $value?: never;
  }

  // Use the discriminated union for values, never the abstract interface.
  export type Named = Simple | Qualified;
}

// The tag of each concrete form determines its input. Only a required
// string $value qualifies a path for a bare string, as in vocabulary/map.ts.
type TextInput<T> = T extends { readonly $value: string } ? string : never;
type Input<T> = T | TextInput<T>;
const f = { $path: 'identifier.simple', $value: 'f' } as const satisfies Identifier.Simple;
const singleton = { $path: 'identifier.qualified', name: f } as const satisfies Identifier.Qualified;
const qualified = { ...singleton, qualifier: f } as const satisfies Identifier.Qualified;
const family: readonly Identifier[] = [f, singleton, qualified];
const leaves: readonly Input<Identifier.Simple>[] = ['f', f];
const paths: readonly Input<Identifier.Qualified>[] = [qualified, singleton];

// @ts-expect-error A compound is not an exact leaf input.
const wrongLeaf: Input<Identifier.Simple> = qualified;
// @ts-expect-error Qualified inputs do not acquire text shorthand via the base.
const wrongPath: Input<Identifier.Qualified> = 'f';
// @ts-expect-error Qualified names have no leaf payload.
const fakeValue: Identifier.Qualified = { ...qualified, $value: 'f' };
// @ts-expect-error A qualifier is optional, the name is required.
const missing: Identifier.Qualified = { $path: 'identifier.qualified' };
// @ts-expect-error The family selector is not a new concrete tag.
const old: Identifier.Named = { $path: 'identifier', $value: 'f' };
// @ts-expect-error The abstract parent promises no leaf operation.
type InheritedValue = Identifier['$value'];

void [family, leaves, paths, wrongLeaf, wrongPath, fakeValue, missing, old];
