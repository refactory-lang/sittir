export type PolicyStep = 'upstream-declared' | 'default';

export interface ConflictResolutionRecord {
	readonly resolution: { readonly kind: string; readonly symbols: readonly string[] };
	readonly step: string;
	readonly sourceChains: readonly (readonly string[])[];
	readonly conflict: {
		readonly symbolSequence: readonly string[];
		readonly lookahead: string;
		readonly interpretations: readonly string[];
	};
}

export interface DerivedResolution extends ConflictResolutionRecord {
	readonly resolution: { readonly kind: 'AddConflict'; readonly symbols: readonly string[] };
	readonly step: PolicyStep;
}

export interface ResolutionSection {
	readonly grammarHash: string;
	readonly resolutions: readonly DerivedResolution[];
	readonly withdrawn?: readonly (readonly string[])[];
}

export interface ConflictResolutionsFile extends ResolutionSection {
	readonly bound: ResolutionSection;
}
