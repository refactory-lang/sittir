import {
	ALIAS,
	CHOICE,
	FIELD,
	OPTIONAL,
	PATTERN,
	REPEAT,
	REPEAT1,
	SEQ,
	STRING,
	SYMBOL,
	TOKEN
} from '@semmetree/model/rule-types'; // @rule-type-consts
import type { GrammarRule } from '@semmetree/model/grammar-json';
import { isTokenWrapperType } from '../types/runtime-shapes.ts';
import { isPrecWrapperType } from '@semmetree/model/runtime-shapes';
import { type RuntimeRule } from '@semmetree/model/runtime-shapes';
import type { AnyRule, Rule, RuleBase, RepeatRule, Repeat1Rule, SeqRule, DelimiterMode } from '@semmetree/model/rule';
import type { RuleAnnotations } from '@semmetree/model/rule-annotations-brand';
import { guaranteesOne, isRepeatedMultiplicity } from '@semmetree/model/multiplicity';
import { RuleWalker, SyntacticRuleWalker } from './rule-walker.ts';
import { emptyChoicesAt, emptyChoicesWithin, isVisibleGroupAlias, withEmptyChoices, withoutEmptyChoices, withoutSourceKeys } from './annotations.ts';
import { absorbIds, withId } from './rule-attrs.ts';
import { unwrapPrec, choiceArmsOf, isInlineTokenBody, isTerminalRootRule, rulesEqual, terminalContentOf, type SymbolSource } from './rule-patterns.ts';
import { isParserHiddenName } from '@semmetree/model/rule-patterns';

export type LeafMultiplicity = 'optional' | 'single' | 'array' | 'nonEmptyArray' | undefined;

type NamedAliasShape<R> = { readonly type: string; readonly named?: boolean; readonly value?: string; readonly content: R };

export function innermostNamedAliasContent<R extends AnyRule>(rule: R): R {
	let current = rule;
	for (
		let alias = current as unknown as NamedAliasShape<R>;
		alias.type === ALIAS && alias.named === true && alias.value;
		alias = current as unknown as NamedAliasShape<R>
	) {
		current = alias.content;
	}
	return current;
}


export interface DistributeAliasCtx {
	readonly inlineBodyOf: (name: string) => AnyRule | undefined;
}

export function distributeInlineAliasChoices<R extends AnyRule>(rule: R, ctx: DistributeAliasCtx): R {
	const walker = new SyntacticRuleWalker<R>();
	const distributed = new WeakSet<object>();
	const inlineChoiceOf = (content: R): R | undefined => {
		if (content.type !== SYMBOL) return undefined;
		const body = ctx.inlineBodyOf((content as unknown as { name: string }).name) as R | undefined;
		return body !== undefined && choiceArmsOf(body) !== undefined ? body : undefined;
	};
	const armsOf = (content: R): readonly R[] | undefined =>
		choiceArmsOf(inlineChoiceOf(content) ?? content)?.flatMap((arm) => armsOf(arm) ?? [arm]);
	const visit = (r: R): R => {
		const choice = r as unknown as { type: string; members?: readonly R[] };
		if (choice.type === CHOICE && choice.members?.some((m) => distributed.has(m))) {
			const members = choice.members.flatMap((m) =>
				distributed.has(m) ? (m as unknown as { members: readonly R[] }).members : [m]
			);
			return { ...choice, members } as unknown as R;
		}
		const alias = r as unknown as NamedAliasShape<R>;
		if (alias.type !== ALIAS || alias.named !== true || !alias.value || isVisibleGroupAlias(alias)) return r;
		const arms = armsOf(innermostNamedAliasContent(alias.content));
		if (arms === undefined) return r;
		const split = {
			type: CHOICE,
			members: arms.map((arm) => ({ ...alias, content: innermostNamedAliasContent(arm) }))
		};
		distributed.add(split);
		return split as unknown as R;
	};
	return visit(walker.map(rule, visit));
}

export interface LiteralAliasStorage<R> {
	readonly rules: Record<string, R>;
	readonly storageNames: readonly string[];
}

export interface InlineTextTokens<R> {
	readonly rules: Record<string, R>;
	readonly mintedNames: readonly string[];
	readonly owners: Readonly<Record<string, readonly string[]>>;
}

export function isLiteralOnlyRule(rule: AnyRule): boolean {
	const root = unwrapPrec(rule);
	if (root.type === STRING) return true;
	if (isTokenWrapperType(root.type)) return isLiteralOnlyRule((root as unknown as { content: AnyRule }).content);
	if (root.type === CHOICE || root.type === SEQ) return (root as unknown as { members: readonly AnyRule[] }).members.every(isLiteralOnlyRule);
	return false;
}

export function tokenBodyKey(rule: AnyRule | GrammarRule): string {
	return JSON.stringify(rule, (key, value: unknown) =>
		key === 'annotations' || key === 'id' || key === 'hidden' ? undefined : value
	);
}

