import { describe, expectTypeOf, it } from 'vitest';
import type { Admit, BoundOf, FoldItems, FoldRead, NodeMarker, HoldsTree, ListItems, ListOptions, ParsedOf, SlotHint, ListSlotHint, ListViewHint, NodeMethods, WithNode } from '../src/index.ts';

const enum K {
	Fn = 1,
	Params = 2,
	Param = 3,
	Kw = 4,
	Items = 5,
	Lone = 6
}
type ParamRow =
	| [...items: Admit<Param>[]]
	| [options: ListOptions<{ delimiter?: 0 | 2 }>, ...items: Admit<Param>[]]
	| [items: ListItems<Admit<Param>[]>];
interface Param {
	readonly $type: K.Param;
	readonly _name: string;
	name(): string;
	readonly __slotHints__?: { name: SlotHint<string> };
}
interface Items {
	readonly $type: K.Items;
	readonly _element: readonly Param[];
	element(): readonly Param[];
	readonly __slotHints__?: {
		element: SlotHint<readonly Param[], false, true>;
		$listView: ListViewHint<Param, { delimiter?: 0 | 2 }>;
	};
}
interface Params {
	readonly $type: K.Params;
	readonly _items?: Items;
	items(): Items | undefined;
	readonly __slotHints__?: {
		items: SlotHint<Items, true>;
		$listView: ListViewHint<Param, { delimiter?: 0 | 2 }>;
		$listSlots: { items: ListSlotHint<ParamRow, true> };
	};
}
interface Fn {
	readonly $type: K.Fn;
	readonly _params: Params;
	readonly _kw?: K.Kw;
	params(): Params;
	kw(): K.Kw | undefined;
	readonly __slotHints__?: {
		params: SlotHint<Params>;
		kw: SlotHint<K.Kw, true>;
		$listSlots: { params: ListSlotHint<ParamRow> };
	};
}
interface Lone {
	readonly $type: K.Lone;
	readonly _items: Items;
	items(): Items;
	readonly __slotHints__?: {
		items: SlotHint<{ readonly $type: K.Items; readonly element: () => readonly [Param] }>;
		$listSlots: { items: ListSlotHint<[...items: [Admit<Param>]] | [items: ListItems<[Admit<Param>]>]> };
	};
}
declare namespace Param {
	interface Bound extends BoundOf<Param, ByB>, Pick<NodeMethods, '$render'>, NodeMarker {
		readonly $with: WithNode<this, ByB>;
	}
	interface Parsed extends ParsedOf<Param, ByP>, Pick<NodeMethods, '$render'>, NodeMarker, HoldsTree {
		readonly $with: WithNode<this, ByB>;
	}
}
declare namespace Items {
	interface Bound extends BoundOf<Items, ByB>, Pick<NodeMethods, '$render'>, NodeMarker {
		readonly $with: WithNode<this, ByB>;
	}
	interface Parsed extends ParsedOf<Items, ByP>, Pick<NodeMethods, '$render'>, NodeMarker, HoldsTree {
		readonly $with: WithNode<this, ByB>;
	}
}
declare namespace Params {
	interface Bound extends BoundOf<Params, ByB>, Pick<NodeMethods, '$render'>, NodeMarker {
		readonly $with: WithNode<this, ByB>;
	}
	interface Parsed extends ParsedOf<Params, ByP>, Pick<NodeMethods, '$render'>, NodeMarker, HoldsTree {
		readonly $with: WithNode<this, ByB>;
	}
}
declare namespace Fn {
	interface Bound extends BoundOf<Fn, ByB>, Pick<NodeMethods, '$render'>, NodeMarker {
		readonly $with: WithNode<this, ByB>;
	}
	interface Parsed extends ParsedOf<Fn, ByP>, Pick<NodeMethods, '$render'>, NodeMarker, HoldsTree {
		readonly $with: WithNode<this, ByB>;
	}
}
declare namespace Lone {
	interface Bound extends BoundOf<Lone, ByB>, Pick<NodeMethods, '$render'>, NodeMarker {
		readonly $with: WithNode<this, ByB>;
	}
}
interface ByB {
	[K.Lone]: Lone.Bound;
	[K.Fn]: Fn.Bound;
	[K.Params]: Params.Bound;
	[K.Param]: Param.Bound;
	[K.Items]: Items.Bound;
}
interface ByP {
	[K.Fn]: Fn.Parsed;
	[K.Params]: Params.Parsed;
	[K.Param]: Param.Parsed;
	[K.Items]: Items.Parsed;
}

