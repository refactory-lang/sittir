import { parsesUnderOwnName } from '../../dsl/symbol-table.ts';
import { compareOrdinal } from '../../util/ordinal.ts';
import type { DisplayUnionMember } from '@semmetree/model/node-model-members';
import type { KindEntryLike } from '@semmetree/model/symbol-table';
import type { Seat } from '@semmetree/model/node-model-members';
import { emittedArmPath, type PolymorphWires } from './polymorphs.ts';

export function shownAsOf(
	displayUnions: Readonly<Record<string, readonly DisplayUnionMember[]>>,
	fieldAliasMap: Readonly<Record<string, Readonly<Record<string, string>>>>,
	kindEntries: readonly KindEntryLike[]
): ReadonlyMap<string, readonly string[]> {
	const shown = new Map<string, Set<string>>();
	const show = (storage: string, display: string): void => {
		if (storage === display || parsesUnderOwnName(storage, kindEntries)) return;
		(shown.get(storage) ?? shown.set(storage, new Set()).get(storage)!).add(display);
	};
	for (const [display, members] of Object.entries(displayUnions))
		for (const member of members) if (!member.literal) show(member.storage, display);
	for (const aliases of Object.values(fieldAliasMap))
		for (const [display, storage] of Object.entries(aliases))
			if (!Object.hasOwn(displayUnions, display)) show(storage, display);
	return new Map([...shown].map(([storage, displays]) => [storage, [...displays].sort(compareOrdinal)]));
}

export /**
 * An arm's mount is the spelling the overlay actually emitted, which nests
 * when the arm's kind was minted inside another variant's rule
 * (`withLeft.withRight`). Its readers walk the dots.
 */
function spelledSeat(parentKind: string, seat: Seat | undefined, wires: PolymorphWires): Seat | undefined {
	if (seat === undefined || seat.shape !== 'arm' || seat.mount === undefined) return seat;
	const mount = emittedArmPath(parentKind, [seat.mount], wires).join('.');
	return mount === seat.mount ? seat : { ...seat, mount };
}