export function tokenBodyOwners(tokens: Iterable<readonly [string, AnyRule | GrammarRule]>): Map<string, string[]> {
	const owners = new Map<string, string[]>();
	for (const [owner, rule] of tokens) {
		const key = tokenBodyKey(rule);
		const named = owners.get(key);
		if (named === undefined) owners.set(key, [owner]);
		else named.push(owner);
	}
	return owners;
}

export interface TextTokenMintCtx<R> {
	readonly symbol: (name: string) => R;
	readonly namingRules?: Readonly<Record<string, AnyRule>>;
	readonly selects?: (site: AnyRule, owner: string) => R | undefined;
	readonly unhoistable?: ReadonlySet<string>;
	readonly sameForms?: (name: string, first: R, other: R) => boolean;
}

interface TextSiteCtx<T> {
	readonly visit: (site: T) => T;
}

function isTextTokenSite(rule: AnyRule): boolean {
	return (
		rule.type === PATTERN ||
		(isTokenWrapperType(rule.type) && unwrapPrec((rule as unknown as { content: AnyRule }).content).type !== STRING)
	);
}

function mapTextTokenSites<T extends AnyRule>(rule: T, ctx: TextSiteCtx<T>): T {
	if (isTextTokenSite(rule)) return ctx.visit(rule);
	if (rule.type === ALIAS && (rule as unknown as { named?: boolean }).named === true) return rule;
	const { content, members } = rule as unknown as { content?: T; members?: readonly T[] };
	if (content !== undefined) {
		const mapped = mapTextTokenSites(content, ctx);
		return mapped === content ? rule : { ...rule, content: mapped };
	}
	if (members !== undefined) {
		const mapped = members.map((member) => mapTextTokenSites(member, ctx));
		return mapped.every((member, i) => member === members[i]) ? rule : { ...rule, members: mapped };
	}
	return rule;
}

export function mintInlineTextTokens<R extends AnyRule>(rules: Record<string, R>, ctx: TextTokenMintCtx<R>): InlineTextTokens<R> {
	const bodyOf = <T extends AnyRule>(site: T): T => {
		const { annotations: _annotations, ...body } = site as T & { annotations?: unknown };
		return body as T;
	};
	const bodyKey = (site: AnyRule): string => tokenBodyKey(bodyOf(site));
	const nonTerminal = <T extends AnyRule>(bag: Readonly<Record<string, T>>): [string, T][] => Object.entries(bag).filter(([, rule]) => !isTerminalRootRule(rule));
	const { selects } = ctx;
	const selected = new Map<string, R>();
	if (selects !== undefined) {
		for (const [owner, rule] of nonTerminal(rules))
			mapTextTokenSites(rule, {
				visit: (site) => {
					const body = selects(site, owner);
					if (body !== undefined) selected.set(bodyKey(site), bodyOf(body));
					return site;
				}
			});
		if (selected.size === 0) return { rules, mintedNames: [], owners: {} };
	}
	const refuses = (key: string): boolean => selects === undefined || selected.has(key);
	const nameOf = new Map<string, string>();
	const namedAfter = new Map<string, string>();
	const nameSites = (bag: Readonly<Record<string, AnyRule>>): void => {
		for (const [owner, rule] of nonTerminal(bag)) {
			const fresh: string[] = [];
			mapTextTokenSites(rule, {
				visit: (site) => {
					const key = bodyKey(site);
					if (!nameOf.has(key) && !fresh.includes(key)) fresh.push(key);
					return site;
				}
			});
			const base = `${owner.replace(/^_+/, '')}_text`;
			fresh.forEach((key, i) => {
				const name = fresh.length === 1 ? base : `${base}${i + 1}`;
				if (Object.hasOwn(rules, name) && refuses(key)) throw new Error(`mintInlineTextTokens: '${owner}' mints '${name}', which the grammar already names`);
				nameOf.set(key, name);
				namedAfter.set(name, owner);
			});
		}
	};
	nameSites(ctx.namingRules ?? rules);
	nameSites(rules);
	if (selects !== undefined) {
		for (const key of selected.keys()) if (ctx.unhoistable?.has(nameOf.get(key)!) === true) selected.delete(key);
		if (selected.size === 0) return { rules, mintedNames: [], owners: {} };
	}
	const out: Record<string, R> = { ...rules };
	const bodies = new Map<string, R>();
	const bodySites = new Map<string, R>();
	const identities = new Map<string, string>();
	const ownersOf: Record<string, string[]> = {};
	for (const [owner, rule] of nonTerminal(rules))
		mapTextTokenSites(rule, {
			visit: (site) => {
				const key = bodyKey(site);
				if (selects !== undefined && !selected.has(key)) return site;
				const name = nameOf.get(key)!;
				const chosen = selected.get(key);
				const spelled = chosen ?? bodyOf(site);
				if (!bodies.has(name)) {
					bodies.set(name, spelled);
					bodySites.set(name, site);
				}
				if (chosen !== undefined) {
					const identity = tokenBodyKey(chosen);
					const claimed = identities.get(name);
					if (claimed === undefined) identities.set(name, identity);
					else if (claimed !== identity && ctx.sameForms?.(name, bodies.get(name)!, chosen) !== true) throw new Error(`mintInlineTextTokens: '${owner}' and '${ownersOf[name]![0]}' mint '${name}' for different tokens`);
				}
				if (emptyChoicesWithin(bodies.get(name)).length > 0 && emptyChoicesWithin(spelled).length === 0) {
					bodies.set(name, spelled);
					bodySites.set(name, site);
				}
				if (!(ownersOf[name] ??= []).includes(owner)) ownersOf[name].push(owner);
				return site;
			}
		});
	for (const [owner, rule] of nonTerminal(rules)) {
		let holds = false;
		const rewritten = mapTextTokenSites(rule, {
			visit: (site) => {
				const key = bodyKey(site);
				if (selects !== undefined && !selected.has(key)) return site;
				const name = nameOf.get(key)!;
				holds = true;
				const { annotations } = site as R & { annotations?: RuleAnnotations };
				const kept = withoutEmptyChoices(withoutSourceKeys(annotations));
				const reference = kept === undefined ? ctx.symbol(name) : ({ ...ctx.symbol(name), annotations: kept } as R);
				const spelled = site === bodySites.get(name) ? [] : emptyChoicesWithin(selected.get(key) ?? bodyOf(site));
				return withEmptyChoices(reference, [...emptyChoicesAt(site), ...spelled]);
			}
		});
		if (holds) out[owner] = rewritten;
	}
	const mintedNames = [...new Set(nameOf.values())].filter((name) => bodies.has(name));
	const placedAfter = Map.groupBy(mintedNames, (name) => {
		const named = namedAfter.get(name)!;
		return Object.hasOwn(out, named) ? named : ownersOf[name]![0]!;
	});
	const placed = Object.fromEntries(Object.entries(out).flatMap(([name, rule]) => [[name, rule] as const, ...(placedAfter.get(name) ?? []).map((minted) => [minted, bodies.get(minted)!] as const)]));
	return { rules: placed, mintedNames, owners: ownersOf };
}

