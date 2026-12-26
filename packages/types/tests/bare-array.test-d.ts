/**
 * Type-level tests for the arrays a slot takes beside several kinds: the items of its default list. A list whose coercer
 * takes its items bare says so in its row; for a list that has no such row the hint names the slot of the items.
 *
 * Run with: pnpm --filter @sittir/types type-check
 */

import type { BareArray, HoldsSource, LooseConfigOf, NodeNs } from '../src/index.ts';

declare enum Kind {
	Name = 1,
	Names = 2,
	Lead = 3,
	Listed = 4,
	Spread = 5
}

interface Name {
	readonly $type: Kind.Name;
	$text(): string;
}
interface Names {
	readonly $type: Kind.Names;
	readonly _items: readonly [Name, ...Name[]];
	readonly __slotNames__?: { readonly _items: 'items' };
	readonly items: () => readonly [Name, ...Name[]];
}
interface Lead {
	readonly $type: Kind.Lead;
	readonly _own: Name;
	readonly __slotNames__?: { readonly _own: 'own' };
	readonly own: () => Name;
}

/** Holds the list, whose row says that it takes its items bare. */
interface Listed {
	readonly $type: Kind.Listed;
	readonly _elements?: Names | Lead;
	readonly __slotNames__?: { readonly _elements: 'elements' };
	readonly __looseHints__?: { readonly elements?: BareArray<Names, 'items'> | readonly [] };
	readonly elements: () => Names | Lead | undefined;
}
/** Holds the same list, with a row that says nothing. */
interface Spread {
	readonly $type: Kind.Spread;
	readonly _elements?: Names | Lead;
	readonly __slotNames__?: { readonly _elements: 'elements' };
	readonly __looseHints__?: { readonly elements?: BareArray<Names, 'items'> | readonly [] };
	readonly elements: () => Names | Lead | undefined;
}

interface LeadNs extends NodeNs<Lead, {}, {}, BareRows, Lead, never, Kind.Lead> {}
interface BareNamesNs extends NodeNs<Names, {}, {}, BareRows, Names, 'items', Kind.Names> {}
interface PlainNamesNs extends NodeNs<Names, {}, {}, PlainRows, Names, never, Kind.Names> {}
interface PlainLeadNs extends NodeNs<Lead, {}, {}, PlainRows, Lead, never, Kind.Lead> {}
interface BareRows {
	readonly [Kind.Names]: BareNamesNs;
	readonly [Kind.Lead]: LeadNs;
}
interface PlainRows {
	readonly [Kind.Names]: PlainNamesNs;
	readonly [Kind.Lead]: PlainLeadNs;
}

type ListedConfig = LooseConfigOf<Listed, {}, {}, [], BareRows>;
type SpreadConfig = LooseConfigOf<Spread, {}, {}, [], PlainRows>;
declare const name: Name & HoldsSource;
declare const lead: Lead & HoldsSource;

export const takesTheItems: readonly ListedConfig[] = [{ elements: ['a', name] }, { elements: [name] }, { elements: [] }];
export const takesTheItemsOfTheNamedSlot: readonly SpreadConfig[] = [{ elements: ['a', name] }, { elements: [name] }, { elements: [] }];

// @ts-expect-error a lead is no item of the list
export const refusesAnotherKind: SpreadConfig = { elements: [lead] };
// @ts-expect-error the hint says what an array builds, and nothing about a lone item
export const refusesALoneItem: SpreadConfig = { elements: 'a' };
// @ts-expect-error a number is no item of the list
export const refusesANumber: SpreadConfig = { elements: [1] };
