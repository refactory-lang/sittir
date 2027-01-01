import type { RuntimeRule } from '@semmetree/model/runtime-shapes';
import { aliasOf, countSymbols, isBlank, listedNames, OPAQUE_RULES, optionalContentOf, refKind, refRule, replaceSymbols, throughPrec, unwrapPrec } from '../rule-patterns.ts';
import { isParserHiddenName, isRecord, type GrammarRecord } from '@semmetree/model/rule-patterns';
import { withoutHoistedAnnotation, withOwnAnnotations } from '../annotations.ts';
import { applyPathInRules, ApplyPathSkip, blankSiteSkip, isEnrichGroupLiftSymbol, parsePath } from '../transform/transform-path.ts';
import { applyCopy, applyEntry, VerbRefusal, type VerbCtx } from './copy.ts';
import type { NarrowingOrigin } from './effects.ts';
import type { LeadMatch, LeadWithin } from '@semmetree/model/effects';

export interface SitePositions {
	readonly counts: ReadonlyMap<string, number>;
	readonly holders: ReadonlyMap<string, ReadonlySet<string>>;
}

export const NO_POSITIONS: SitePositions = { counts: new Map(), holders: new Map() };

export type NarrowDirection = 'keep' | 'except';

export interface NarrowSite {
	readonly ref: unknown;
	readonly context: string;
	readonly origin: NarrowingOrigin;
	readonly reach: Set<string>;
	readonly sites: ReadonlyMap<string, number>;
	readonly positions: SitePositions;
}

export interface NarrowEntry {
	readonly owner: string;
	readonly path: string;
	readonly direction: NarrowDirection;
	readonly admits: readonly LeadMatch[];
}

interface Narrowing {
	readonly ctx: VerbCtx;
	readonly site: NarrowSite;
	readonly keep: boolean;
	readonly throughSupertype?: { readonly name: string; readonly placed: readonly string[] };
}

export function applyNarrows(entries: readonly NarrowEntry[], ctx: VerbCtx): void {
	for (const entry of entries)
		applyEntry(ctx, { ...entryLabelOf({ kind: 'narrow', owner: entry.owner, path: entry.path }), details: { kind: entry.owner, path: entry.path } }, () =>
			applyNarrowEntry(entry, ctx)
		);
}

function applyNarrowEntry({ owner, path, direction, admits }: NarrowEntry, ctx: VerbCtx): void {
	const origin: NarrowingOrigin = { kind: 'narrow', owner, path };
	const sites = countSymbols(Object.values(ctx.rules));
	const reach = withinKinds(admits);
	const missing = (): VerbRefusal => new VerbRefusal('edit-site-missing', `the path names no member of '${owner}'`);
	let sited = false;
	try {
		applyPathInRules(ctx.rules, owner, parsePath(path), (member) => {
			if (isBlank(member)) throw blankSiteSkip('narrow');
			sited = true;
			const positions = sitePositions(member, ctx, reach, 'the site');
			const narrowed = applyNarrow({ ref: member, context: owner, origin, reach: new Set(), sites, positions }, admits, direction, ctx);
			if (narrowed === undefined) throw new VerbRefusal('narrow-invalid', 'it leaves the site no arm');
			holdReached(positions, origin, ctx);
			return narrowed as RuntimeRule;
		});
	} catch (error) {
		throw error instanceof ApplyPathSkip ? missing() : error;
	}
	if (!sited) throw missing();
}

function withinKinds(admits: readonly LeadMatch[], out: Set<string> = new Set()): Set<string> {
	for (const admit of admits) if (admit.within !== undefined) withinKinds(admit.within.admits, out.add(admit.kind));
	return out;
}

export function applyNarrow(site: NarrowSite, admits: readonly LeadMatch[], direction: NarrowDirection, ctx: VerbCtx): unknown {
	const keep = direction === 'keep';
	return narrowRef({ ctx, site, keep }, site.ref, admits, !keep);
}

export function holdReached(positions: SitePositions, origin: NarrowingOrigin, ctx: VerbCtx): void {
	for (const name of positions.counts.keys()) if (!ctx.reached.has(name)) ctx.reached.set(name, origin);
}

const siteNoun = (origin: NarrowingOrigin): string => (origin.kind === 'lead' ? 'the item' : 'the site');