declare const fn: Fn.Parsed;
declare const built: Params.Bound;
declare const items: Items.Bound;
declare const storageParams: Params;
declare const bound: Fn.Bound;
declare const param: Param.Bound;
declare const storageParam: Param;
declare const owner: Params.Parsed;
declare const lone: Lone.Bound;

describe('BoundOf / ParsedOf', () => {
	it('children resolve to their own Parsed', () => {
		expectTypeOf(fn.params()).toEqualTypeOf<Params.Parsed>();
	});
	it('a kind-id-stored child stays its id', () => {
		expectTypeOf(fn.kw()).toEqualTypeOf<K.Kw | undefined>();
	});
	it('a list owner and its list node read as a ReadonlyArray of the items and carry the options', () => {
		const ps = fn.params();
		expectTypeOf(ps).toExtend<ReadonlyArray<Param.Parsed>>();
		expectTypeOf(ps[0]).toEqualTypeOf<Param.Parsed | undefined>();
		expectTypeOf(ps.map((p) => p.name())).toEqualTypeOf<string[]>();
		expectTypeOf(ps.items()).toEqualTypeOf<Items.Parsed | undefined>();
		expectTypeOf(ps.items()!).toExtend<ReadonlyArray<Param.Parsed>>();
		expectTypeOf(ps.delimiter).toEqualTypeOf<0 | 2 | undefined>();
	});
	it('an optional list stays optional after clearing or setting it', () => {
		expectTypeOf(owner.$with.items([]).items()).toEqualTypeOf<Items.Bound | undefined>();
		expectTypeOf(owner.$with.items([param]).items()).toEqualTypeOf<Items.Bound | undefined>();
		expectTypeOf(bound.$with.params([]).params()).toEqualTypeOf<Params.Bound>();
		// @ts-expect-error a list that holds one item takes no empty array
		lone.$with.items([]);
	});
	it('$with retypes only the replaced slot, and chains accumulate', () => {
		const d1 = fn.$with.params(built);
		expectTypeOf(d1.params()).toEqualTypeOf<Params.Bound>();
		expectTypeOf(d1.kw()).toEqualTypeOf<K.Kw | undefined>();
		const d2 = d1.$with.kw(K.Kw);
		expectTypeOf(d2.params()).toEqualTypeOf<Params.Bound>();
		expectTypeOf(d2.kw()).toEqualTypeOf<K.Kw | undefined>();
	});
	it('an optional slot can be cleared', () => {
		expectTypeOf(fn.$with.kw()).toHaveProperty('kw');
	});
	it('a storage-shaped input is refused: a node slot admits built nodes by kind', () => {
		// @ts-expect-error storage interface is not a node
		fn.$with.params(storageParams);
		// @ts-expect-error storage interface is not a node
		owner.$with.items(storageParam);
	});
	it('a wrong input is rejected', () => {
		// @ts-expect-error Params.Bound expected
		fn.$with.params('x');
	});
	it('a slot that holds a list takes its builder arguments', () => {
		expectTypeOf(owner.$with.items(param, param).items()).toEqualTypeOf<Items.Bound | undefined>();
		expectTypeOf(owner.$with.items({ delimiter: 2 }, param)).toHaveProperty('items');
		expectTypeOf(owner.$with.items(items)).toHaveProperty('items');
		expectTypeOf(owner.$with.items()).toHaveProperty('items');
		expectTypeOf(fn.$with.params(param, param).params()).toEqualTypeOf<Params.Bound>();
		expectTypeOf(fn.$with.params(...fn.params())).toHaveProperty('params');
	});
	it('a slot that holds a list takes one array of its items, so a value read from it passes back', () => {
		expectTypeOf(fn.$with.params([param, param]).params()).toEqualTypeOf<Params.Bound>();
		expectTypeOf(fn.$with.params(fn.params())).toHaveProperty('params');
		// @ts-expect-error a lone array is the item list, never one item whose own value is a list
		fn.$with.params([[param]]);
		// @ts-expect-error an array beside items is no item
		fn.$with.params(param, [param]);
	});
	it('a list node of another kind is not taken as the options bag', () => {
		// @ts-expect-error an Items node is not a Params node, and a node is never options
		fn.$with.params(items);
		// @ts-expect-error a node is never options, even with items after it
		fn.$with.params(items, param);
	});
	it('$with has no call signature, a list owner included', () => {
		// @ts-expect-error not callable
		fn.$with(built);
		// @ts-expect-error not callable
		owner.$with(param);
	});
	it('Bound $with returns Bound', () => {
		expectTypeOf(bound.$with.params(built).params()).toEqualTypeOf<Params.Bound>();
	});
});

