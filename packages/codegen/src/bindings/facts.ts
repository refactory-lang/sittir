import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { ErrorRegion } from '@semmetree/types';
import type { StepAnchor } from '@semmetree/types/query-plan';
import { bindMatch } from '../dsl/verbs/effects.ts';
import { type LeadMatch } from '@semmetree/model/effects';
import type { LiteralSplit, SitedName } from '../dsl/bind.ts';
import { isParserHiddenName } from '@semmetree/model/rule-patterns';
import { pathHasFacts } from '@semmetree/model/path-facts';
import { boundKindName } from './names.ts';
import type { BoundNaming } from './vocabulary.ts';
import { grammarPackageDir, PACKAGES_DIR, stableGrammars } from '../grammars.ts';
import type { GrammarName } from '@semmetree/model/grammars';
import type { ListDelimiter } from '@semmetree/model/node-model-members';
import type { EnumMember } from '@semmetree/model/node-model-members';
import type { SlotSelector, ModelSlot } from '@semmetree/model/node-model-portable';

export const WILDCARD = '_';

export const isPlaceName = (segment: string): boolean => /^[A-Z][A-Za-z0-9]*$/.test(segment);

export const SUB_GRAMMARS: ReadonlySet<string> = new Set(['macro', 'pattern', 'type']);

export type Anchor = StepAnchor;

export interface Sibling {
	readonly selector: SlotSelector;
	readonly bare: boolean;
}

export type PredicateArgument = { readonly capture: string; readonly site?: CaptureSite | null } | { readonly text: string };

export interface CaptureSite {
	readonly up: number;
	readonly down: readonly SlotSelector[];
}

export interface PredicateFact {
	readonly operator: string;
	readonly capture: string | null;
	readonly arguments: readonly PredicateArgument[];
	readonly subject: CaptureSite | null;
}

export type ChildFact =
	| { readonly subject: CaptureSite; readonly kinds: readonly string[]; readonly captured: boolean }
	| { readonly subject: CaptureSite; readonly text: string }
	| { readonly subject: CaptureSite; readonly token: string }
	| { readonly subject: CaptureSite; readonly present: true }
	| { readonly subject: CaptureSite; readonly absent: true }
	| { readonly subject: CaptureSite; readonly siblings: readonly Sibling[] };
export type MatchRead = { readonly match: LeadMatch } | { readonly refused: string };

export type LeadLeadMatch = { readonly line: number } & MatchRead;

export interface ClaimFact {
	readonly vocab: string;
	readonly named?: string;
	readonly kind: string | null;
	readonly field: string | null;
	readonly predicates: readonly PredicateFact[];
	readonly toplevel: boolean;
	readonly within: readonly string[];
	readonly fieldLiterals: Readonly<Record<string, string>>;
	readonly absent: readonly string[];
	readonly tokens: readonly string[];
	readonly children: readonly ChildFact[];
	readonly line: number;
	readonly modifier?: string;
	readonly template?: TemplateFact;
	readonly match?: LeadMatch;
	readonly value?: boolean | number;
	readonly exact?: true;
	readonly part?: string;
	readonly place?: string;
	readonly token?: string;
}

export const claimTests = (claim: ClaimFact): number =>
	Object.keys(claim.fieldLiterals).length + claim.tokens.length + claim.children.length + claim.predicates.length + claim.within.length;

export interface EmptySlotFact {
	readonly owner: string;
	readonly name: string;
	readonly line: number;
}

export interface UnclaimedFact {
	readonly kind: string;
	readonly reason: string | null;
}

export type SlotFact = SlotRouteFact & { readonly claims?: readonly number[]; readonly leadMatch?: LeadLeadMatch; readonly modifier?: boolean; readonly tested?: true };

