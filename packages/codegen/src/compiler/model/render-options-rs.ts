import { BLANK_KIND_ID } from '@semmetree/model/blank-arm';
import type { KindEntryLike } from '@semmetree/model/symbol-table';
import { findEntryForKindName } from '@semmetree/model/symbol-table';
import { BLANK_ARM, type PreferenceArm } from './site-preferences.ts';

export type IdEntry = KindEntryLike & { readonly id?: number };

export function idOf(kindEntries: readonly IdEntry[], kind: string, at: string): number {
	const entry = findEntryForKindName(kindEntries, kind);
	if (entry?.id === undefined) throw new Error(`options.rs: ${at} names kind '${kind}', which has no kind id`);
	return entry.id;
}

export function armIdOf(kindEntries: readonly IdEntry[], arm: PreferenceArm, at: string): number {
	return arm.kind === undefined && arm.value === BLANK_ARM ? BLANK_KIND_ID : idOf(kindEntries, arm.kind ?? arm.value, at);
}
