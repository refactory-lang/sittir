import type { Rule } from '@semmetree/model/rule';
import type { RuntimeRule } from '@semmetree/model/runtime-shapes';
import { hiddenSubsequenceName, visibleGroupSynthName } from '../automatic-groups.ts';
import { rulesEqual, type SymbolSource } from '../rule-patterns.ts';
import type { LiftCopy } from '../enrich-ctx.ts';
import { isRecord } from '@semmetree/model/rule-patterns';
import { isEnrichGroupLiftSymbol } from '../transform/transform-path.ts';

export type LiftVersions = ReadonlyMap<string, ReadonlyMap<string, RuntimeRule>>;

export interface SharedLiftSettlement {
	readonly symbols: SymbolSource | undefined;
	readonly hidden: ReadonlySet<string>;
	readonly declare: (name: string, copy: LiftCopy) => void;
	readonly refuse: (lift: string, editors: readonly string[]) => void;
}

export function liftVersionFor(versions: LiftVersions, lift: string, editors: readonly string[]): RuntimeRule | undefined {
	const held = versions.get(lift);
	return held?.get(editors.find((editor) => held.has(editor)) ?? lift);
}

export const liftEditorsOf = (versions: LiftVersions, lift: string): readonly string[] => [...(versions.get(lift)?.keys() ?? [])].filter((editor) => editor !== lift);

export function divergeSharedLifts(bodies: Map<string, unknown>, versions: LiftVersions, { symbols, hidden, declare, refuse }: SharedLiftSettlement): void {
	const copies = new Map<string, string>();
	const refused = new Set<string>();
	for (const lift of outermostFirst([...versions.keys()], bodies)) {
		const editors = liftEditorsOf(versions, lift);
		const last = editors.filter((editor) => !liftEditorsOf(versions, editor).some((outer) => editors.includes(outer)));
		for (const other of last.slice(1)) {
			const differing = differingLift(versions, lift, [last[0]!, other], []);
			if (differing === undefined || refused.has(differing)) continue;
			refused.add(differing);
			refuse(differing, [last[0]!, other]);
		}
		const owners = new Set(editors.flatMap((editor) => [editor, ...variantsOf(bodies, editor)]));
		for (const [holder, body] of bodies) {
			const origin = copies.get(holder) ?? holder;
			if (holder === lift || (origin === holder && [holder, ...liftEditorsOf(versions, holder)].some((name) => owners.has(name))) || last.includes(origin)) continue;
			const site = liftSite(body, lift, null);
			if (site === undefined) continue;
			const kept = liftVersionFor(versions, lift, [origin]);
			const name = hidden.has(lift) ? hiddenCopyName(holder, bodies) : visibleGroupSynthName(kept as Rule, holder, groupContextOf(bodies, symbols), { grp: 0, arm: 0 }, undefined, site ?? undefined);
			if (name === null) throw new Error(`wire: '${holder}' shares the lift '${lift}' an edit changes, and the copy it keeps has no name`);
			copies.set(name, lift);
			bodies.set(name, kept);
			declare(name, { lift, holder });
			bodies.set(holder, repointed(body, lift, name));
		}
	}
}

function outermostFirst(lifts: readonly string[], bodies: ReadonlyMap<string, unknown>): readonly string[] {
	const ordered = new Set<string>();
	const entered = new Set<string>();
	const visit = (lift: string): void => {
		if (entered.has(lift)) return;
		entered.add(lift);
		for (const holder of lifts) if (holdsLift(bodies.get(holder), lift)) visit(holder);
		ordered.add(lift);
	};
	lifts.forEach(visit);
	return [...ordered];
}

function differingLift(versions: LiftVersions, lift: string, editors: readonly [string, string], enclosing: readonly string[]): string | undefined {
	const [first, second] = editors.map((editor) => liftVersionFor(versions, lift, [editor, ...enclosing]));
	if (first === undefined || second === undefined) return undefined;
	if (!rulesEqual(first, second)) return lift;
	const within = [...enclosing, lift];
	for (const inner of liftsIn(first)) {
		const differing = within.includes(inner) ? undefined : differingLift(versions, inner, editors, within);
		if (differing !== undefined) return differing;
	}
	return undefined;
}

