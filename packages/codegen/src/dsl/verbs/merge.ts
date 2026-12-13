import { alias } from '../primitives/alias.ts';
import { nativeRuleFn } from '../enrich.ts';
import { isParserHiddenName, isRecord } from '@sittir/model/rule-patterns';
import { applyEntry, VerbRefusal, type VerbCtx } from './copy.ts';

export interface MergeEntry {
	readonly name: string;
	readonly kinds: readonly string[];
}

export function applyMerges(entries: readonly MergeEntry[], ctx: VerbCtx): void {
	for (const entry of entries)
		applyEntry(ctx, { ownerKind: entry.kinds[0] ?? entry.name, name: `merge '${entry.name}'`, details: { name: entry.name, kinds: entry.kinds } }, () => applyMerge(entry, ctx));
}

export function applyMerge({ name, kinds }: MergeEntry, ctx: VerbCtx): void {
	const { rules } = ctx;
	if (kinds.length < 2) throw new VerbRefusal('merge-invalid', 'a merge names two or more kinds');
	for (const kind of kinds) if (!(kind in rules)) throw new VerbRefusal('merge-invalid', `'${kind}' is no rule of the grammar`);
	if (name in rules) throw new VerbRefusal('merge-invalid', `the grammar already names '${name}'`);
	const held = new Set(kinds);
	const symbol = nativeRuleFn<(name: string) => unknown>('sym', 'symbol');
	let scope: string | undefined;
	const wrapped = (rule: unknown, inAlias: boolean): unknown => {
		if (Array.isArray(rule)) return rule.map((member) => wrapped(member, false));
		if (!isRecord(rule)) return rule;
		if (rule.type === 'SYMBOL' && typeof rule.name === 'string' && held.has(rule.name)) {
			if (inAlias) return rule;
			ctx.effects.push({ kind: 'alias', from: rule.name, to: name, ...(scope === undefined ? {} : { scope }) });
			return alias(rule as never, symbol(name) as never);
		}
		const out: Record<string, unknown> = { ...rule };
		if (Array.isArray(rule.members)) out.members = wrapped(rule.members, false);
		if (rule.content !== undefined) out.content = wrapped(rule.content, rule.type === 'ALIAS');
		return out;
	};
	for (const rule of Object.keys(rules)) {
		scope = isParserHiddenName(rule) || ctx.supertypes.has(rule) ? undefined : rule;
		rules[rule] = wrapped(rules[rule], false);
	}
	ctx.effects.push({ kind: 'merge', name, kinds });
}
