type Arm<K> = readonly [holds: readonly K[], needs: readonly K[]];

const within = <K>(keys: readonly K[], of: readonly K[]): boolean => keys.every((key) => of.includes(key));

const covers = <K>(a: Arm<K>, b: Arm<K>): boolean => within(b[0], a[0]) && within(a[1], b[1]);

const meets = <K>(a: Arm<K>, b: Arm<K>): boolean => within(b[1], a[0]) && within(a[1], b[0]);

function admits<K>(arms: readonly Arm<K>[], asked: Arm<K>): boolean {
	if (arms.some((arm) => covers(arm, asked))) return true;
	const meeting = arms.filter((arm) => meets(arm, asked));
	if (meeting.length === 0) return false;
	const [[armHolds, armNeeds]] = meeting as [Arm<K>, ...Arm<K>[]];
	const [holds, needs] = asked;
	const key = holds.find((held) => !needs.includes(held) && (armNeeds.includes(held) || !armHolds.includes(held)))!;
	return admits(meeting, [holds, [...needs, key]]) && admits(meeting, [holds.filter((held) => held !== key), needs]);
}

export function widestArms<K>(arms: readonly Arm<K>[]): readonly Arm<K>[] {
	const keys = [...new Set(arms.flatMap(([holds]) => holds))];
	const widened = arms.map((arm) =>
		keys.reduce<Arm<K>>((held, key) => {
			const [holds, needs] = held;
			const wider: Arm<K> = holds.includes(key) ? [holds, needs.filter((needed) => needed !== key)] : [keys.filter((other) => other === key || holds.includes(other)), needs];
			return admits(arms, wider) ? wider : held;
		}, arm)
	);
	return widened.filter((arm, at) => !widened.some((other, i) => i !== at && covers(other, arm) && (i < at || !covers(arm, other))));
}
