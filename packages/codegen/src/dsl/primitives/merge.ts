export interface MergeEntry {
	readonly name: string;
	readonly kinds: readonly string[];
	readonly places?: Readonly<Record<string, string>>;
}

export interface MergePlaceholder extends MergeEntry {
	readonly __sittirPlaceholder: 'merge';
}

export function isMergePlaceholder(v: unknown): v is MergePlaceholder {
	return !!v && typeof v === 'object' && (v as { __sittirPlaceholder?: unknown }).__sittirPlaceholder === 'merge';
}

export function merge(name: string, kinds: readonly string[], places?: Readonly<Record<string, string>>): MergePlaceholder {
	return { __sittirPlaceholder: 'merge' as const, name, kinds, ...(places === undefined ? {} : { places }) };
}
