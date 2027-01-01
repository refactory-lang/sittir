export interface PreferencePlaceholder {
	readonly __semmetreePlaceholder: 'preference';
	readonly default: string;
}

export function isPreference(v: unknown): v is PreferencePlaceholder {
	return !!v && typeof v === 'object' && (v as { __semmetreePlaceholder?: unknown }).__semmetreePlaceholder === 'preference';
}

export function preference(arm: string): PreferencePlaceholder {
	return { __semmetreePlaceholder: 'preference', default: arm };
}
