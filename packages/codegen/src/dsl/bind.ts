import { listedNames, OPAQUE_RULES, supertypesOf, transparentReach, unwrapPrec } from './rule-patterns.ts';
import { fieldNames, isParserHiddenName, isRecord, type GrammarRecord } from '@semmetree/model/rule-patterns';
import type { BindingEffect, Lead } from './verbs/effects.ts';
import type { LeadMatch } from '@semmetree/model/effects';
import { isPrecWrapperType } from '@semmetree/model/runtime-shapes';

export interface SplitStep {
	readonly field: string | null;
	readonly kind: string;
	readonly as: string | null;
}

export interface AbsentField {
	readonly field: string;
	readonly through: readonly string[];
}

export interface RelaxSite {
	readonly kind: string;
	readonly path: string;
	readonly display: string;
}
export interface LiteralSplit {
	readonly field: string;
	readonly leaf: string;
	readonly texts: readonly string[];
	readonly absent: readonly AbsentField[];
	readonly relax: readonly RelaxSite[];
}

export interface Split {
	readonly owner: string;
	readonly path: readonly SplitStep[];
	readonly as: string;
	readonly copies?: string;
	readonly literal?: LiteralSplit;
}

export interface FieldRename {
	readonly owner: string;
	readonly from: string;
	readonly to: string;
}

export type FieldWrapTarget = { readonly symbol: string } | { readonly token: string };
export interface FieldWrap {
	readonly owner: string;
	readonly field: string;
	readonly target: FieldWrapTarget;
}

export type FieldRequest = FieldRename | FieldWrap;

export function lead(list: string, item: string, field: string, ...admits: LeadMatch[]): Lead {
	return { list, item, field, admits };
}

export function mappedName(record: Readonly<Record<string, string>> | undefined, name: string): string {
	return record !== undefined && Object.hasOwn(record, name) ? record[name]! : name;
}

export function fieldHosts(rules: GrammarRecord, owner: string, field: string, stop: ReadonlySet<string>): string[] {
	return [...transparentReach(rules, owner, stop)].filter((name) => fieldNames(rules[name]).has(field));
}

export function renamedField(renames: readonly FieldRename[], field: string): string {
	return renames.find((rename) => rename.from === field)?.to ?? field;
}

function fieldTaken(rules: GrammarRecord, owner: string, field: string, stop: ReadonlySet<string>, batch: readonly FieldRequest[]): boolean {
	const ownRenames = batch.filter((edit): edit is FieldRename => 'from' in edit && edit.owner === owner);
	return renamedField(ownRenames, field) === field && fieldHosts(rules, owner, field, stop).length > 0;
}

export function fieldRenameIssue(grammar: GrammarRecord, rename: FieldRename, batch: readonly FieldRequest[] = [rename]): string | undefined {
	const rules = isRecord(grammar.rules) ? grammar.rules : {};
	if (!(rename.owner in rules)) return 'owner is not a rule';
	const stop = supertypesOf(grammar);
	const hosts = fieldHosts(rules, rename.owner, rename.from, stop);
	if (hosts.length === 0) return 'field is not on the owner';
	if (hosts.some((host) => host !== rename.owner && !sharersAgree(rules, host, stop, rename, batch))) return 'field sits in a hidden rule another kind shares';
	if (fieldTaken(rules, rename.owner, rename.to, stop, batch)) return 'slot name is already a field of the owner';
	return undefined;
}

function isWrapTarget(rule: GrammarRecord, target: FieldWrapTarget): boolean {
	if ('token' in target) return rule.type === 'STRING' && rule.value === target.token;
	if (rule.type === 'SYMBOL') return rule.name === target.symbol;
	return rule.type === 'ALIAS' && rule.named === true && rule.value === target.symbol;
}

export function isWrapSite(rule: GrammarRecord, target: FieldWrapTarget): boolean {
	if (isWrapTarget(rule, target)) return true;
	return (rule.type === 'REPEAT' || rule.type === 'REPEAT1') && isRecord(rule.content) && isWrapTarget(rule.content, target);
}

function hasWrapTarget(rule: unknown, target: FieldWrapTarget): boolean {
	if (Array.isArray(rule)) return rule.some((r) => hasWrapTarget(r, target));
	if (!isRecord(rule)) return false;
	if (isWrapSite(rule, target)) return true;
	if (OPAQUE_RULES.has(rule.type) || rule.type === 'ALIAS') return false;
	return Object.values(rule).some((value) => hasWrapTarget(value, target));
}

