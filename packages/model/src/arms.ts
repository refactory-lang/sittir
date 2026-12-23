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

export function armAdmits<K>(filled: readonly K[], needs: readonly K[], holds: (key: K) => boolean): boolean {
	return filled.every(holds) && within(needs, filled);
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

const fillingsOf = <K>([holds, needs]: ArmRow<K>): readonly (readonly K[])[] =>
	holds.filter((key) => !needs.includes(key)).reduce<readonly (readonly K[])[]>((fillings, key) => [...fillings, ...fillings.map((filling) => [...filling, key])], [needs]);

export function armsLostBy<K>(arms: readonly ArmRow<K>[], slot: K): ArmLoss<K> {
	const fillings = arms.flatMap(fillingsOf);
	const keeps = (fills: boolean) => (filled: readonly K[]) => {
		const after = armsAfter(arms, filled, slot, fills);
		return arms.some(([holds, needs]) => armAdmits(after, needs, (key) => holds.includes(key)));
	};
	const emptied = !fillings.every(keeps(false));
	const kept = fillings.filter(keeps(true));
	if (kept.length === fillings.length) return { emptied, filled: false };
	const beside = arms.flatMap(([holds]) => holds).find((key) => key !== slot && fillings.every((filling) => filling.includes(key) === kept.includes(filling)));
	return { emptied, filled: true, ...(beside === undefined ? {} : { beside }) };
}
