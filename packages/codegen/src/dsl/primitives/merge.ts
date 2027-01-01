export interface MergeEntry {
	readonly name: string;
	readonly kinds: readonly string[];
	readonly places?: Readonly<Record<string, string>>;
}

export interface MergePlaceholder extends MergeEntry {
	readonly __semmetreePlaceholder: 'merge';
}

export function isMergePlaceholder(v: unknown): v is MergePlaceholder {
	return !!v && typeof v === 'object' && (v as { __semmetreePlaceholder?: unknown }).__semmetreePlaceholder === 'merge';
}

export function merge(name: string, kinds: readonly string[], places?: Readonly<Record<string, string>>): MergePlaceholder {
	return { __semmetreePlaceholder: 'merge' as const, name, kinds, ...(places === undefined ? {} : { places }) };
}
