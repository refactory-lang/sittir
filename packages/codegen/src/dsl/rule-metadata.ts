import type { RuleMetadata } from '../types/rule-metadata-brand.ts';
import { ALIAS, SYMBOL } from '../types/rule-types.ts'; // @rule-type-consts

export interface Placement {
	readonly ownerKind: string;
	readonly entry: string;
	readonly supertype: string;
}

export interface RuleMetadataShape {
	fieldSource?: 'grammar' | 'override' | 'enriched';
	symbolSource?: 'grammar' | 'link' | 'group-lift';
	aliasSource?: 'visible-group';
	placement?: Placement;
}

export function makeRuleMetadata(shape: RuleMetadataShape): RuleMetadata {
	return shape as unknown as RuleMetadata;
}

export function readRuleMetadata(meta: unknown): RuleMetadataShape | undefined {
	return meta as RuleMetadataShape | undefined;
}

export function isVisibleGroupAlias(rule: unknown): boolean {
	const shown = rule as { readonly type?: unknown; readonly metadata?: unknown } | null | undefined;
	return shown?.type === ALIAS && readRuleMetadata(shown.metadata)?.aliasSource === 'visible-group';
}

export function isGroupLiftReference(rule: unknown): boolean {
	const shown = rule as { readonly type?: unknown; readonly metadata?: unknown; readonly annotations?: unknown } | null | undefined;
	const annotations = shown?.annotations;
	return (
		shown?.type === SYMBOL &&
		readRuleMetadata(shown.metadata)?.symbolSource === 'group-lift' &&
		!(typeof annotations === 'object' && annotations !== null && 'variant' in annotations)
	);
}

export function groupLiftNames(rules: Readonly<Record<string, unknown>>): ReadonlySet<string> {
	const names = new Set<string>();
	const visit = (rule: unknown): void => {
		if (Array.isArray(rule)) return rule.forEach(visit);
		if (typeof rule !== 'object' || rule === null) return;
		const name = (rule as { readonly name?: unknown }).name;
		if (isGroupLiftReference(rule) && typeof name === 'string') names.add(name);
		Object.values(rule).forEach(visit);
	};
	Object.values(rules).forEach(visit);
	return names;
}

export function withPlacement(meta: unknown, placement: Placement): RuleMetadata {
	return makeRuleMetadata({ ...readRuleMetadata(meta), placement });
}

export function placementOf(meta: unknown): Placement | undefined {
	return readRuleMetadata(meta)?.placement;
}