const heldBy = (origin: NarrowingOrigin): string =>
	origin.kind === 'lead' ? `the lead on '${origin.list}' holds it in its item` : `the narrow on '${origin.owner}' at '${origin.path}' holds it at its site`;

function copyFor(n: Narrowing, source: string, body: unknown, shown?: { readonly display: string; readonly admitted: string }): string {
	return applyCopy({ source, part: '.', context: n.site.context, body, origin: n.site.origin, ...shown }, n.ctx);
}

function renamedKind(ref: unknown, value: string): unknown {
	const node = unwrapPrec(ref);
	return throughPrec(ref, () => (isRecord(node) && node.type === 'ALIAS' ? { ...node, value } : { type: 'ALIAS', content: node, named: true, value }));
}

const exclusiveTo = (n: Narrowing, name: string, exclusive: boolean): boolean => exclusive && (n.site.sites.get(name) ?? 0) <= 1;

const isDescended = (n: Narrowing, name: string): boolean => isParserHiddenName(name) && !n.ctx.supertypes.has(name) && name in n.ctx.rules;

const supertypeAt = (n: Narrowing, ref: unknown): string | undefined => {
	const name = refRule(ref);
	return name !== undefined && refersTo(ref, name) && isSupertype(n, name) ? name : undefined;
};

const admitKindOf = (n: Narrowing, ref: unknown): string | undefined => refKind(ref) ?? supertypeAt(n, ref);

function narrowRef(n: Narrowing, ref: unknown, admits: readonly LeadMatch[], exclusive: boolean): unknown {
	const { ctx, site, keep } = n;
	const kind = admitKindOf(n, ref);
	if (kind !== undefined) {
		const matches = admits.filter((m) => m.kind === kind);
		if (matches.length > 1) throw new VerbRefusal('narrow-invalid', `it admits '${kind}' twice`);
		const [admitted] = matches;
		const supertype = supertypeAt(n, ref);
		if (admitted === undefined) {
			if (supertype !== undefined) return placedAtSite(n, ref, supertype, admits);
			const rule = refRule(ref);
			const inside = rule !== undefined && ctx.transparent(rule) ? admittedInside(n, ctx.rules[rule], new Set(admits.map((m) => m.kind)), [rule]) : undefined;
			if (inside !== undefined) throw new VerbRefusal('narrow-invalid', `'${inside}' sits where the split cannot divide it`);
			return keep ? undefined : ref;
		}
		if (admitted.within === undefined) return keep ? (admitted.as === undefined ? ref : renamedKind(ref, admitted.as)) : undefined;
		if (supertype !== undefined) throw new VerbRefusal('narrow-invalid', `'${kind}' is a supertype, which a narrowing keeps or excludes only whole`);
		if (n.throughSupertype !== undefined) throw new VerbRefusal('narrow-invalid', `'${kind}' narrows within an admit, which would copy it`);
		const name = refRule(ref);
		if (name === undefined) throw new VerbRefusal('narrow-invalid', `'${kind}' has no rule to narrow`);
		const inPlace = !keep && (!isParserHiddenName(name) || exclusiveTo(n, name, exclusive));
		site.reach.add(name);
		const body = narrowWithin(n, kind, ctx.rules[name], admitted.within, inPlace);
		if (keep) {
			const visible = admitted.as ?? `${kind}_${site.context}`;
			return aliasOf(copyFor(n, name, body, { display: visible, admitted: kind }), visible);
		}
		if (inPlace && !isParserHiddenName(name)) {
			const count = site.positions.counts.get(name) ?? 0;
			const holders = [...(site.positions.holders.get(name) ?? [])].sort();
			if (count > 1) throw new VerbRefusal('narrow-invalid', `'${kind}' narrows in place, but ${siteNoun(site.origin)} holds it at ${count} positions (in ${holders.join(', ')})`);
		}
		if (inPlace) {
			narrowInPlace(n, name, body);
			return ref;
		}
		const clone = copyFor(n, name, body);
		return replaceSymbols(ref, (symbol) => (symbol === name ? clone : symbol));
	}
	const node = unwrapPrec(ref);
	if (isRecord(node) && node.type === 'CHOICE' && Array.isArray(node.members)) {
		const members: readonly unknown[] = node.members;
		const arms = members.map((arm) => narrowRef(n, arm, admits, exclusive)).filter((arm) => arm !== undefined);
		if (arms.length === 0) return undefined;
		if (arms.length === members.length && arms.every((arm, i) => arm === members[i])) return ref;
		return throughPrec(ref, () => (arms.length === 1 ? onlyArm(n, arms[0]) : { ...node, members: arms }));
	}
	const name = refRule(ref);
	if (isRecord(node) && node.type === 'SYMBOL' && name !== undefined && isDescended(n, name)) {
		if (n.throughSupertype !== undefined) return placedAtSite(n, ref, name, admits);
		const inPlace = !keep && exclusiveTo(n, name, exclusive);
		site.reach.add(name);
		const narrowed = narrowRef(n, ctx.rules[name], admits, inPlace);
		if (narrowed === undefined || narrowed === ctx.rules[name]) return narrowed === undefined ? undefined : ref;
		if (refRule(narrowed) !== undefined) return narrowed;
		if (inPlace) {
			narrowInPlace(n, name, narrowed);
			return ref;
		}
		return throughPrec(ref, () => ({ ...node, name: copyFor(n, name, narrowed) }));
	}
	const inside = admittedInside(n, ref, new Set(admits.map((m) => m.kind)));
	if (inside !== undefined) throw new VerbRefusal('narrow-invalid', `'${inside}' sits where the split cannot divide it`);
	return keep ? undefined : ref;
}

