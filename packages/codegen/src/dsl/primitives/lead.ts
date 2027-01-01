import type { LeadMatch } from '@semmetree/model/effects';

export interface LeadPlaceholder {
	readonly __semmetreePlaceholder: 'lead';
	readonly item: string;
	readonly field: string;
	readonly admits: readonly LeadMatch[];
}

export function isLeadPlaceholder(v: unknown): v is LeadPlaceholder {
	return !!v && typeof v === 'object' && (v as { __semmetreePlaceholder?: unknown }).__semmetreePlaceholder === 'lead';
}

export function lead(item: string, field: string, ...admits: LeadMatch[]): LeadPlaceholder {
	return { __semmetreePlaceholder: 'lead' as const, item, field, admits };
}
