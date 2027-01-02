import type { LanguageSlots } from '@semmetree/types';

let stored = false;

export function spelledMember<T>(text: T, spellings: Readonly<Record<string, string>> | undefined): T {
	return (!stored && typeof text === 'string' && spellings !== undefined && Object.hasOwn(spellings, text) ? spellings[text] : text) as T;
}

export function memberOf(slots: LanguageSlots, kind: number, slot: number | undefined, text: string): string {
	return stored || slot === undefined ? text : slots.slotMember(kind, slot, text);
}

export function readStored<T>(read: () => T): T {
	const outer = stored;
	stored = true;
	try {
		return read();
	} finally {
		stored = outer;
	}
}

export function readingStored(): boolean {
	return stored;
}
