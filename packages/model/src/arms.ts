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