export interface WordDisplayCtx {
	readonly word: string | undefined;
}

interface HeldWordCtx {
	readonly word: string;
}

function holdsWord(rule: AnyRule, ctx: HeldWordCtx): boolean {
	const shaped = rule as unknown as { type: string; name?: string; members?: readonly AnyRule[]; content?: AnyRule };
	if (shaped.type === SYMBOL) return shaped.name === ctx.word;
	if (shaped.type === CHOICE) return (shaped.members ?? []).some((member) => holdsWord(member, ctx));
	if (isPrecWrapperType(shaped.type) && shaped.content !== undefined) return holdsWord(shaped.content, ctx);
	return false;
}

export function wordDisplaysOf<R extends AnyRule>(rules: Record<string, R>, ctx: WordDisplayCtx): ReadonlySet<string> {
	const { word } = ctx;
	const walker = new SyntacticRuleWalker<R>();
	const displays = new Set<string>();
	if (word === undefined) return displays;
	for (const rule of Object.values(rules)) {
		walker.fold(rule, displays, (acc, r) => {
			const alias = r as unknown as NamedAliasShape<R>;
			if (alias.type === ALIAS && alias.named === true && alias.value && alias.value !== word && holdsWord(alias.content, { word })) acc.add(alias.value);
			return acc;
		});
	}
	return displays;
}

interface ShownCtx<R extends AnyRule> {
	readonly alias: NamedAliasShape<R>;
}