export function wrapHosts(rules: GrammarRecord, wrap: FieldWrap, stop: ReadonlySet<string>): string[] {
	return [...transparentReach(rules, wrap.owner, stop)].filter((name) => hasWrapTarget(rules[name], wrap.target));
}

export function fieldWrapIssue(grammar: GrammarRecord, wrap: FieldWrap, batch: readonly FieldRequest[] = [wrap]): string | undefined {
	const rules = isRecord(grammar.rules) ? grammar.rules : {};
	if (!(wrap.owner in rules)) return 'owner is not a rule';
	if ('symbol' in wrap.target && listedNames(grammar.inline).has(wrap.target.symbol) && fieldNames(rules[wrap.target.symbol]).size > 0)
		return 'the child is inlined and its body already fields its parts, so a wrap would give them a second field';
	const stop = supertypesOf(grammar);
	const hosts = wrapHosts(rules, wrap, stop);
	if (hosts.length === 0) return 'token' in wrap.target ? 'token is not on the owner outside a field or token' : 'child is not an unfielded reference of the owner';
	if (hosts.some((host) => host !== wrap.owner && !sharersAgree(rules, host, stop, wrap, batch))) return 'field sits in a hidden rule another kind shares';
	if (fieldTaken(rules, wrap.owner, wrap.field, stop, batch)) return 'slot name is already a field of the owner';
	return undefined;
}

export interface ChildFields {
	readonly fields: readonly string[];
	readonly unfielded: boolean;
	readonly mixed: boolean;
	readonly arm: boolean;
}

export function childFields(grammar: GrammarRecord, owner: string, target: FieldWrapTarget | null): ChildFields {
	const rules = isRecord(grammar.rules) ? grammar.rules : {};
	const supertypes = supertypesOf(grammar);
	const descended = (name: string): boolean => isParserHiddenName(name) && name in rules && !supertypes.has(name);
	const isNamedChild = (rule: GrammarRecord): boolean =>
		(rule.type === 'SYMBOL' && typeof rule.name === 'string' && !descended(rule.name)) || (rule.type === 'ALIAS' && rule.named === true);
	const matches = (rule: GrammarRecord): boolean => (target === null ? isNamedChild(rule) : isWrapTarget(rule, target));
	const fields = new Set<string>();
	const others = new Set<string>();
	let unfielded = false;
	const walk = (rule: unknown, field: string | null): void => {
		if (Array.isArray(rule)) return rule.forEach((r) => walk(r, field));
		if (!isRecord(rule)) return;
		if (matches(rule)) {
			if (field === null) unfielded = true;
			else fields.add(field);
			return;
		}
		if (isNamedChild(rule) && field !== null) others.add(field);
		if (rule.type === 'TOKEN' || rule.type === 'IMMEDIATE_TOKEN' || rule.type === 'ALIAS') return;
		const inner = rule.type === 'FIELD' && typeof rule.name === 'string' ? rule.name : field;
		for (const value of Object.values(rule)) walk(value, inner);
	};
	for (const host of transparentReach(rules, owner, supertypes)) walk(rules[host], null);
	const root = unwrapPrec(rules[owner]);
	const arm = isRecord(root) && root.type === 'CHOICE' && Array.isArray(root.members) && root.members.some((member) => {
		const alternative = unwrapPrec(member);
		return isRecord(alternative) && matches(alternative);
	});
	return { fields: [...fields], unfielded, mixed: [...fields].some((field) => others.has(field)), arm };
}