function onlyArm(n: Narrowing, arm: unknown): unknown {
	const name = isRecord(arm) && isEnrichGroupLiftSymbol(arm) ? refRule(arm) : undefined;
	if (name === undefined || !(name in n.ctx.rules)) return arm;
	n.site.reach.add(name);
	return withoutHoistedAnnotation(n.ctx.rules[name]);
}

const isSupertype = (n: Narrowing, name: string): boolean => n.ctx.supertypes.has(name) && name in n.ctx.rules;

function placedAtSite(n: Narrowing, ref: unknown, name: string, admits: readonly LeadMatch[]): unknown {
	const through = n.throughSupertype;
	if (through === undefined) {
		try {
			return stampedPlacement(placedAtSite({ ...n, throughSupertype: { name, placed: [] } }, ref, name, admits), { ...entryLabelOf(n.site.origin), supertype: name });
		} catch (error) {
			if (!(error instanceof VerbRefusal)) throw error;
			throw new VerbRefusal(error.code, `${error.reason}, through the supertype '${name}'`, error.details);
		}
	}
	if (through.placed.includes(name)) throw new VerbRefusal('narrow-invalid', `'${name}' holds itself`);
	n.site.reach.add(name);
	const body = n.ctx.rules[name];
	const narrowed = narrowRef({ ...n, throughSupertype: { ...through, placed: [...through.placed, name] } }, body, admits, false);
	if (narrowed === undefined || narrowed === body) return narrowed === undefined ? undefined : ref;
	const held = unplaceable(n, narrowed);
	if (held !== undefined) throw new VerbRefusal('narrow-invalid', `'${name}' holds ${held}, and a placed body holds only choices, strings, symbols and aliases of them`);
	return throughPrec(ref, () => flatChoice(narrowed));
}

export function entryLabelOf(origin: NarrowingOrigin): { readonly ownerKind: string; readonly name: string } {
	return origin.kind === 'lead' ? { ownerKind: origin.list, name: `lead '${origin.list}.${origin.field}'` } : { ownerKind: origin.owner, name: `narrow '${origin.owner}' at '${origin.path}'` };
}

function stampedPlacement(rule: unknown, label: { readonly ownerKind: string; readonly name: string; readonly supertype: string }): unknown {
	if (Array.isArray(rule)) {
		const members = rule.map((member) => stampedPlacement(member, label));
		return members.every((member, i) => member === rule[i]) ? rule : members;
	}
	if (!isRecord(rule)) return rule;
	if (rule.type === 'STRING' || rule.type === 'ALIAS') {
		return withOwnAnnotations(rule, { placement: { ownerKind: label.ownerKind, entry: label.name, supertype: label.supertype } });
	}
	if (rule.type === 'CHOICE') {
		const members = stampedPlacement(rule.members, label);
		return members === rule.members ? rule : { ...rule, members };
	}
	if (typeof rule.type === 'string' && rule.type.startsWith('PREC')) {
		const content = stampedPlacement(rule.content, label);
		return content === rule.content ? rule : { ...rule, content };
	}
	return rule;
}

function refersTo(ref: unknown, name: string): boolean {
	const node = unwrapPrec(ref);
	return isRecord(node) && node.type === 'SYMBOL' && node.name === name;
}

