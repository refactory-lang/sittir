import type { PortableReadTable } from '@sittir/model/portable-read-table';
import { decidesKindId, entriesHolding, readableEntries } from '../../../bindings/read-entries.ts';
import type { PlanItems } from '@sittir/model/plan-holds';

export function idPathOf({ entries, fixedText }: Pick<PortableReadTable, 'entries' | 'fixedText'>, kind: number): string | undefined {
	const items: PlanItems<never> = {
		isNode: (_item): _item is never => false,
		isChild: () => false,
		itemsIn: () => [],
		textOf: (item) => (item === kind ? fixedText[kind] : undefined),
		typeOf: (item) => (item === kind ? [kind] : []),
		delimiterOf: () => []
	};
	return entriesHolding(readableEntries(entries[kind] ?? []).filter(decidesKindId), kind, items)[0]?.path;
}
