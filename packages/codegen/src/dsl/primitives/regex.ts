export interface RegexPlaceholder {
	readonly __semmetreePlaceholder: 'regex';
	readonly source: string;
}

export function isRegexPlaceholder(v: unknown): v is RegexPlaceholder {
	return !!v && typeof v === 'object' && (v as { __semmetreePlaceholder?: unknown }).__semmetreePlaceholder === 'regex';
}

export function regex(pattern: RegExp): RegexPlaceholder {
	return { __semmetreePlaceholder: 'regex' as const, source: pattern.source };
}
