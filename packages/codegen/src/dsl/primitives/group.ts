export interface GroupPlaceholder {
	readonly __semmetreePlaceholder: 'group';
}

export function isGroupPlaceholder(v: unknown): v is GroupPlaceholder {
	return !!v && typeof v === 'object' && (v as { __semmetreePlaceholder?: unknown }).__semmetreePlaceholder === 'group';
}

export function group(): GroupPlaceholder {
	return { __semmetreePlaceholder: 'group' as const };
}