function hiddenCopyName(holder: string, bodies: ReadonlyMap<string, unknown>): string {
	let ordinal = 1;
	while (bodies.has(hiddenSubsequenceName(holder, ordinal))) ordinal++;
	return hiddenSubsequenceName(holder, ordinal);
}

export function variantsOf(bodies: ReadonlyMap<string, unknown>, owner: string, seen: Set<string> = new Set()): readonly string[] {
	const found: string[] = [];
	const walk = (rule: unknown): void => {
		if (Array.isArray(rule)) for (const member of rule) walk(member);
		else if (isRecord(rule)) {
			const annotations = isRecord(rule.annotations) ? rule.annotations : undefined;
			if (rule.type === 'SYMBOL' && typeof rule.name === 'string' && annotations?.variantOf === owner && !seen.has(rule.name)) {
				seen.add(rule.name);
				found.push(rule.name, ...variantsOf(bodies, rule.name, seen));
			}
			for (const value of Object.values(rule)) walk(value);
		}
	};
	walk(bodies.get(owner));
	return found;
}

export const holdsLift = (body: unknown, lift: string): boolean => liftSite(body, lift, null) !== undefined;

function liftsIn(body: unknown): ReadonlySet<string> {
	const lifts = new Set<string>();
	const collect = (rule: unknown): void => {
		if (Array.isArray(rule)) for (const member of rule) collect(member);
		else if (isRecord(rule)) {
			if (rule.type === 'SYMBOL' && typeof rule.name === 'string' && isEnrichGroupLiftSymbol(rule)) lifts.add(rule.name);
			for (const value of Object.values(rule)) collect(value);
		}
	};
	collect(body);
	return lifts;
}

export function liftHoldersOf(bodies: Readonly<Record<string, unknown>>): ReadonlyMap<string, readonly string[]> {
	const holders = new Map<string, string[]>();
	for (const [holder, body] of Object.entries(bodies)) {
		for (const lift of liftsIn(body)) {
			const others = holders.get(lift) ?? holders.set(lift, []).get(lift)!;
			if (lift !== holder) others.push(holder);
		}
	}
	return holders;
}

function liftSite(rule: unknown, lift: string, field: string | null): string | null | undefined {
	if (Array.isArray(rule)) {
		for (const member of rule) {
			const found = liftSite(member, lift, field);
			if (found !== undefined) return found;
		}
		return undefined;
	}
	if (!isRecord(rule)) return undefined;
	if (rule.type === 'SYMBOL' && rule.name === lift && isEnrichGroupLiftSymbol(rule)) return field;
	const within = rule.type === 'FIELD' && typeof rule.name === 'string' ? rule.name : field;
	for (const value of Object.values(rule)) {
		const found = liftSite(value, lift, within);
		if (found !== undefined) return found;
	}
	return undefined;
}

function repointed(rule: unknown, lift: string, name: string): unknown {
	if (Array.isArray(rule)) return rule.map((member) => repointed(member, lift, name));
	if (!isRecord(rule)) return rule;
	if (rule.type === 'SYMBOL' && rule.name === lift && isEnrichGroupLiftSymbol(rule)) return { ...rule, name };
	return Object.fromEntries(Object.entries(rule).map(([key, value]) => [key, repointed(value, lift, name)]));
}

function groupContextOf(bodies: ReadonlyMap<string, unknown>, symbols: SymbolSource | undefined): Parameters<typeof visibleGroupSynthName>[2] {
	return {
		rulesBag: Object.fromEntries(bodies) as Record<string, Rule>,
		clauseGroupRules: {},
		ruleOrigins: new Map(),
		groupDedupeMap: {},
		authoredGroupBodies: [],
		sourceSymbols: symbols,
		hoist: undefined
	} as Parameters<typeof visibleGroupSynthName>[2];
}
