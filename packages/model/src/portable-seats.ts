export const setsOn = (container: { readonly sets?: { readonly elements?: readonly number[]; readonly modifiers: readonly string[] } }, kind: number): readonly string[] =>
	container.sets === undefined || (container.sets.elements !== undefined && !container.sets.elements.includes(kind)) ? [] : container.sets.modifiers;

export const readsWhole = (seat: { readonly within?: readonly { readonly kind?: number; readonly through?: readonly string[] }[] }, reads: readonly number[]): boolean => {
	const outer = seat.within?.[0];
	return outer !== undefined && (outer.kind === undefined || outer.through !== undefined || reads.includes(outer.kind));
};

interface MountSeat {
	readonly at: readonly [holder: number, key: string];
	readonly within?: readonly { readonly key: string }[];
}

export const mountHolderOf = ({ mounted }: { readonly mounted?: { readonly holder: number; readonly key: string } }, { at: [holder, key], within = [] }: MountSeat): 'built' | 'host' | undefined => {
	if (mounted === undefined || mounted.holder !== holder || mounted.key !== key) return undefined;
	return within.length === 0 ? 'host' : within.at(-1)!.key === key ? 'built' : undefined;
};

export const containersKey = (within: readonly object[]): string => JSON.stringify(within, (key, value: unknown) => (key === 'kind' ? undefined : value));

type ModifierContainer = Parameters<typeof setsOn>[0] & { readonly builder?: string; readonly mounted?: unknown; readonly flatten?: boolean };

const buildsWithSet = (container: ModifierContainer, kind: number): boolean =>
	setsOn(container, kind).length > 0 && container.builder !== undefined && container.mounted === undefined && container.flatten !== true;

export const modifierSeatsOf = <S extends { readonly kinds: readonly number[]; readonly within?: readonly ModifierContainer[] }>(seats: Iterable<S>, kind: number): readonly S[] => {
	const found = new Map<string, S>();
	for (const seat of seats) {
		if (!seat.kinds.includes(kind)) continue;
		const within = seat.within ?? [];
		const at = within.findIndex((container) => setsOn(container, kind).length > 0);
		const head = within[at];
		if (head === undefined || !buildsWithSet(head, kind)) continue;
		const key = containersKey(within.slice(at));
		if (!found.has(key)) found.set(key, { ...seat, kinds: [kind], within: within.slice(at) });
	}
	return [...found.values()];
};

type ListRoute = { readonly multiple: boolean; readonly list?: boolean; readonly seats: readonly { readonly many?: boolean }[] };

export const holdsList = <R extends ListRoute>(route: R): boolean => route.multiple || route.seats.some((seat) => seat.many === true);

export const buildsOnlyItem = <R extends ListRoute>(route: R): boolean => route.list === true && !holdsList(route);

export const reachApart = (a: { readonly steps: readonly { readonly key: string }[] }, b: { readonly steps: readonly { readonly key: string }[] }): boolean =>
	a.steps.some((step, i) => i < b.steps.length && step.key !== b.steps[i]!.key);

interface Wrapping {
	readonly at: readonly [number, string];
	readonly kinds: readonly number[];
	readonly many?: boolean;
	readonly within?: readonly (ModifierContainer & { readonly slots?: readonly unknown[]; readonly through?: readonly string[]; readonly holder?: number })[];
}

const wrapperKindOf = ({ at, kinds, many, within }: Wrapping): number | undefined => {
	const inner = within?.at(-1);
	if (many === true || inner === undefined || ((inner.slots?.length ?? 0) === 0 && !kinds.some((kind) => buildsWithSet(inner, kind)))) return undefined;
	return inner.through === undefined ? at[0] : inner.holder;
};

export const wrapperSeats = <S extends Wrapping>(seats: readonly S[]) =>
	seats.flatMap((seat) => {
		const kind = wrapperKindOf(seat);
		return kind === undefined ? [] : [{ at: seat.at, kinds: [kind], within: seat.within!.slice(0, -1) as NonNullable<S['within']> }];
	});

export const kindsWithWrappers = (seats: readonly Wrapping[], kinds: readonly number[]): readonly number[] => [
	...new Set([...kinds, ...seats.flatMap((seat) => (seat.kinds.some((kind) => kinds.includes(kind)) ? (wrapperKindOf(seat) ?? []) : []))])
];

export const seatsOfBuilt = <S extends Wrapping>(seats: readonly S[]) => [...seats, ...wrapperSeats(seats)];