export function unaliasWordDisplays<R extends AnyRule>(rule: R, ctx: WordDisplayCtx & { readonly displays: ReadonlySet<string> }): R {
	const { word, displays } = ctx;
	if (word === undefined || displays.size === 0) return rule;
	const walker = new SyntacticRuleWalker<R>();
	const dropEqual = (members: readonly R[]): R[] =>
		members.filter((member, at) => members.findIndex((earlier) => rulesEqual(earlier as unknown as RuntimeRule, member as unknown as RuntimeRule)) === at);
	const shown = (content: R, shownCtx: ShownCtx<R>): R => {
		const { alias } = shownCtx;
		const shaped = content as unknown as { type: string; name?: string; members?: readonly R[]; content?: R };
		if (shaped.type === SYMBOL && shaped.name === word) return content;
		if (shaped.type === CHOICE && shaped.members !== undefined) {
			const arms = dropEqual(shaped.members.map((arm) => shown(arm, shownCtx)));
			return (arms.length === 1 ? arms[0] : { ...shaped, members: arms }) as unknown as R;
		}
		if (isPrecWrapperType(shaped.type) && shaped.content !== undefined) return { ...shaped, content: shown(shaped.content, shownCtx) } as unknown as R;
		return { ...alias, value: word, content } as unknown as R;
	};
	const touched = new WeakSet<object>();
	const rewrittenChoices = new WeakSet<object>();
	const armsOf = (member: R): readonly R[] =>
		rewrittenChoices.has(member as unknown as object) ? (member as unknown as { members: readonly R[] }).members : [member];
	const unaliased = (r: R): R => {
		const alias = r as unknown as NamedAliasShape<R>;
		if (alias.type === ALIAS && alias.named === true && alias.value !== undefined && alias.value !== word && displays.has(alias.value)) {
			const rewritten = shown(alias.content, { alias });
			touched.add(rewritten as unknown as object);
			if ((rewritten as unknown as { type: string }).type === CHOICE) rewrittenChoices.add(rewritten as unknown as object);
			return rewritten;
		}
		const shaped = r as unknown as { type: string; members?: readonly R[]; content?: R };
		const holdsRewritten = (shaped.members ?? (shaped.content === undefined ? [] : [shaped.content])).some((child) => touched.has(child as unknown as object));
		if (!holdsRewritten) return r;
		if (shaped.type === CHOICE && shaped.members !== undefined) {
			const spliced = shaped.members.flatMap(armsOf);
			const members = dropEqual(spliced);
			if (spliced.length !== shaped.members.length || members.length !== spliced.length) {
				const merged = (members.length === 1 ? members[0] : { ...shaped, members }) as unknown as R;
				touched.add(merged as unknown as object);
				return merged;
			}
		}
		touched.add(r as unknown as object);
		return r;
	};
	return unaliased(walker.map(rule, unaliased));
}

export type InlineTokenAliasSkip = 'display-is-rule' | 'storage-name-taken' | 'bodies-disagree';

export interface InlineTokenAliasSkipSite {
	readonly owner: string;
	readonly display: string;
	readonly reason: InlineTokenAliasSkip;
	readonly bodyIndex: number;
	readonly bodyCount: number;
}

interface LiteralAliasSite<R> {
	readonly display: string;
	readonly body: R;
	readonly literals: string;
	readonly inlineToken: boolean;
	readonly early: 'display-is-rule' | undefined;
}

interface DisplayStorage<R> {
	readonly literals: string[];
	readonly body: R;
	readonly inlineToken: boolean;
	readonly skip: InlineTokenAliasSkip | undefined;
}

function literalAliasStoragePlan<R extends AnyRule>(rules: Record<string, R>) {
	const walker = new SyntacticRuleWalker<R>();
	const siteOf = (r: R): LiteralAliasSite<R> | undefined => {
		const alias = r as unknown as NamedAliasShape<R>;
		if (alias.type !== ALIAS || alias.named !== true || !alias.value) return undefined;
		const early = Object.hasOwn(rules, alias.value) ? 'display-is-rule' : undefined;
		const content = innermostNamedAliasContent(alias.content);
		const arms = choiceArmsOf(content);
		if (arms !== undefined && arms.every((arm) => arm.type === STRING)) {
			const body = { type: CHOICE, members: arms } as unknown as R;
			const literals = JSON.stringify(arms.map((arm) => (arm as unknown as { value: string }).value));
			return { display: alias.value, body, literals, inlineToken: false, early };
		}
		if (!isTerminalRootRule(content)) return undefined;
		return { display: alias.value, body: content, literals: JSON.stringify(content), inlineToken: isInlineTokenBody(content), early };
	};
	const byDisplay = new Map<string, { literals: string[]; body: R; inlineToken: boolean }>();
	for (const rule of Object.values(rules)) {
		walker.fold(rule, byDisplay, (acc, r) => {
			const site = siteOf(r);
			if (site === undefined || site.early !== undefined) return acc;
			const entry = acc.get(site.display);
			if (entry === undefined) acc.set(site.display, { literals: [site.literals], body: site.body, inlineToken: site.inlineToken });
			else if (!entry.literals.includes(site.literals)) entry.literals.push(site.literals);
			return acc;
		});
	}
	const displays = new Map<string, DisplayStorage<R>>();
	for (const [display, entry] of byDisplay) {
		const name = `_${display}`;
		const skip: InlineTokenAliasSkip | undefined =
			entry.literals.length !== 1
				? 'bodies-disagree'
				: Object.hasOwn(rules, name) && !rulesEqual(rules[name] as RuntimeRule, entry.body as RuntimeRule)
					? 'storage-name-taken'
					: undefined;
		displays.set(display, { ...entry, skip });
	}
	return { walker, siteOf, displays };
}

export function inlineTokenAliasSkipsOf<R extends AnyRule>(rules: Record<string, R>): InlineTokenAliasSkipSite[] {
	const { walker, siteOf, displays } = literalAliasStoragePlan(rules);
	const out: InlineTokenAliasSkipSite[] = [];
	const seen = new Set<string>();
	for (const [owner, rule] of Object.entries(rules)) {
		walker.fold(rule, out, (acc, r) => {
			const site = siteOf(r);
			if (site === undefined || !site.inlineToken) return acc;
			const entry = displays.get(site.display);
			const reason = site.early ?? entry?.skip;
			if (reason === undefined) return acc;
			const key = `${owner}\0${site.display}\0${site.literals}`;
			if (seen.has(key)) return acc;
			seen.add(key);
			acc.push({
				owner,
				display: site.display,
				reason,
				bodyIndex: Math.max(0, entry?.literals.indexOf(site.literals) ?? 0),
				bodyCount: entry?.literals.length ?? 1
			});
			return acc;
		});
	}
	return out;
}

