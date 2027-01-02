import { entriesHolding, readableEntries } from '../../../codegen/src/bindings/read-entries.ts';
import type { PlanItems } from '@semmetree/model/plan-holds';
import { hasKind } from '@semmetree/common/portable';
import { valueText } from '@semmetree/common/portable/utils';
import { keywordsRead } from '../../src/portable/slot-values.ts';
import { slotItems } from '../../src/record-view.ts';
import type { PortableReadTable } from '@semmetree/model/portable-read-table';
import type { LanguageSlots, SlotSubject } from '@semmetree/types';
import { slotRowsOf } from '@semmetree/model/slot-rows';

type Node = { readonly $type: number };

class Keyword {
	constructor(
		readonly text: string,
		readonly kind: number | undefined
	) {}
}

/** Reads a parsed node by a language's read table itself, one condition after the other: what the generated path functions are checked against. */
export function tableReader({ entries, fixedText }: PortableReadTable, language: LanguageSlots): (node: Node) => string | undefined {
	const itemsIn = (node: Node, { slots }: SlotSubject): readonly unknown[] | undefined => {
		const slot = slots[node.$type];
		if (slot === undefined) return undefined;
		const row = slotRowsOf(language, node.$type).find(([, number]) => number === slot);
		if (row === undefined) return undefined;
		const [accessor, , keyword, , kind] = row;
		// A hole of a list is an item; a slot that holds null alone holds nothing.
		const items = slotItems(node, accessor).filter((item, _, all) => item !== null || all.length > 1);
		return keyword === undefined ? items : items.flatMap((item) => Array.from({ length: keywordsRead(item) }, () => new Keyword(keyword, kind)));
	};
	const typeOf = (item: unknown): readonly number[] => (typeof item === 'number' ? [item] : item instanceof Keyword ? (item.kind === undefined ? [] : [item.kind]) : hasKind(item) ? [item.$type] : []);
	const items: PlanItems<Node> = {
		isNode: hasKind,
		isChild: (item) => typeOf(item).length > 0,
		itemsIn,
		textOf: (item) => (item instanceof Keyword ? item.text : valueText(item, (kind) => fixedText[kind])),
		typeOf,
		delimiterOf: (item) => {
			const { delimiter } = item as { readonly delimiter?: unknown };
			return typeof delimiter === 'number' ? [delimiter] : [];
		}
	};
	return (node) => entriesHolding(readableEntries(entries[node.$type] ?? []), node, items)[0]?.path;
}