type SlotRouteFact =
	| ({ readonly route: 'rename'; readonly owner: string; readonly name: string; readonly token?: string } & SlotSelector)
	| ({ readonly route: 'dropped'; readonly owner: string; readonly token?: string; readonly home?: string } & SlotSelector)
	| {
			readonly route: 'presence';
			readonly owner: string;
			readonly name: string;
			readonly token: string;
			readonly via: readonly SlotSelector[];
			readonly anchor?: Anchor;
	  }
	| {
			readonly route: 'kind';
			readonly owner: string;
			readonly name: string;
			readonly slot: string;
			readonly kind: string;
	  }
	| ({
			readonly route: 'nested';
			readonly owner: string;
			readonly name: string;
			readonly parent: string;
			readonly multiple: boolean;
			readonly via: readonly SlotSelector[];
			readonly holds?: readonly string[];
			readonly follows?: string;
	  } & SlotSelector);

export type NamedSlotFact = Exclude<SlotFact, { readonly route: 'dropped' }>;

export const isNamedSlot = (slot: SlotFact): slot is NamedSlotFact => slot.route !== 'dropped';

export interface ContainerCapture extends SlotSelector {
	readonly name: string;
	readonly token: string | null;
	readonly multiple: boolean;
	readonly tested?: true;
}

export interface PatternOrigin {
	readonly line: number;
	readonly source: string;
}

export interface ContainerFact {
	readonly kind: string;
	readonly element: SlotSelector;
	readonly captures: readonly ContainerCapture[];
	readonly dropped: readonly SlotSelector[];
	readonly reason: string | null;
	readonly pattern: PatternOrigin;
}

export interface TemplateFact {
	readonly vocabs: readonly string[];
	readonly target: string;
	readonly template: string;
	readonly holes: readonly string[];
	readonly match: string;
}

export type PatternReference = { readonly kind: 'node'; readonly name: string; readonly at: number } | { readonly kind: 'field' | 'token'; readonly name: string };

export interface BindingPattern extends PatternOrigin {
	readonly references: readonly PatternReference[];
}

export class BindingsSyntaxError extends Error {
	readonly lines: readonly number[];
	constructor(lines: readonly number[]) {
		super(`bindings.scm does not parse at line ${lines.join(', ')}`);
		this.lines = lines;
	}
}

export interface BindingFacts {
	readonly claims: readonly ClaimFact[];
	readonly slots: readonly SlotFact[];
	readonly containers: readonly ContainerFact[];
	readonly templates: readonly TemplateFact[];
	readonly unclaimed: readonly UnclaimedFact[];
	readonly emptySlots?: readonly EmptySlotFact[];
	readonly modifiersByPath?: ReadonlyMap<string, ReadonlySet<string>>;
}
export interface ModelNode {
	readonly kind: string;
	readonly modelType: string;
	readonly unit: boolean;
	readonly layout: boolean;
	readonly seated: boolean;
	readonly anon: boolean;
	readonly hidden: boolean;
	readonly clone: boolean;
	readonly slots: readonly ModelSlot[];
	readonly subtypes: readonly string[];
	readonly defaultSubtype: string | null;
	readonly elementKinds: readonly string[];
	readonly enumMembers: readonly EnumMember[];
	readonly text: string | null;
	readonly pattern: string | null;
	readonly variantOf: string | null;
	readonly splitFrom: string | null;
	readonly aliasStorage: string | null;
	readonly interiorPart: string | null;
	readonly textLeavesThrough: readonly string[];
	readonly shownAs: readonly string[];
	readonly foldedInto?: string;
	readonly standsBesideSource?: true;
	readonly spells: readonly string[];
	readonly spelledFields?: Readonly<Record<string, string>>;
	readonly list?: ModelList;
	readonly templateLayout?: unknown;
}

export interface ModelList {
	readonly trailing: ListDelimiter;
	readonly separator?: string;
	readonly singleElementNeedsTrailing?: true;
	readonly singleElementNoTrailingKinds?: readonly string[];
}

export const isFixedText = (node: ModelNode | undefined): node is ModelNode & { readonly text: string } =>
	node !== undefined && node.unit && node.text !== null;

const IDENTIFIER = 'identifier';

export const isIdentifierPath = (vocab: string): boolean => vocab === IDENTIFIER || vocab.startsWith(`${IDENTIFIER}.`);

