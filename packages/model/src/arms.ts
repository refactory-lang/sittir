type ArmRow<K> = readonly [holds: readonly K[], needs: readonly K[]];

const within = <K>(keys: readonly K[], of: readonly K[]): boolean => keys.every((key) => of.includes(key));

export function armsDiffer<K>(arms: readonly ArmRow<K>[]): boolean {
	const same = (a: readonly K[], b: readonly K[]): boolean => within(a, b) && within(b, a);
	const [first] = arms;
	return first !== undefined && arms.some(([holds, needs]) => !same(holds, first[0]) || !same(needs, first[1]));
}

export function armsRequireSlot<K>(arms: readonly ArmRow<K>[], slot: K): boolean {
	const holding = arms.filter(([holds]) => holds.includes(slot));
	const without = (keys: readonly K[]): K[] => keys.filter((key) => key !== slot);
	return (
		holding.length > 0 &&
		!holding.some(([holds, needs]) => arms.some(([others, wanted]) => within(without(needs), others) && within(wanted, without(holds))))
	);
}

export function armAdmits<K>(needs: readonly K[], holds: (key: K) => boolean, least: readonly K[], most: readonly K[] = least): boolean {
	return within(needs, least) && most.every(holds);
}

export function armsAfter<K>(arms: readonly ArmRow<K>[], filled: readonly K[], slot: K, fills: boolean): readonly K[] {
	const others = filled.filter((key) => key !== slot);
	if (!fills) return others;
	const kept = arms.filter(([holds]) => holds.includes(slot)).flatMap(([holds]) => holds);
	return [...others.filter((key) => kept.includes(key)), slot];
}

export interface ArmLoss<K> {
	readonly emptied: boolean;
	readonly filled: boolean;
	readonly beside?: K;
}

export function armsLostBy<K>(arms: readonly ArmRow<K>[], slot: K): ArmLoss<K> {
	const keeps = (fills: boolean, least: readonly K[], most: readonly K[]): boolean => {
		const after = (filled: readonly K[]): readonly K[] => armsAfter(arms, filled, slot, fills);
		return arms.some(([holds, needs]) => armAdmits(needs, (key) => holds.includes(key), after(least), after(most)));
	};
	const holding = arms.filter(([holds]) => holds.includes(slot));
	const others = arms.filter(([holds]) => !holds.includes(slot));
	const emptied = holding.some(([holds, needs]) => needs.includes(slot) && !keeps(false, needs, holds));
	if (others.every(([holds, needs]) => keeps(true, needs, holds))) return { emptied, filled: false };
	const told = (key: K): boolean => holding.every(([, needs]) => needs.includes(key)) && others.every(([holds, needs]) => !holds.includes(key) || keeps(true, [...needs, key], holds));
	const beside = holding.flatMap(([, needs]) => needs).find((key) => key !== slot && told(key));
	return { emptied, filled: true, ...(beside === undefined ? {} : { beside }) };
}
