export const setsOn = (container: { readonly sets?: { readonly elements?: readonly number[]; readonly flags: readonly string[] } }, kind: number): readonly string[] =>
	container.sets === undefined || (container.sets.elements !== undefined && !container.sets.elements.includes(kind)) ? [] : container.sets.flags;

export const readsWhole = (seat: { readonly within?: readonly { readonly kind?: number; readonly through?: readonly string[] }[] }, reads: readonly number[]): boolean => {
	const outer = seat.within?.[0];
	return outer !== undefined && (outer.kind === undefined || outer.through !== undefined || reads.includes(outer.kind));
};

export const flagContainersOf = <C extends Parameters<typeof setsOn>[0] & { readonly builder?: string; readonly mounted?: unknown; readonly flatten?: boolean }>(
	seats: Iterable<{ readonly kinds: readonly number[]; readonly within?: readonly C[] }>,
	kind: number
): readonly (readonly C[])[] => {
	const chains = new Map<string, readonly C[]>();
	for (const seat of seats) {
		if (!seat.kinds.includes(kind)) continue;
		const within = seat.within ?? [];
		const at = within.findIndex((container) => setsOn(container, kind).length > 0);
		const head = within[at];
		if (head === undefined || head.builder === undefined || head.mounted !== undefined || head.flatten === true) continue;
		chains.set(JSON.stringify(within.slice(at)), within.slice(at));
	}
	return [...chains.values()];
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
	readonly within?: readonly { readonly slots?: readonly unknown[] }[];
}

const wraps = (seat: Wrapping): boolean => seat.many !== true && (seat.within?.at(-1)?.slots?.length ?? 0) > 0;

export const wrapperSeats = <S extends Wrapping>(seats: readonly S[]) =>
	seats.flatMap((seat) => (wraps(seat) ? [{ at: seat.at, kinds: [seat.at[0]], within: seat.within!.slice(0, -1) as NonNullable<S['within']> }] : []));

export const kindsWithWrappers = (seats: readonly Wrapping[], kinds: readonly number[]): readonly number[] => [
	...new Set([...kinds, ...seats.flatMap((seat) => (wraps(seat) && seat.kinds.some((kind) => kinds.includes(kind)) ? [seat.at[0]] : []))])
];

export const seatsOfBuilt = <S extends Wrapping>(seats: readonly S[]) => [...seats, ...wrapperSeats(seats)];
