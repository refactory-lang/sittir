export interface LeadWithin {
	readonly field: string | null;
	readonly admits: readonly LeadMatch[];
}

export interface LeadMatch {
	readonly kind: string;
	readonly within?: LeadWithin;
	readonly as?: string;
}