const BUILDERS: Readonly<Record<string, string>> = {
	PREC: 'prec',
	PREC_LEFT: 'prec.left',
	PREC_RIGHT: 'prec.right',
	PREC_DYNAMIC: 'prec.dynamic',
	FIELD: 'field',
	RESERVED: 'reserved',
	TOKEN: 'token',
	IMMEDIATE_TOKEN: 'token.immediate',
	SEQ: 'seq',
	REPEAT: 'repeat',
	REPEAT1: 'repeat1'
};
function unplaceable(n: Narrowing, rule: unknown): string | undefined {
	if (Array.isArray(rule)) return rule.map((member) => unplaceable(n, member)).find((held) => held !== undefined);
	if (!isRecord(rule)) return undefined;
	if (rule.type === 'CHOICE') return unplaceable(n, rule.members);
	if (rule.type === 'BLANK' || rule.type === 'STRING') return undefined;
	if (rule.type === 'SYMBOL') return typeof rule.name === 'string' && listedNames(n.ctx.lists.inline).has(rule.name) ? `the inline rule '${rule.name}'` : undefined;
	if (rule.type === 'ALIAS' && isRecord(rule.content) && (rule.content.type === 'STRING' || rule.content.type === 'SYMBOL')) return unplaceable(n, rule.content);
	return heldNode(rule);
}
function heldNode(rule: GrammarRecord): string {
	const quoted = (value: unknown): string => (typeof value === 'string' ? `'${value}'` : String(value));
	if (rule.type === 'PATTERN') return `/${String(rule.value)}/`;
	if (rule.type === 'ALIAS') return `alias(${isRecord(rule.content) ? heldNode(rule.content) : '…'}, ${quoted(rule.value)})`;
	const builder = typeof rule.type === 'string' ? (BUILDERS[rule.type] ?? rule.type) : 'a rule';
	if (rule.type === 'FIELD') return `${builder}(${quoted(rule.name)})`;
	if (rule.type === 'RESERVED') return `${builder}(${quoted(rule.context_name)})`;
	if (typeof rule.type === 'string' && rule.type.startsWith('PREC')) return `${builder}(${quoted(rule.value)})`;
	return `${builder}(…)`;
}

function flatChoice(rule: unknown): unknown {
	const isChoice = (node: unknown): node is GrammarRecord & { readonly members: readonly unknown[] } => isRecord(node) && node.type === 'CHOICE' && Array.isArray(node.members);
	if (!isChoice(rule) || !rule.members.some(isChoice)) return rule;
	return { ...rule, members: rule.members.flatMap((member) => (isChoice(member) ? member.members : [member])) };
}

function admittedInside(n: Narrowing, rule: unknown, admitted: ReadonlySet<string>, path: readonly string[] = []): string | undefined {
	if (Array.isArray(rule)) return rule.map((r) => admittedInside(n, r, admitted, path)).find((kind) => kind !== undefined);
	const node = unwrapPrec(rule);
	if (!isRecord(node)) return undefined;
	const kind = admitKindOf(n, node);
	if (kind !== undefined && admitted.has(kind)) return kind;
	if (node.type === 'TOKEN' || node.type === 'IMMEDIATE_TOKEN') return undefined;
	if (node.type === 'SYMBOL') {
		const name = node.name as string;
		return name in n.ctx.rules && n.ctx.transparent(name) && !path.includes(name) ? admittedInside(n, n.ctx.rules[name], admitted, [...path, name]) : undefined;
	}
	if (kind !== undefined) return undefined;
	return admittedInside(n, node.members, admitted, path) ?? admittedInside(n, node.content, admitted, path);
}