export type SlotModel = ReadonlyMap<string, ModelNode>;

export const KNOWN_PREDICATE_OPERATORS: ReadonlySet<string> = new Set([
	'eq',
	'not-eq',
	'any-eq',
	'any-not-eq',
	'match',
	'not-match',
	'any-match',
	'any-not-match',
	'any-of',
	'not-any-of',
	'kind-eq',
	'not-kind-eq'
]);

export const KIND_PREDICATE_OPERATORS: ReadonlySet<string> = new Set(['kind-eq', 'not-kind-eq']);

export const BINDINGS_FILE = 'bindings.scm';

export const bindingsPathIn = (packageDir: string): string => join(packageDir, BINDINGS_FILE);

export const bindingsPath = (grammar: GrammarName): string => bindingsPathIn(grammarPackageDir(grammar));

export interface BindingsRoundTrip {
	readonly errors: readonly ErrorRegion[];
	readonly rendered: string;
}

export const bindingGrammars = (): readonly GrammarName[] => stableGrammars().filter((grammar) => existsSync(bindingsPath(grammar)));

const ROOT_PATH = 'file';

export const claimsRoot = ({ claims }: Pick<BindingFacts, 'claims'>): boolean => claims.some(({ vocab }) => vocab === ROOT_PATH);

export const VOCABULARY_DIR = join(PACKAGES_DIR, 'types', 'src', 'vocabulary');

export type RefinementKind = 'predicate' | 'field-literal' | 'token' | 'negated-field' | 'child-pattern';

export interface RefinedClaim extends ClaimFact {
	readonly refines: string | null;
	readonly refinement: RefinementKind | null;
	readonly mountedIn: string | null;
	readonly basePath: string | null;
}

const untested = (claim: ClaimFact): boolean =>
	claim.predicates.length === 0 && Object.keys(claim.fieldLiterals).length === 0 && claim.tokens.length === 0 && claim.absent.length === 0 && claim.children.length === 0;

function refinementKindOf(claim: ClaimFact): RefinementKind {
	if (claim.predicates.length > 0) return 'predicate';
	if (Object.keys(claim.fieldLiterals).length > 0) return 'field-literal';
	if (claim.tokens.length > 0) return 'token';
	if (claim.absent.length > 0) return 'negated-field';
	return 'child-pattern';
}

const LITERAL_OPERATORS: ReadonlySet<string> = new Set(['eq', 'any-of']);

export type LiteralText = Omit<LiteralSplit, 'absent' | 'relax'>;

export function literalClaimOf(claim: ClaimFact): LiteralText | undefined {
	const [predicate, ...more] = claim.predicates;
	if (predicate === undefined || more.length > 0 || !LITERAL_OPERATORS.has(predicate.operator)) return undefined;
	const step = predicate.subject?.up === 0 && predicate.subject.down.length === 1 ? predicate.subject.down[0]! : undefined;
	if (step === undefined || step.field === null || step.kind === null || step.kind === WILDCARD) return undefined;
	const texts = predicate.arguments.flatMap((argument) => ('text' in argument ? [argument.text] : []));
	if (texts.length === 0 || texts.length !== predicate.arguments.length) return undefined;
	const onlyItsLeaf = claim.children.every(
		(child) => 'kinds' in child && child.subject.up === 0 && child.subject.down.length === 1 && child.subject.down[0]!.field === step.field && child.kinds.every((kind) => kind === step.kind)
	);
	if (!onlyItsLeaf || claim.tokens.length > 0 || Object.keys(claim.fieldLiterals).length > 0) return undefined;
	return { field: step.field, leaf: step.kind, texts };
}

