export const setsOn = (container: { readonly sets?: { readonly elements?: readonly number[]; readonly modifiers: readonly string[] } }, kind: number): readonly string[] =>
	container.sets === undefined || (container.sets.elements !== undefined && !container.sets.elements.includes(kind)) ? [] : container.sets.modifiers;

export const readsWhole = (seat: { readonly within?: readonly { readonly kind?: number; readonly through?: readonly string[] }[] }, reads: readonly number[]): boolean => {
	const outer = seat.within?.[0];
	return outer !== undefined && (outer.kind === undefined || outer.through !== undefined || reads.includes(outer.kind));
};

export const modifierContainersOf = <C extends Parameters<typeof setsOn>[0] & { readonly builder?: string; readonly mounted?: unknown; readonly flatten?: boolean }>(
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
