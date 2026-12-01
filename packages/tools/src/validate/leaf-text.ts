import { nodeText } from '@sittir/common/utils';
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
	const keys = [...new Set([...read.keys(), ...built.keys()])].sort();
	for (const key of keys) {
		const was = read.get(key) ?? 0;
		const now = built.get(key) ?? 0;
		if (was === now) continue;
		const [kind, text] = key.split('\0') as [string, string];
		return `leaf text of ${kind} ${JSON.stringify(text)}: ${was} read, ${now} rebuilt`;
	}
	return null;
}
