import type { PortableContainer, PortableSeat } from '@sittir/types';

export const setsOn = (container: PortableContainer, kind: number): readonly string[] =>
	container.sets === undefined || (container.sets.elements !== undefined && !container.sets.elements.includes(kind)) ? [] : container.sets.flags;

export const flagContainersOf = (seats: Iterable<PortableSeat>, kind: number): readonly (readonly PortableContainer[])[] => {
	const chains = new Map<string, readonly PortableContainer[]>();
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