export function mintInlineLiteralAliasStorage<R extends AnyRule>(rules: Record<string, R>): LiteralAliasStorage<R> {
	const { walker, siteOf, displays } = literalAliasStoragePlan(rules);
	const storage = new Map<string, { name: string; body: R; reused: boolean }>();
	for (const [display, { body, skip }] of displays) {
		if (skip !== undefined) continue;
		const name = `_${display}`;
		storage.set(display, { name, body, reused: Object.hasOwn(rules, name) });
	}
	if (storage.size === 0) return { rules, storageNames: [] };
	const visit = (r: R): R => {
		const site = siteOf(r);
		const minted = site === undefined || site.early !== undefined ? undefined : storage.get(site.display);
		if (site === undefined || minted === undefined) return r;
		return { type: ALIAS, named: true, value: site.display, content: { type: SYMBOL, name: minted.name } } as unknown as R;
	};
	const out: Record<string, R> = {};
	for (const [name, rule] of Object.entries(rules)) out[name] = visit(walker.map(rule, visit));
	const minted = [...storage.values()].filter(({ reused }) => !reused);
	for (const { name, body } of minted) out[name] = body;
	return { rules: out, storageNames: minted.map(({ name }) => name) };
}

export function liftAliasedHiddenRuleBodies<R extends AnyRule>(rules: Record<string, R>): Record<string, R> {
	const displayByRule = new Map<string, NamedAliasShape<R>>();
	for (const [name, rule] of Object.entries(rules)) {
		const alias = rule as unknown as NamedAliasShape<R>;
		if (!name.startsWith('_') || alias.type !== ALIAS || alias.named !== true || !alias.value) continue;
		if (alias.content.type === SYMBOL) continue;
		displayByRule.set(name, alias);
	}
	if (displayByRule.size === 0) return rules;
	const lifted = (r: R): string | undefined => {
		const name = r.type === SYMBOL ? (r as unknown as { name: string }).name : undefined;
		return name !== undefined && displayByRule.has(name) ? name : undefined;
	};
	const walker = new SyntacticRuleWalker<R>();
	const visit = (r: R): R => {
		const name = lifted(r);
		if (name !== undefined) return { ...displayByRule.get(name)!, content: r } as unknown as R;
		const alias = r as unknown as NamedAliasShape<R>;
		if (alias.type !== ALIAS) return r;
		const inner = alias.content as unknown as NamedAliasShape<R>;
		if (inner.type === ALIAS && lifted(inner.content) !== undefined) return { ...alias, content: inner.content } as unknown as R;
		return r;
	};
	const out: Record<string, R> = {};
	for (const [name, rule] of Object.entries(rules)) {
		const body = displayByRule.get(name)?.content ?? rule;
		out[name] = visit(walker.map(body, visit));
	}
	return out;
}

export type DisplayFamilies = ReadonlyMap<string, ReadonlySet<string>>;

export function shownDisplaysOf<R extends AnyRule>(rules: Readonly<Record<string, R>>): ReadonlyMap<string, ReadonlySet<string>> {
	const walker = new SyntacticRuleWalker<R>();
	const shown = new Map<string, Set<string>>();
	for (const rule of Object.values(rules)) {
		walker.fold(rule, shown, (acc, r) => {
			const alias = r as unknown as NamedAliasShape<R>;
			if (alias.type !== ALIAS || alias.named !== true || !alias.value || alias.content.type !== SYMBOL) return acc;
			const symbol = (alias.content as unknown as { name: string }).name;
			acc.set(symbol, (acc.get(symbol) ?? new Set()).add(alias.value));
			return acc;
		});
	}
	return shown;
}

export interface OverloadedDisplayCtx {
	readonly symbols: SymbolSource;
	readonly families: DisplayFamilies;
}

type AliasSite<R> = NamedAliasShape<R> & { readonly value: string };

type StorageOf = { readonly key: string; readonly symbol?: string; readonly terminal: boolean };