interface Facts {
	readonly nodes: {};
	readonly scalars: {};
	readonly slots: {};
}
interface SuperSlot {
	readonly texts: { readonly super: K.Kw };
	readonly leaf: never;
}
type HeldItems = readonly (Param.Bound | K.Kw)[];

describe('FoldItems', () => {
	it('skips a leading object only when all its keys belong to the list options', () => {
		type ItemsOf<A> = FoldItems<A, K.Items, 'element', 'separator' | 'delimiter', true>;
		type Group = { content: Param.Bound };
		type Options = ListOptions<{ separator?: ','; delimiter?: 2 }>;
		type Pair = ItemsOf<[Options, Group, Param.Bound]>['element'];
		expectTypeOf<Pair['length']>().toEqualTypeOf<2>();
		expectTypeOf<Pair[0]>().toEqualTypeOf<Group>();
		type Mixed = { delimiter: 2; content: Param.Bound };
		expectTypeOf<ItemsOf<[Mixed]>['element']>().toEqualTypeOf<readonly [Mixed]>();
		expectTypeOf<ItemsOf<[{ element: [Param.Bound] }]>>().toEqualTypeOf<{ element: [Param.Bound] }>();
		type Either = ItemsOf<[Options | Group, Param.Bound]>['element'];
		expectTypeOf<Either['length']>().toEqualTypeOf<1 | 2>();
		expectTypeOf<ItemsOf<[undefined, Param.Bound]>['element']['length']>().toEqualTypeOf<2>();
		expectTypeOf<ItemsOf<[{}, Param.Bound]>['element']['length']>().toEqualTypeOf<1>();
	});
});

