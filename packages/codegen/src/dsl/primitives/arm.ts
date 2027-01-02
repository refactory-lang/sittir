export interface ArmDefaultPlaceholder {
	readonly __semmetreePlaceholder: 'default';
}

export function isArmDefault(v: unknown): v is ArmDefaultPlaceholder {
	return !!v && typeof v === 'object' && (v as { __semmetreePlaceholder?: unknown }).__semmetreePlaceholder === 'default';
}

export const arm: { readonly default: ArmDefaultPlaceholder } = {
	default: { __semmetreePlaceholder: 'default' }
};
