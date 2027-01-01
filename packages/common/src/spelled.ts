import type { QuerySlotEntry } from '@semmetree/types';

let stored = false;

export function spelledMember<T>(text: T, spellings: Readonly<Record<string, string>> | undefined): T {
	return (!stored && typeof text === 'string' && spellings !== undefined && Object.hasOwn(spellings, text) ? spellings[text] : text) as T;
}

export function memberIn(rows: readonly QuerySlotEntry[] | undefined, storageKey: string, text: string): string {
	return spelledMember(text, rows?.find((row) => row[3] === storageKey)?.[6]);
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
