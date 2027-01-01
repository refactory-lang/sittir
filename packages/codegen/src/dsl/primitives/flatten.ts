export interface FlattenPlaceholder {
	readonly __semmetreePlaceholder: 'flatten';
}

export function isFlattenPlaceholder(v: unknown): v is FlattenPlaceholder {
	return !!v && typeof v === 'object' && (v as { __semmetreePlaceholder?: unknown }).__semmetreePlaceholder === 'flatten';
}

export function flatten(): FlattenPlaceholder {
	return { __semmetreePlaceholder: 'flatten' as const };
}