export function refineClaims(
	claims: readonly ClaimFact[],
	formsOf: (kind: string) => readonly string[],
	mountHoldersOf: (kind: string) => readonly string[],
	namespaces: ReadonlySet<string>
): RefinedClaim[] {
	return claims.map((claim) => {
		const unrefined = { ...claim, refines: null, refinement: null, mountedIn: null, basePath: null };
		const kind = claim.kind;
		if (kind === null || kind === WILDCARD) return unrefined;
		const placement = claim.within.join('/');
		const holders = [...new Set(mountHoldersOf(kind))];
		const holderOf = (p: ClaimFact): string | undefined => {
			if (p.kind === null || p.kind === WILDCARD) return undefined;
			if (formsOf(p.kind).includes(kind)) return kind;
			const [holder, other] = holders.filter((at) => formsOf(p.kind!).includes(at));
			if (other !== undefined) throw new Error(`bindings: ${kind} is mounted by ${holder} and ${other}, both forms of ${p.kind}, so ${claim.vocab} reaches ${p.vocab} through two holders`);
			return holder;
		};
		const deepestBy = new Map<string, ClaimFact>();
		for (const p of claims) {
			const holder = holderOf(p);
			if (holder === undefined || p.within.join('/') !== placement || !claim.vocab.startsWith(`${p.vocab}.`)) continue;
			const deepest = deepestBy.get(holder);
			if (deepest === undefined || p.vocab.length > deepest.vocab.length) deepestBy.set(holder, p);
		}
		const parents = [...deepestBy];
		const [first, rival] = parents.filter(([, p], i) => parents.findIndex(([, q]) => q.vocab === p.vocab) === i);
		if (first !== undefined && rival !== undefined)
			throw new Error(
				`bindings: ${kind} is mounted by ${first[0]} and ${rival[0]}, and its claim ${claim.vocab} refines ${first[1].vocab} through one and ${rival[1].vocab} through the other`
			);
		const refinement = refinementKindOf(claim);
		if (first !== undefined) {
			const [holder, parent] = first;
			if (holder !== kind) return { ...claim, refines: parent.vocab, refinement: refinement === 'child-pattern' ? null : refinement, mountedIn: holder, basePath: null };
			return { ...claim, refines: parent.vocab, refinement: parent.kind !== kind && untested(claim) ? null : refinement, mountedIn: null, basePath: null };
		}
		const basePath = untested(claim) ? null : basePathOf(claim, claims, namespaces);
		return refinement === 'child-pattern' ? { ...unrefined, basePath } : { ...claim, refines: null, refinement, mountedIn: null, basePath };
	});
}

function basePathOf(claim: ClaimFact, claims: readonly ClaimFact[], namespaces: ReadonlySet<string>): string | null {
	const placement = claim.within.join('/');
	const below = (path: string, under: string): boolean => path !== under && pathHasFacts(namespaces, under, path);
	const bases = claims.filter(
		(base) => base !== claim && base.kind === claim.kind && base.part === undefined && base.within.join('/') === placement && untested(base) && !below(base.vocab, claim.vocab)
	);
	if (bases.some((base) => pathHasFacts(namespaces, base.vocab, claim.vocab))) return null;
	const deepest = [...new Set(bases.filter((base) => !bases.some((other) => below(other.vocab, base.vocab))).map((base) => base.vocab))];
	const [path, other] = deepest;
	if (other !== undefined) throw new Error(`bindings: ${claim.vocab} tests ${claim.kind} outside its base paths ${path} and ${other}, and neither refines the other`);
	return path ?? null;
}

type FieldNameOf = (owner: string, field: string) => string;

const unchangedField: FieldNameOf = (_owner, field) => field;

function bindField(owner: string | null, field: string, fieldNameOf: FieldNameOf): string {
	return owner === null ? field : fieldNameOf(owner, field);
}

function bindSelector<S extends SlotSelector>(
	selector: S,
	rename: (kind: string) => string,
	fieldNameOf: FieldNameOf,
	owner: string | null
): S {
	const { adjacent } = selector;
	return {
		...selector,
		field: selector.field === null ? null : bindField(owner, selector.field, fieldNameOf),
		kind: selector.kind === null ? null : rename(selector.kind),
		after: selector.after === null ? null : bindSelector(selector.after, rename, fieldNameOf, owner),
		...(adjacent === undefined
			? {}
			: {
					adjacent: {
						...(adjacent.previous && { previous: bindSelector(adjacent.previous, rename, fieldNameOf, owner) }),
						...(adjacent.next && { next: bindSelector(adjacent.next, rename, fieldNameOf, owner) })
					}
				})
	};
}

