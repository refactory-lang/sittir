import type { RuntimeRule } from '@semmetree/model/runtime-shapes';

export interface RulePlaceholder {
	readonly __semmetreePlaceholder: 'rule';
	readonly name: string;
	readonly body: ($: Record<string, RuntimeRule>) => RuntimeRule;
}

export function isRulePlaceholder(v: unknown): v is RulePlaceholder {
	return !!v && typeof v === 'object' && (v as { __semmetreePlaceholder?: unknown }).__semmetreePlaceholder === 'rule';
}

export function rule(name: string, body: RulePlaceholder['body']): RulePlaceholder {
	return { __semmetreePlaceholder: 'rule' as const, name, body };
}