export function fieldHoldsOnly(grammar: GrammarRecord, owner: string, field: string, target: FieldWrapTarget): boolean {
	const rules = isRecord(grammar.rules) ? grammar.rules : {};
	const supertypes = supertypesOf(grammar);
	const entered = new Set<string>();
	const only = (rule: unknown): boolean => {
		if (Array.isArray(rule)) return rule.every(only);
		if (!isRecord(rule)) return true;
		if (rule.type === 'BLANK' || isWrapTarget(rule, target)) return true;
		if (rule.type === 'SYMBOL' && typeof rule.name === 'string' && isParserHiddenName(rule.name) && rule.name in rules && !supertypes.has(rule.name)) {
			if (entered.has(rule.name)) return true;
			entered.add(rule.name);
			return only(rules[rule.name]);
		}
		if (rule.type === 'CHOICE' || rule.type === 'SEQ') return Array.isArray(rule.members) && rule.members.every(only);
		if (rule.type === 'FIELD' || rule.type === 'OPTIONAL' || (typeof rule.type === 'string' && isPrecWrapperType(rule.type))) return only(rule.content);
		return false;
	};
	const sites: unknown[] = [];
	const collect = (rule: unknown): void => {
		if (Array.isArray(rule)) return rule.forEach(collect);
		if (!isRecord(rule)) return;
		if (rule.type === 'FIELD' && rule.name === field) {
			sites.push(rule.content);
			return;
		}
		if (rule.type === 'TOKEN' || rule.type === 'IMMEDIATE_TOKEN' || rule.type === 'ALIAS') return;
		for (const value of Object.values(rule)) collect(value);
	};
	for (const host of transparentReach(rules, owner, supertypes)) collect(rules[host]);
	return sites.every(only);
}

export function sharedHosts(grammar: GrammarRecord, request: FieldRequest, batch: readonly FieldRequest[] = [request]): string[] {
	const rules = isRecord(grammar.rules) ? grammar.rules : {};
	const stop = supertypesOf(grammar);
	const hosts = 'from' in request ? fieldHosts(rules, request.owner, request.from, stop) : wrapHosts(rules, request, stop);
	return hosts.filter((host) => host !== request.owner && !sharersAgree(rules, host, stop, request, batch));
}

const sameEdit = (a: FieldRequest, b: FieldRequest): boolean =>
	'from' in a
		? 'from' in b && a.from === b.from && a.to === b.to
		: !('from' in b) && a.field === b.field && JSON.stringify(a.target) === JSON.stringify(b.target);

function sharersAgree(
	rules: GrammarRecord,
	host: string,
	stop: ReadonlySet<string>,
	request: FieldRequest,
	batch: readonly FieldRequest[]
): boolean {
	const sharers = Object.keys(rules).filter((name) => !isParserHiddenName(name) && transparentReach(rules, name, stop).has(host));
	return sharers.every((owner) => batch.some((edit) => edit.owner === owner && sameEdit(edit, request)));
}

export function baseNamesOf(
	renamedFrom: Readonly<Record<string, string>> | undefined,
	splitFrom: Readonly<Record<string, string>> | undefined
): Record<string, string> {
	const names = new Set([...Object.keys(renamedFrom ?? {}), ...Object.keys(splitFrom ?? {})]);
	return Object.fromEntries(
		[...names].flatMap((name) => {
			const base = mappedName(renamedFrom, mappedName(splitFrom, name));
			return base === name ? [] : [[name, base]];
		})
	);
}

export function boundNameOf(
	renamedFrom: Readonly<Record<string, string>> | undefined,
	aliases: readonly Extract<BindingEffect, { kind: 'alias' }>[] = []
): (name: string) => string {
	const bound = new Map(Object.entries(renamedFrom ?? {}).map(([to, from]) => [from, to]));
	for (const { from, to, scope } of aliases) if (scope === undefined) bound.set(from, to);
	return (name) => bound.get(name) ?? name;
}

export interface SitedName {
	readonly name: string;
	readonly scope: string;
}

export function boundNameAt(
	nameOf: (name: string) => string,
	aliases: readonly Extract<BindingEffect, { kind: 'alias' }>[] = [],
	lifts: ReadonlySet<string> = new Set()
): (name: string, scope: string | undefined, own?: string) => SitedName {
	const sited = new Map<string, Map<string, Set<string>>>();
	for (const { from, to, scope } of aliases) {
		if (scope === undefined) continue;
		const names = sited.get(scope) ?? sited.set(scope, new Map()).get(scope)!;
		names.set(from, (names.get(from) ?? new Set()).add(to));
	}
	return (name, scope, own) => {
		if (scope !== undefined && lifts.has(name)) return { name: nameOf(name), scope };
		const names = [...((scope === undefined ? undefined : sited.get(scope)?.get(name)) ?? [])];
		if (names.length > 1 && (own === undefined || !names.includes(own)))
			throw new Error(`bindings: ${name} shows as ${names.join(' and ')} in ${scope}; a claim placed there must name one of them by its own path`);
		const to = names.length > 1 ? own : names[0];
		return to === undefined ? { name: nameOf(name), scope: name } : { name: to, scope: to };
	};
}