function bindPath(
	path: readonly SlotSelector[],
	owner: string | null,
	rename: (kind: string) => string,
	fieldNameOf: FieldNameOf
): readonly SlotSelector[] {
	let parent = owner;
	return path.map((step) => {
		const bound = bindSelector(step, rename, fieldNameOf, parent);
		parent = step.kind;
		return bound;
	});
}

function bindVia(
	via: readonly SlotSelector[],
	owner: string,
	rename: (kind: string) => string,
	fieldNameOf: FieldNameOf
): readonly SlotSelector[] {
	return bindPath(via.toReversed(), owner, rename, fieldNameOf).toReversed();
}

function siteRootKind(site: CaptureSite, claim: ClaimFact): string | null {
	return site.up === 0 ? claim.kind : (claim.within[site.up - 1] ?? null);
}

function siteTargetKind(site: CaptureSite, claim: ClaimFact): string | null {
	return site.down.length === 0 ? siteRootKind(site, claim) : site.down[site.down.length - 1]!.kind;
}

function bindSite(
	site: CaptureSite,
	claim: ClaimFact,
	rename: (kind: string) => string,
	fieldNameOf: FieldNameOf
): CaptureSite {
	return { ...site, down: bindPath(site.down, siteRootKind(site, claim), rename, fieldNameOf) };
}

function bindSlot(m: SlotFact, rename: (kind: string) => string, fieldNameOf: FieldNameOf): SlotFact {
	if (m.route === 'presence')
		return { ...m, owner: rename(m.owner), via: bindVia(m.via, m.owner, rename, fieldNameOf) };
	if (m.route === 'kind') return { ...m, owner: rename(m.owner), kind: rename(m.kind) };
	if (m.route === 'nested')
		return {
			...bindSelector(m, rename, fieldNameOf, m.parent),
			owner: rename(m.owner),
			parent: rename(m.parent),
			via: bindVia(m.via, m.owner, rename, fieldNameOf)
		};
	return { ...bindSelector(m, rename, fieldNameOf, m.owner), owner: rename(m.owner) };
}

const bindLeadMatch = (
	lead: LeadLeadMatch,
	rename: (kind: string) => string,
	fieldNameOf: FieldNameOf
): LeadLeadMatch => ('match' in lead ? { ...lead, match: bindMatch(lead.match, rename, fieldNameOf) } : lead);

type NameAt = (kind: string, scope: string | undefined, own?: string) => SitedName;

const unsited =
	(rename: (kind: string) => string): NameAt =>
	(kind) => ({ name: rename(kind), scope: kind });

interface SitedPlacement {
	readonly kind: string | null;
	readonly within: readonly string[];
	readonly aliased: boolean;
}

function sitedPlacement(claim: ClaimFact, nameAt: NameAt, naming: BoundNaming): SitedPlacement {
	let scope: string | undefined;
	const within = claim.within
		.toReversed()
		.map((kind) => {
			const at = nameAt(kind, scope);
			scope = at.scope;
			return at.name;
		})
		.toReversed();
	if (claim.kind === null || claim.kind === WILDCARD) return { kind: claim.kind, within, aliased: false };
	const at = nameAt(claim.kind, scope, ownName(claim, naming));
	return { kind: at.name, within, aliased: at.scope !== claim.kind };
}

const ownName = (claim: ClaimFact, naming: BoundNaming): string => boundKindName(claim.vocab, isParserHiddenName(claim.kind!), naming);

export const readsAbove = (claim: ClaimFact): boolean =>
	claim.predicates.some((p) => p.subject !== null && p.subject.up > 0) || claim.children.some((child) => child.subject.up > 0);

