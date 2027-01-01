import { alias } from '../primitives/alias.ts';
import type { MergeEntry } from '../primitives/merge.ts';
import { nativeRuleFn } from '../enrich.ts';
import { isParserHiddenName, isRecord } from '@semmetree/model/rule-patterns';
import { copyBaseOf, type CopyBase } from '../automatic-variants.ts';
import { applyEntry, VerbRefusal, type VerbCtx } from './copy.ts';

export function applyMerges(entries: readonly MergeEntry[], ctx: VerbCtx, splitFrom: Readonly<Record<string, string>> = {}): void {
	const copyBase = copyBaseOf(splitFrom);
	for (const entry of entries)
		applyEntry(ctx, { ownerKind: entry.kinds[0] ?? entry.name, name: `merge '${entry.name}'`, details: { name: entry.name, kinds: entry.kinds } }, () => applyMerge(entry, ctx, copyBase));
}

export function applyMerge({ name, kinds, places }: MergeEntry, ctx: VerbCtx, copyBase: CopyBase): void {
	const { rules } = ctx;
	if (kinds.length < 2) throw new VerbRefusal('merge-invalid', 'a merge names two or more kinds');
	for (const kind of kinds) if (!(kind in rules)) throw new VerbRefusal('merge-invalid', `'${kind}' is no rule of the grammar`);
	if (name in rules) throw new VerbRefusal('merge-invalid', `the grammar already names '${name}'`);
	const held = new Set(kinds);
	const kindAt = new Map<string, string>();
	for (const [kind, place] of Object.entries(places ?? {})) {
		if (!held.has(kind)) throw new VerbRefusal('merge-invalid', `'${kind}' has a name for its narrowing but is none of its kinds`);
		if (kindAt.has(place)) throw new VerbRefusal('merge-invalid', `'${kindAt.get(place)}' and '${kind}' both name their narrowing '${place}'`);
		kindAt.set(place, kind);
	}
	const symbol = nativeRuleFn<(name: string) => unknown>('sym', 'symbol');
	let scope: string | undefined;
	const shows = (from: string): void => void ctx.effects.push({ kind: 'alias', from, to: name, ...(scope === undefined ? {} : { scope }) });
	const shownCopyOf = (rule: Record<string, unknown>): string | undefined => {
		const { type, named, value, content } = rule;
		if (type !== 'ALIAS' || named !== true || typeof value !== 'string' || !held.has(value) || !isRecord(content)) return undefined;
		return content.type === 'SYMBOL' && typeof content.name === 'string' && content.name !== value && copyBase(content.name) === value ? content.name : undefined;
	};
	const wrapped = (rule: unknown, inAlias: boolean): unknown => {
		if (Array.isArray(rule)) return rule.map((member) => wrapped(member, false));
		if (!isRecord(rule)) return rule;
		if (rule.type === 'SYMBOL' && typeof rule.name === 'string' && held.has(rule.name)) {
			if (inAlias) return rule;
			shows(rule.name);
			return alias(rule as never, symbol(name) as never);
		}
		const copy = shownCopyOf(rule);
		if (copy !== undefined) {
			shows(copy);
			return { ...rule, value: name };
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
	ctx.effects.push({ kind: 'merge', name, kinds, ...(places === undefined ? {} : { places }) });
}