function narrowWithin(n: Narrowing, kind: string, body: unknown, within: LeadWithin, exclusive: boolean): unknown {
	const { ctx, site, keep } = n;
	const admitted = new Set(within.admits.map((m) => m.kind));
	const position = within.field === null ? 'an unfielded child' : `field '${within.field}'`;
	const isTarget = (node: GrammarRecord): boolean =>
		within.field === null
			? node.type === 'CHOICE' && Array.isArray(node.members) && node.members.some((arm) => admitted.has(admitKindOf(n, arm) ?? ''))
			: node.type === 'FIELD' && node.name === within.field;
	const positionsIn = (node: unknown, path: readonly string[] = [], repeated = false): boolean[] => {
		if (Array.isArray(node)) return node.flatMap((member) => positionsIn(member, path, repeated));
		if (!isRecord(node)) return [];
		if (isTarget(node)) return [repeated];
		if (OPAQUE_RULES.has(node.type) || node.type === 'ALIAS') return [];
		if (node.type === 'SYMBOL') {
			const name = node.name as string;
			if (!isDescended(n, name) || path.includes(name)) return [];
			return positionsIn(ctx.rules[name], [...path, name], repeated);
		}
		const under = repeated || node.type === 'REPEAT' || node.type === 'REPEAT1';
		return [...positionsIn(node.members, path, under), ...positionsIn(node.content, path, under)];
	};
	const holds = (node: unknown): boolean => positionsIn(node).length > 0;
	const found = positionsIn(body);
	if (found.length === 0) throw new VerbRefusal('narrow-invalid', `the restriction of ${position} names no position in '${kind}'`);
	if (found.length > 1) throw new VerbRefusal('narrow-invalid', `the restriction of ${position} names ${found.length} positions in '${kind}'`);
	if (found[0] === true) throw new VerbRefusal('narrow-invalid', `the restriction of ${position} sits under a repeat in '${kind}'`);
	const visit = (node: unknown): unknown => {
		if (Array.isArray(node)) {
			const out = node.map(visit);
			return out.every((member, i) => member === node[i]) ? node : out;
		}
		if (!isRecord(node)) return node;
		if (isTarget(node)) {
			const narrowed = narrowRef(n, node.type === 'FIELD' ? node.content : node, within.admits, exclusive);
			if (narrowed === undefined) throw new VerbRefusal('narrow-invalid', `it leaves ${position} of '${kind}' empty`);
			if (node.type !== 'FIELD') return narrowed;
			return narrowed === node.content ? node : { ...node, content: narrowed };
		}
		if (OPAQUE_RULES.has(node.type) || node.type === 'ALIAS') return node;
		if (keep) {
			const optional = optionalContentOf(node as { readonly type: string });
			if (optional !== undefined && holds(optional)) return visit(optional);
			const arm = node.type === 'CHOICE' && Array.isArray(node.members) ? node.members.find(holds) : undefined;
			if (arm !== undefined) return visit(arm);
		}
		if (node.type === 'SYMBOL') {
			const name = node.name as string;
			if (!holds(node)) return node;
			const inPlace = !keep && exclusiveTo(n, name, exclusive);
			site.reach.add(name);
			const inner = narrowWithin(n, kind, ctx.rules[name], within, inPlace);
			if (inner === ctx.rules[name]) return node;
			if (inPlace) {
				narrowInPlace(n, name, inner);
				return node;
			}
			return { ...node, name: copyFor(n, name, inner) };
		}
		const members = node.members === undefined ? undefined : visit(node.members);
		const content = node.content === undefined ? undefined : visit(node.content);
		if (members === node.members && content === node.content) return node;
		return { ...node, ...(members === undefined ? {} : { members }), ...(content === undefined ? {} : { content }) };
	};
	return visit(body);
}

export function sitePositions(site: unknown, ctx: VerbCtx, reach: ReadonlySet<string>, top: string): SitePositions {
	const counts = new Map<string, number>();
	const holders = new Map<string, Set<string>>();
	const expands = (name: string): boolean => name in ctx.rules && (reach.has(name) || ctx.transparent(name));
	const walk = (node: unknown, path: readonly string[], holder: string): void => {
		if (Array.isArray(node)) for (const member of node) walk(member, path, holder);
		else if (isRecord(node)) {
			if (node.type === 'SYMBOL' && typeof node.name === 'string') {
				const name = node.name;
				counts.set(name, (counts.get(name) ?? 0) + 1);
				(holders.get(name) ?? holders.set(name, new Set()).get(name)!).add(holder);
				if (expands(name) && !path.includes(name)) walk(ctx.rules[name], [...path, name], name);
				return;
			}
			walk(node.members, path, holder);
			walk(node.content, path, holder);
		}
	};
	walk(site, [], top);
	return { counts, holders };
}

function narrowInPlace(n: Narrowing, name: string, body: unknown): void {
	const holder = n.ctx.reached.get(name);
	if (holder !== undefined) throw new VerbRefusal('edit-site-conflict', `'${name}' narrows in place, but ${heldBy(holder)}`);
	n.ctx.rules[name] = body;
}