export function unaliasOverloadedDisplays<R extends AnyRule>(rules: Record<string, R>, ctx: OverloadedDisplayCtx): Record<string, R> {
	const walker = new SyntacticRuleWalker<R>();
	const symbolOf = (content: R): string | undefined => (content.type === SYMBOL ? (content as unknown as { name: string }).name : undefined);
	const declared = (site: AliasSite<R>): boolean => {
		const symbol = symbolOf(site.content);
		return symbol !== undefined && ctx.families.get(site.value)?.has(symbol) === true;
	};
	const siteOf = (r: R): AliasSite<R> | undefined => {
		const alias = r as unknown as NamedAliasShape<R>;
		if (alias.type !== ALIAS || alias.named !== true || !alias.value || isVisibleGroupAlias(alias)) return undefined;
		return declared(alias as AliasSite<R>) ? undefined : (alias as AliasSite<R>);
	};
	const terminalContent = (content: R): boolean => terminalContentOf(content, ctx.symbols.isTerminal);
	const storageOf = (content: R): StorageOf => {
		const symbol = symbolOf(content);
		return { key: symbol ?? JSON.stringify(content), symbol, terminal: terminalContent(content) };
	};

	const storagesByDisplay = new Map<string, Map<string, StorageOf>>();
	for (const rule of Object.values(rules)) {
		walker.fold(rule, storagesByDisplay, (acc, r) => {
			const site = siteOf(r);
			if (site === undefined) return acc;
			const storage = storageOf(site.content);
			const storages = acc.get(site.value) ?? new Map<string, StorageOf>();
			storages.set(storage.key, storage);
			acc.set(site.value, storages);
			return acc;
		});
	}

	const taken = new Set([...Object.keys(rules), ...storagesByDisplay.keys(), ...ctx.families.keys()]);
	const minted = new Map<string, string>();
	const mintFor = ({ storage, display }: { readonly storage: string; readonly display: string }): string => {
		const known = minted.get(`${storage} ${display}`);
		if (known !== undefined) return known;
		const stripped = storage.replace(/^_+/, '');
		const sameStorage = storagesByDisplay.get(stripped);
		const reusable = sameStorage !== undefined && sameStorage.size === 1 && sameStorage.has(storage) && !Object.hasOwn(rules, stripped);
		if (reusable) return stripped;
		const name = !taken.has(stripped) ? stripped : `${display}_${stripped}`;
		if (taken.has(name)) throw new Error(`enrich: no free display name for ${storage} under ${display} (${stripped} and ${name} are taken)`);
		taken.add(name);
		minted.set(`${storage} ${display}`, name);
		return name;
	};

	type Action = { readonly kind: 'drop' } | { readonly kind: 'rename'; readonly display: string };
	const actions = new Map<string, Action>();
	const split = ({ display, storage }: { readonly display: string; readonly storage: StorageOf }): void => {
		if (storage.symbol === undefined) {
			if (!storage.terminal) throw new Error(`enrich: ${display} displays an inline nonterminal; give it a rule of its own`);
			actions.set(`${display} ${storage.key}`, { kind: 'drop' });
		} else if (!isParserHiddenName(storage.symbol)) actions.set(`${display} ${storage.key}`, { kind: 'drop' });
		else actions.set(`${display} ${storage.key}`, { kind: 'rename', display: mintFor({ storage: storage.symbol, display }) });
	};
	for (const display of [...storagesByDisplay.keys()].sort()) {
		const members = [...storagesByDisplay.get(display)!.values()];
		if (Object.hasOwn(rules, display)) {
			const terminalDisplay = terminalContent(rules[display]!);
			for (const storage of members) {
				if (storage.symbol === display || (terminalDisplay && storage.terminal)) continue;
				if (storage.symbol === undefined && storage.terminal) continue;
				split({ display, storage });
			}
			continue;
		}
		const nonterminals = members.filter((storage) => !storage.terminal);
		if (nonterminals.length >= 2) {
			for (const storage of nonterminals) split({ display, storage });
		} else if (nonterminals.length === 1 && nonterminals.length < members.length) {
			const [only] = nonterminals;
			if (only!.symbol !== undefined && only!.symbol.replace(/^_+/, '') === display) {
				for (const storage of members) if (storage.terminal) actions.set(`${display} ${storage.key}`, { kind: 'drop' });
			} else split({ display, storage: only! });
		}
	}
	if (actions.size === 0) return rules;

	const visit = (r: R): R => {
		const site = siteOf(r);
		if (site === undefined) return r;
		const action = actions.get(`${site.value} ${storageOf(site.content).key}`);
		if (action === undefined) return r;
		return action.kind === 'drop' ? site.content : ({ ...site, value: action.display } as unknown as R);
	};
	const out: Record<string, R> = {};
	for (const [name, rule] of Object.entries(rules)) out[name] = visit(walker.map(rule, visit));
	return out;
}

export function combineMultiplicity(outerIn: LeafMultiplicity, innerIn: LeafMultiplicity): LeafMultiplicity {
	const outer = outerIn ?? 'single';
	const inner = innerIn ?? 'single';
	if (isRepeatedMultiplicity(outer) || isRepeatedMultiplicity(inner)) {
		return guaranteesOne(outer) && guaranteesOne(inner) ? 'nonEmptyArray' : 'array';
	}
	if (outer === 'optional' || inner === 'optional') return 'optional';
	return undefined;
}

const flagWalker = new RuleWalker();

