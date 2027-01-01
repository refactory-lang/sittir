import { nodeText } from '@semmetree/common/utils';
import { storedSlotValues, type SlotAccessorOf } from './common.ts';

export type LeafTexts = ReadonlyMap<string, number>;

export function leafTextsOf(root: unknown, accessorOf: SlotAccessorOf, kindNameFromId: (id: number) => string | undefined): LeafTexts {
	const counts = new Map<string, number>();
	const pending: unknown[] = [root];
	while (pending.length > 0) {
		const node = pending.pop();
		if (typeof node !== 'object' || node === null || !('$type' in node)) continue;
		const type = (node as { readonly $type: unknown }).$type;
		const kind = typeof type === 'number' ? kindNameFromId(type) : String(type);
		const text = nodeText(node);
		if (text !== undefined) {
			const key = `${kind}\0${text}`;
			counts.set(key, (counts.get(key) ?? 0) + 1);
		}
		for (const [, held] of storedSlotValues(node, accessorOf)) pending.push(...(Array.isArray(held) ? held : [held]));
	}
	return counts;
}

export function leafTextDiff(read: LeafTexts, built: LeafTexts): string | null {
	const lost = new Map<string, string[]>();
	const gained = new Map<string, string[]>();
	for (const key of [...new Set([...read.keys(), ...built.keys()])].sort()) {
		const change = (read.get(key) ?? 0) - (built.get(key) ?? 0);
		if (change === 0) continue;
		const [kind, text] = key.split('\0') as [string, string];
		const into = change > 0 ? lost : gained;
		into.set(kind, [...(into.get(kind) ?? []), ...Array<string>(Math.abs(change)).fill(text)]);
	}
	const kind = [...new Set([...lost.keys(), ...gained.keys()])].sort()[0];
	if (kind === undefined) return null;
	return `leaf text of ${kind}: read ${JSON.stringify(lost.get(kind) ?? [])}, rebuilt ${JSON.stringify(gained.get(kind) ?? [])}`;
}
