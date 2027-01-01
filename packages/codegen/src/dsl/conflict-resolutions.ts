import type { ConflictResolutionRecord, DerivedResolution, ResolutionSection, ConflictResolutionsFile } from '@semmetree/model/conflict-resolutions';


export interface SectionDraft {
	readonly resolutions: readonly DerivedResolution[];
	readonly withdrawn: readonly (readonly string[])[];
}

export interface ResolutionSectionInput {
	readonly resolutions: readonly ConflictResolutionRecord[];
	readonly withdrawn?: readonly (readonly string[])[];
}

export interface ConflictResolutionsInput extends ResolutionSectionInput {
	readonly bound: ResolutionSectionInput;
}

export function draftOf(section: ResolutionSection): SectionDraft {
	return { resolutions: section.resolutions, withdrawn: section.withdrawn ?? [] };
}

export function resolutionSection(grammarHash: string, draft: SectionDraft): ResolutionSection {
	return { grammarHash, resolutions: draft.resolutions, ...(draft.withdrawn.length === 0 ? {} : { withdrawn: draft.withdrawn }) };
}

export const CONFLICT_RESOLUTIONS_FILE = 'resolutions.json';

export const UNVERIFIED_GRAMMAR_HASH = '';

const UNVERIFIED_SECTION: ResolutionSection = { grammarHash: UNVERIFIED_GRAMMAR_HASH, resolutions: [] };

export const EMPTY_CONFLICT_RESOLUTIONS: ConflictResolutionsFile = { ...UNVERIFIED_SECTION, bound: UNVERIFIED_SECTION };

export function sameConflictSet(left: readonly string[], right: readonly string[]): boolean {
	const members = new Set(left);
	return members.size === new Set(right).size && right.every((name) => members.has(name));
}

export function sourceChain(name: string, edges: Readonly<Record<string, string>>): readonly string[] {
	const chain = [name];
	for (let next = edges[name]; next !== undefined; next = edges[next]) {
		if (chain.includes(next)) throw new Error(`reshaping records form a cycle: ${[...chain, next].join(' → ')}`);
		chain.push(next);
	}
	return chain;
}

export function upstreamSourcesOf(sourceChains: readonly (readonly string[])[]): readonly string[] {
	return [...new Set(sourceChains.map((chain) => chain[chain.length - 1]!))];
}
