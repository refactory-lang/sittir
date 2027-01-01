export interface RenamePlaceholder {
	readonly __semmetreePlaceholder: 'rename';
	readonly to: string;
}

export function isRenamePlaceholder(v: unknown): v is RenamePlaceholder {
	return !!v && typeof v === 'object' && (v as { __semmetreePlaceholder?: unknown }).__semmetreePlaceholder === 'rename';
}

export function rename(to: string): RenamePlaceholder {
	return { __semmetreePlaceholder: 'rename' as const, to };
}
