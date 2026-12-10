export interface MergePlaceholder {
	readonly __sittirPlaceholder: 'merge';
	readonly name: string;
	readonly kinds: readonly string[];
}

export function isMergePlaceholder(v: unknown): v is MergePlaceholder {
	return !!v && typeof v === 'object' && (v as { __sittirPlaceholder?: unknown }).__sittirPlaceholder === 'merge';
}

export function merge(name: string, kinds: readonly string[]): MergePlaceholder {
	return { __sittirPlaceholder: 'merge' as const, name, kinds };
}