export function findRepeatFlag(rule: AnyRule, flag: 'trailing' | 'leading'): boolean {
	return (
		flagWalker.find(rule, (r) => {
			const sep = (r as { separator?: RuleBase<'normalize'>['separator'] }).separator;
			if (typeof sep === 'object' && !Array.isArray(sep) && sep !== null) {
				if ((sep as { trailing?: DelimiterMode; leading?: DelimiterMode })[flag] !== undefined) return true;
			}
			return (
				(r.type === REPEAT || r.type === REPEAT1) &&
				(r as { trailing?: DelimiterMode; leading?: DelimiterMode })[flag] !== undefined
			);
		}) !== undefined
	);
}

export function extractRepeatShape(rule: AnyRule): { repeat: RepeatRule | Repeat1Rule; nonEmpty: boolean } | null {
	switch (rule.type) {
		case REPEAT:
			return { repeat: rule as RepeatRule, nonEmpty: false };
		case REPEAT1:
			return { repeat: rule as Repeat1Rule, nonEmpty: true };
		case OPTIONAL:
		case TOKEN:
			return extractRepeatShape((rule as { content: AnyRule }).content);
		default:
			return null;
	}
}

export function pushAttrsToLeaves(
	rule: AnyRule,
	multiplicity: 'optional' | 'array' | 'nonEmptyArray' | undefined,
	separator: unknown,
	fieldName: string | undefined
): AnyRule {
	const recurse = (r: AnyRule): AnyRule => pushAttrsToLeaves(r, multiplicity, separator, fieldName);
	switch (rule.type) {
		case SEQ:
			return { ...rule, members: (rule as { members: AnyRule[] }).members.map(recurse) } as AnyRule;
		case CHOICE: {
			const cur = (rule as { multiplicity?: 'optional' | 'array' | 'nonEmptyArray' }).multiplicity;
			const nextMult = combineMultiplicity(multiplicity, cur);
			const patch: Record<string, unknown> = {};
			if (nextMult !== undefined) patch['multiplicity'] = nextMult;
			if (separator !== undefined) patch['separator'] = separator;
			if (fieldName !== undefined && (rule as { fieldName?: string }).fieldName === undefined) {
				patch['fieldName'] = fieldName;
			}
			return { ...rule, ...patch } as AnyRule;
		}
		case TOKEN:
		case ALIAS:
		case OPTIONAL:
		case REPEAT:
		case REPEAT1:
		case FIELD:
			return { ...rule, content: recurse((rule as { content: AnyRule }).content) } as AnyRule;
		default: {
			const cur = (rule as { multiplicity?: 'optional' | 'array' | 'nonEmptyArray' }).multiplicity;
			const nextMult = combineMultiplicity(multiplicity, cur);
			const patch: Record<string, unknown> = {};
			if (nextMult !== undefined) patch['multiplicity'] = nextMult;
			if (separator !== undefined) patch['separator'] = separator;
			if (fieldName !== undefined && (rule as { fieldName?: string }).fieldName === undefined) {
				patch['fieldName'] = fieldName;
			}
			return { ...rule, ...patch } as AnyRule;
		}
	}
}

export type CycleRole = 'seat' | 'hold' | 'fold';

export const isHeldCycleMember = (role: CycleRole | undefined): boolean => role === 'seat' || role === 'hold';

export interface InlineRefsCtx {
	readonly rules: Readonly<Record<string, AnyRule>>;
	readonly inlineKinds?: ReadonlySet<string>;
	readonly cycleSeats?: ReadonlyMap<string, CycleRole>;
}

const EMPTY_INLINE_KINDS: ReadonlySet<string> = new Set();

export function inlineRefs<R extends AnyRule>(
	rule: R,
	ctx: InlineRefsCtx,
	visited: ReadonlySet<string> = new Set()
): R {
	const rules = ctx.rules;
	const inlineKinds = ctx.inlineKinds ?? EMPTY_INLINE_KINDS;
	const recurse = (r: AnyRule, v: ReadonlySet<string>): AnyRule => inlineRefs(r, ctx, v);
	switch (rule.type) {
		case SYMBOL: {
			if (isHeldCycleMember(ctx.cycleSeats?.get(rule.name))) return rule;
			if (inlineKinds.has(rule.name) && rule.aliasedTo === undefined) {
				if (visited.has(rule.name)) return rule;
				const target = rules[rule.name];
				if (!target) return rule;
				const next = new Set(visited);
				next.add(rule.name);
				const inlineTarget = resolveGroupOrMultiInlineTarget(rule, ctx);
				const inlined = inlineRefs(inlineTarget ?? target, ctx, next);
				return withId(reapplyInlinedLeafAttrs(rule, inlined), rule.id ?? inlined.id) as unknown as R;
			}

			if (rule.inline !== true) return rule;
			if (visited.has(rule.name)) return rule;
			const target = rules[rule.name];
			if (!target) return rule;

			const inlineTarget = resolveGroupOrMultiInlineTarget(rule, ctx);
			if (!inlineTarget) return rule;
			const next = new Set(visited);
			next.add(rule.name);
			const inlined = inlineRefs(inlineTarget, ctx, next);
			return withId(reapplyInlinedLeafAttrs(rule, inlined), rule.id ?? inlined.id) as unknown as R;
		}
		case SEQ:
			return { ...rule, members: rule.members.map((m) => recurse(m, visited)) } as unknown as R;
		case CHOICE:
			return { ...rule, members: rule.members.map((m) => recurse(m, visited)) } as unknown as R;
		case OPTIONAL:
		case REPEAT:
		case REPEAT1:
		case FIELD:
		case TOKEN:
			return {
				...rule,
				content: recurse((rule as { content: AnyRule }).content, visited)
			} as unknown as R;
		default:
			return rule;
	}
}

