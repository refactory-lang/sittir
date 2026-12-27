import type { LooseConfigOf, LooseValue } from '../src/index.ts';

interface Name {
	readonly $type: 1;
	$text(): string;
}
interface Integer {
	readonly $type: 2;
	readonly _digits: string;
	readonly _suffix?: 'l';
	readonly digits: () => string;
	readonly suffix: () => 'l' | undefined;
}
interface Pair {
	readonly $type: 3;
	readonly _left: Name;
	readonly _right: Name;
	readonly left: () => Name;
	readonly right: () => Name;
}
interface Scalars {
	2: number | bigint;
}

export const takesTheScalarOfOneKind: LooseValue<Integer, Scalars> = 1;
export const takesTheScalarAmongKinds: LooseValue<Name | Integer | Pair, Scalars> = 1;
export const takesEveryScalarOfTheKind: LooseValue<Name | Integer | Pair, Scalars> = 10n;
export const takesTheScalarInAList: LooseValue<readonly (Name | Integer | Pair)[], Scalars> = [1, 'a', 10n];

// @ts-expect-error no kind of the slot is built from a number
export const refusesAScalarOfNoKind: LooseValue<Name | Pair, Scalars> = 1;
// @ts-expect-error the kind is built from a number, not from a boolean
export const refusesAnotherScalar: LooseValue<Name | Integer | Pair, Scalars> = true;

interface Dimension {
	readonly $type: 4;
	readonly _length: Name | Integer;
	readonly __slotNames__?: { readonly _length: 'length' };
	readonly length: () => Name | Integer;
}

export const takesABagWithALength: LooseConfigOf<Dimension, Scalars> = { length: 1 };
// @ts-expect-error an array has a numeric length of its own, and is no bag of slots
export const refusesAnArrayAsTheBag: LooseConfigOf<Dimension, Scalars> = [];
export const takesOneOfAList: LooseValue<readonly [Dimension, ...Dimension[]], Scalars> = { length: 1 };
// @ts-expect-error a list of at least one refuses the empty list
export const refusesTheEmptyList: LooseValue<readonly [Dimension, ...Dimension[]], Scalars> = [];
