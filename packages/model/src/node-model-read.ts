import type { NodeModelSlot, NodeModelValue } from './node-model.ts';

export function valueNameOf(value: NodeModelValue): string | undefined {
	return value.kind === 'node-ref' ? (value.name ?? value.parseKind) : undefined;
}

export function slotKindsOf(slot: NodeModelSlot): string[] {
	const kinds = new Set<string>();
	for (const value of slot.values) {
		const name = valueNameOf(value);
		if (name !== undefined) kinds.add(name);
	}
	return [...kinds];
}