describe('FoldRead', () => {
	it('reads a list item by item, as a list that is not written to', () => {
		expectTypeOf<FoldRead<[Param.Bound, 'super'], SuperSlot, HeldItems, Facts>>().toEqualTypeOf<readonly [Param.Bound, K.Kw]>();
		expectTypeOf<FoldRead<Param.Bound[], SuperSlot, HeldItems, Facts>>().toEqualTypeOf<readonly Param.Bound[]>();
	});
	it('reads an array of unknown length as one that may be empty', () => {
		type Items = readonly [Param.Bound, ...Param.Bound[]];
		expectTypeOf<FoldRead<Param.Bound[], SuperSlot, Items, Facts>>().toEqualTypeOf<readonly Param.Bound[]>();
		expectTypeOf<FoldRead<Param.Bound[], SuperSlot, Items | undefined, Facts>>().toEqualTypeOf<Items | undefined>();
		expectTypeOf<FoldRead<[...Param.Bound[], Param.Bound], SuperSlot, Items, Facts>>().toEqualTypeOf<Items>();
		expectTypeOf<FoldRead<[...Param.Bound[], 'super'], SuperSlot, readonly [Param.Bound | K.Kw, ...(Param.Bound | K.Kw)[]], Facts>>().toEqualTypeOf<readonly [Param.Bound | K.Kw, ...(Param.Bound | K.Kw)[]]>();
		expectTypeOf<FoldRead<[], SuperSlot, Items, Facts>>().toEqualTypeOf<readonly []>();
		expectTypeOf<FoldRead<[], SuperSlot, Items | undefined, Facts>>().toEqualTypeOf<undefined>();
	});
	it('reads an array of unknown length given for a list whose last seat takes one more kind as such a list', () => {
		type Each = readonly [Param.Bound, ...Param.Bound[]];
		type Ended = Each | readonly [...Param.Bound[], Param.Bound | K.Kw];
		expectTypeOf<FoldRead<[Param.Bound, ...Param.Bound[]], SuperSlot, Ended, Facts>>().toEqualTypeOf<Each>();
		expectTypeOf<FoldRead<[...Param.Bound[], Param.Bound], SuperSlot, Ended, Facts>>().toEqualTypeOf<Each>();
		expectTypeOf<FoldRead<[...Param.Bound[], 'super'], SuperSlot, Ended, Facts>>().toEqualTypeOf<readonly [...Param.Bound[], K.Kw]>();
		expectTypeOf<FoldRead<Param.Bound[], SuperSlot, Ended, Facts>>().toEqualTypeOf<readonly Param.Bound[]>();
		expectTypeOf<FoldRead<Param.Bound[], SuperSlot, Ended | undefined, Facts>>().toEqualTypeOf<Each | undefined>();
		expectTypeOf<FoldRead<[Param.Bound, 'super'], SuperSlot, Ended, Facts>>().toEqualTypeOf<readonly [Param.Bound, K.Kw]>();
		expectTypeOf<readonly [...Param.Bound[], K.Kw]>().toExtend<Ended>();
	});
	it('reads one value given for a list as a list of it', () => {
		expectTypeOf<FoldRead<'super', SuperSlot, HeldItems, Facts>>().toEqualTypeOf<readonly [K.Kw]>();
		expectTypeOf<FoldRead<Param.Bound, SuperSlot, HeldItems, Facts>>().toEqualTypeOf<readonly [Param.Bound]>();
	});
	it('reads a left-out list as left out', () => {
		expectTypeOf<FoldRead<undefined, SuperSlot, HeldItems, Facts>>().toEqualTypeOf<readonly []>();
		expectTypeOf<FoldRead<Param.Bound[] | undefined, SuperSlot, HeldItems | undefined, Facts>>().toEqualTypeOf<readonly Param.Bound[] | undefined>();
	});
	it('reads a wrapper it is given through the accessor the slot reads it by, and any other node as before', () => {
		interface ThroughItems extends SuperSlot {
			readonly through: { readonly [K.Items]: 'element' };
		}
		interface Narrow extends Items.Bound {
			readonly element: () => readonly [Param.Bound];
		}
		expectTypeOf<FoldRead<Narrow, ThroughItems, HeldItems, Facts>>().toEqualTypeOf<readonly [Param.Bound]>();
		expectTypeOf<FoldRead<Narrow | undefined, ThroughItems, HeldItems | undefined, Facts>>().toEqualTypeOf<readonly [Param.Bound] | undefined>();
		expectTypeOf<FoldRead<Param.Bound, ThroughItems, HeldItems, Facts>>().toEqualTypeOf<readonly [Param.Bound]>();
		interface Two extends Items.Bound {
			readonly element: () => readonly [Param.Bound, Param.Bound];
		}
		expectTypeOf<FoldRead<readonly [Two], ThroughItems, HeldItems, Facts>>().toEqualTypeOf<readonly [Param.Bound, Param.Bound]>();
		expectTypeOf<FoldRead<readonly [Param.Bound], ThroughItems, HeldItems, Facts>>().toEqualTypeOf<readonly [Param.Bound]>();
		expectTypeOf<FoldRead<Narrow, SuperSlot, HeldItems, Facts>>().toEqualTypeOf<HeldItems>();
	});
	it('reads an array as the list kind an array builds there, and an array that may be empty as absent too', () => {
		interface ListedItems {
			readonly texts: {};
			readonly leaf: never;
			readonly list: K.Items;
		}
		type Held = Items.Bound | Params.Bound | undefined;
		expectTypeOf<FoldRead<[Param.Bound], ListedItems, Held, Facts>>().toEqualTypeOf<Items.Bound>();
		expectTypeOf<FoldRead<Param.Bound[], ListedItems, Held, Facts>>().toEqualTypeOf<Items.Bound | undefined>();
		expectTypeOf<FoldRead<[], ListedItems, Held, Facts>>().toEqualTypeOf<undefined>();
		expectTypeOf<FoldRead<readonly never[], ListedItems, Held, Facts>>().toEqualTypeOf<undefined>();
		expectTypeOf<FoldRead<[], ListedItems, Items.Bound | readonly never[], Facts>>().toEqualTypeOf<readonly never[]>();
		expectTypeOf<FoldRead<[Param.Bound], ListedItems, Items.Bound | Params.Bound | readonly never[], Facts>>().toEqualTypeOf<Items.Bound>();
		expectTypeOf<FoldRead<Params.Bound, ListedItems, Held, Facts>>().toEqualTypeOf<Params.Bound>();
		expectTypeOf<FoldRead<[Param.Bound], SuperSlot, Held, Facts>>().toEqualTypeOf<Held>();
	});
	it('reads what it cannot tell as the slot does', () => {
		expectTypeOf<FoldRead<'a', { readonly texts: {}; readonly leaf: never }, Param.Bound | K.Kw, Facts>>().toEqualTypeOf<Param.Bound | K.Kw>();
		expectTypeOf<FoldRead<{ readonly name: 'a' }, SuperSlot, Param.Bound | K.Kw, Facts>>().toEqualTypeOf<Param.Bound | K.Kw>();
	});
	it('reads a value typed any as any, given for the slot or as an item of its list', () => {
		expectTypeOf<FoldRead<any, SuperSlot, Param.Bound | K.Kw, Facts>>().toBeAny();
		expectTypeOf<FoldRead<[any, 'super'], SuperSlot, HeldItems, Facts>>().toEqualTypeOf<readonly [any, K.Kw]>();
	});
	it('reads a kind id as itself, and a plain number as an id or nothing the slot holds', () => {
		expectTypeOf<FoldRead<K.Kw, SuperSlot, Param.Bound | K.Kw, Facts>>().toEqualTypeOf<K.Kw>();
		expectTypeOf<FoldRead<number, SuperSlot, Param.Bound, Facts>>().toEqualTypeOf<Param.Bound>();
	});
});

describe('a setter over a list held to one item', () => {
	it('takes that item, spread or as one array', () => {
		expectTypeOf(lone.$with.items(param)).toHaveProperty('items');
		expectTypeOf(lone.$with.items([param])).toHaveProperty('items');
	});
	it('refuses two items, none, and a list that may hold more', () => {
		// @ts-expect-error the list holds one item
		lone.$with.items(param, param);
		// @ts-expect-error the list holds one item
		lone.$with.items([param, param]);
		// @ts-expect-error the list holds one item
		lone.$with.items();
		// @ts-expect-error a list of any length is not a list of one
		lone.$with.items(items);
	});
});
