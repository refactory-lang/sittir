import type { LabelProvenance, Placement } from './rule.ts';

export interface AnnotatedRule {
	readonly type?: unknown;
	readonly annotations?: unknown;
}

export function readAnnotations(rule: AnnotatedRule | null | undefined): RuleAnnotationsShape | undefined {
	return rule?.annotations as RuleAnnotationsShape | undefined;
}

export interface RuleAnnotationsShape {
	readonly fieldSource?: 'grammar' | 'override' | 'enriched';
	readonly symbolSource?: 'grammar' | 'link' | 'group-lift';
	readonly aliasSource?: 'visible-group';
	readonly placement?: Placement;
	readonly variant?: string;
	readonly variantOf?: string;
	readonly definedBy?: LabelProvenance;
	readonly default?: true;
	readonly hoisted?: true;
	readonly flattened?: true;
	readonly tokenForm?: true;
	readonly emptyChoices?: readonly string[];
	readonly fold?: readonly string[];
}