export function resolveGroupOrMultiInlineTarget(ref: { readonly name: string }, ctx: InlineRefsCtx): AnyRule | null {
	if (isHeldCycleMember(ctx.cycleSeats?.get(ref.name))) return null;
	const target = ctx.rules[ref.name];
	if (!target) return null;
	return isGroupBody(target) ? target : null;
}

export function isGroupBody(target: AnyRule): boolean {
	const multiplicity = (target as { multiplicity?: 'optional' | 'array' | 'nonEmptyArray' }).multiplicity;
	return target.type === SEQ || extractRepeatShape(target) !== null || isRepeatedMultiplicity(multiplicity);
}

function reapplyInlinedLeafAttrs(ref: AnyRule, inlined: AnyRule): AnyRule {
	const r = ref as {
		multiplicity?: 'optional' | 'array' | 'nonEmptyArray';
		separator?: unknown;
		fieldName?: string;
	};
	if (r.multiplicity === undefined && r.separator === undefined && r.fieldName === undefined) {
		return inlined;
	}
	return pushAttrsToLeaves(inlined, r.multiplicity, r.separator, r.fieldName);
}

type Mult = 'optional' | 'array' | 'nonEmptyArray' | undefined;
function sameSlotShape(a: AnyRule, b: AnyRule): boolean {
	if (a.type !== b.type || (a as { fieldName?: string }).fieldName !== (b as { fieldName?: string }).fieldName) return false;
	switch (a.type) {
		case SYMBOL:
			return a.name === (b as typeof a).name && a.aliasedTo === (b as typeof a).aliasedTo;
		case STRING:
		case PATTERN:
			return a.value === (b as typeof a).value;
		case CHOICE: {
			const bm = (b as typeof a).members;
			return a.members.length === bm.length && a.members.every((m, i) => sameSlotShape(m, bm[i]!));
		}
		case SEQ: {
			const bm = (b as typeof a).members;
			return a.members.length === bm.length && a.members.every((m, i) => sameSlotShape(m, bm[i]!));
		}
		default:
			return false;
	}
}
function tryFusePair(head: AnyRule, next: AnyRule | undefined): AnyRule | null {
	if (!next) return null;
	const headMult = (head as { multiplicity?: Mult }).multiplicity;
	if (isRepeatedMultiplicity(headMult)) return null;

	const nextMult = (next as { multiplicity?: Mult }).multiplicity;
	if (isRepeatedMultiplicity(nextMult) && sameSlotShape(head, next)) {
		return absorbIds(next, head);
	}

	if (next.type === CHOICE && next.members.length === 2) {
		const sepArm = next.members.find((m) => m.type === STRING);
		const repArm = next.members.find(
			(m) => isRepeatedMultiplicity((m as { multiplicity?: Mult }).multiplicity) && sameSlotShape(head, m)
		);
		if (sepArm && repArm) {
			const repSep = (repArm as { separator?: RuleBase<'normalize'>['separator'] }).separator;
			if (repSep !== undefined) return absorbIds(repArm, head, next);
			const sepStr = (sepArm as { value: string }).value;
			return absorbIds(
				{
					...(repArm as object),
					separator: { value: { type: STRING, value: sepStr } as Rule, trailing: 'mandatory' as const }
				} as AnyRule,
				head,
				next
			);
		}
	}

	return null;
}

const fuseHeadRepeatListsWalker = new RuleWalker<AnyRule>();

function fuseAtNode(recursed: AnyRule): AnyRule {
	if (recursed.type !== SEQ) return recursed;
	const members = (recursed as SeqRule).members;
	const out: AnyRule[] = [];
	let changed = false;
	for (let i = 0; i < members.length; i++) {
		const fused = tryFusePair(members[i]!, members[i + 1]);
		if (fused) {
			out.push(fused);
			i++;
			changed = true;
			continue;
		}
		out.push(members[i]!);
	}
	if (!changed) return recursed;
	return { ...recursed, members: out };
}

export function fuseHeadRepeatLists<R extends AnyRule>(rule: R): R {
	return fuseAtNode(fuseHeadRepeatListsWalker.map(rule, fuseAtNode)) as R;
}