const namesItsAlias = (claim: ClaimFact, placed: SitedPlacement, naming: BoundNaming): boolean => placed.aliased && !readsAbove(claim) && placed.kind === ownName(claim, naming);

function bindClaim(claim: ClaimFact, rename: (kind: string) => string, naming: BoundNaming, fieldNameOf: FieldNameOf, nameAt: NameAt): ClaimFact {
	const placed = sitedPlacement(claim, nameAt, naming);
	const unplaced = namesItsAlias(claim, placed, naming);
	return {
		...claim,
		...(claim.match === undefined ? {} : { match: bindMatch(claim.match, rename, fieldNameOf) }),
		kind: placed.kind,
		field: claim.field === null || unplaced ? null : bindField(claim.within[0] ?? null, claim.field, fieldNameOf),
		toplevel: claim.toplevel || unplaced,
		within: unplaced ? [] : placed.within,
		fieldLiterals: Object.fromEntries(
			Object.entries(claim.fieldLiterals).map(([name, value]) => [bindField(claim.kind, name, fieldNameOf), value])
		),
		absent: claim.absent.map((name) => bindField(claim.kind, name, fieldNameOf)),
		predicates: claim.predicates.map((p) => ({
			...p,
			subject: p.subject === null ? null : bindSite(p.subject, claim, rename, fieldNameOf),
			arguments: KIND_PREDICATE_OPERATORS.has(p.operator)
				? p.arguments.map((a) => ('text' in a ? { text: rename(a.text) } : a))
				: p.arguments
		})),
		children: claim.children.map((child) => ({
			...child,
			subject: bindSite(child.subject, claim, rename, fieldNameOf),
			...('kinds' in child ? { kinds: child.kinds.map(rename) } : {}),
			...('siblings' in child
				? {
						siblings: child.siblings.map((sibling) => ({
							...sibling,
							selector: bindSelector(sibling.selector, rename, fieldNameOf, siteTargetKind(child.subject, claim))
						}))
					}
				: {})
		}))
	};
}

export function bindFacts(
	facts: BindingFacts,
	rename: (kind: string) => string,
	naming: BoundNaming,
	fieldNameOf: FieldNameOf = unchangedField,
	nameAt: NameAt = unsited(rename)
): BindingFacts {
	const claims = facts.claims.map((claim) => bindClaim(claim, rename, naming, fieldNameOf, nameAt));
	const ownersOf = (m: SlotFact, owner: string): ReadonlyMap<string, readonly number[]> => {
		const owners = new Map<string, number[]>();
		for (const i of m.claims ?? []) {
			const at = facts.claims[i]?.kind === m.owner ? (claims[i]!.kind ?? owner) : owner;
			owners.set(at, [...(owners.get(at) ?? []), i]);
		}
		return owners;
	};
	return {
		claims,
		slots: facts.slots.flatMap((m): SlotFact[] => {
			const bound = m.leadMatch === undefined ? bindSlot(m, rename, fieldNameOf) : { ...bindSlot(m, rename, fieldNameOf), leadMatch: bindLeadMatch(m.leadMatch, rename, fieldNameOf) };
			const owners = ownersOf(m, bound.owner);
			if (owners.size <= 1 && (owners.size === 0 || owners.has(bound.owner))) return [bound];
			return [...owners].map(([owner, ids]) => ({ ...bound, owner, claims: ids }));
		}),
		containers: facts.containers.map((c) => ({
			...c,
			kind: rename(c.kind),
			element: bindSelector(c.element, rename, fieldNameOf, c.kind),
			captures: c.captures.map((x) => bindSelector(x, rename, fieldNameOf, c.kind)),
			dropped: c.dropped.map((x) => bindSelector(x, rename, fieldNameOf, c.kind))
		})),
		templates: facts.templates,
		unclaimed: facts.unclaimed.map((u) => ({ ...u, kind: rename(u.kind) })),
		...(facts.emptySlots === undefined ? {} : { emptySlots: facts.emptySlots.map((slot) => ({ ...slot, owner: rename(slot.owner) })) })
	};
}
