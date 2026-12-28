import { armAdmits } from '@sittir/model/arms';

type Arm<K> = readonly [holds: readonly K[], needs: readonly K[]];

const within = <K>(keys: readonly K[], of: readonly K[]): boolean => keys.every((key) => of.includes(key));

const fillingsOf = <K>(keys: readonly K[]): readonly (readonly K[])[] =>
	keys.reduce<readonly (readonly K[])[]>((fillings, key) => [...fillings, ...fillings.map((filled) => [...filled, key])], [[]]);

const admittedBy = <K>(arms: readonly Arm<K>[], filled: readonly K[]): boolean => arms.some(([holds, needs]) => armAdmits(needs, (key) => holds.includes(key), filled));

const covers = <K>(a: Arm<K>, b: Arm<K>): boolean => within(b[0], a[0]) && within(a[1], b[1]);

export function widestArms<K>(arms: readonly Arm<K>[]): readonly Arm<K>[] {
	const keys = [...new Set(arms.flatMap(([holds]) => holds))];
	const admitted = ([holds, needs]: Arm<K>): boolean => fillingsOf(holds.filter((key) => !needs.includes(key))).every((filled) => admittedBy(arms, [...needs, ...filled]));
	const widened = arms.map((arm) =>
		keys.reduce<Arm<K>>((held, key) => {
			const [holds, needs] = held;
			const wider: Arm<K> = holds.includes(key) ? [holds, needs.filter((needed) => needed !== key)] : [keys.filter((other) => other === key || holds.includes(other)), needs];
			return admitted(wider) ? wider : held;
		}, arm)
	);
	return widened.filter((arm, at) => !widened.some((other, i) => i !== at && covers(other, arm) && (i < at || !covers(arm, other))));
}
