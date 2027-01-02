import { WILDCARD, isFixedText, literalClaimOf, readsAbove, refineClaims, type RefinedClaim, isIdentifierPath, type Anchor, type BindingFacts, type CaptureSite, type ChildFact, type ClaimFact, type ContainerCapture, type ContainerFact, type SlotFact, type NamedSlotFact, type ModelNode, type PredicateFact, type Sibling, type SlotModel, type TemplateFact, isNamedSlot } from './facts.ts';
import { type ModelSlot, type SlotSelector } from '@semmetree/model/node-model-portable';
import { pathHasFacts } from '@semmetree/model/path-facts';
import { type EnumMember } from '@semmetree/model/node-model-members';
import { Delimiter } from '@semmetree/model/delimiter';
import { boundKindName, camel, snake } from './names.ts';
import { isParserHiddenName } from '@semmetree/model/rule-patterns';
import { leavesOut, takesLists, type BoundNaming, textValued, type Vocabulary } from './vocabulary.ts';
import type { Pin, SlotStep } from '@semmetree/model/node-model-portable';
import { isSymbolLayout } from '../compiler/merge-shape.ts';
import type { ContainerUnwrap, ContainerDataSlot } from '@semmetree/model/node-model-portable';

export interface LayoutSlot {
	readonly kind: string | null;
	readonly slot: string;
}

export interface GrammarInput {
	readonly grammar: string;
	readonly bindings: BindingFacts;
	readonly model: SlotModel;
	readonly textTokens: ReadonlySet<string>;
	readonly layoutSlots: readonly LayoutSlot[];
	readonly vocabulary: Vocabulary;
}

const stepOf = (owner: string, slot: string, anchor: Anchor | null): SlotStep =>
	anchor === null ? { owner, slot } : { owner, slot, anchor };

export type ChildTest =
	| { readonly subject: CaptureSite; readonly kinds: readonly string[] }
	| { readonly subject: CaptureSite; readonly excludes: readonly string[] }
	| { readonly subject: CaptureSite; readonly text: string }
	| { readonly subject: CaptureSite; readonly absent: true }
	| { readonly subject: CaptureSite; readonly exactly: number; readonly held: readonly string[] };

export interface ReadEntry {
	readonly kind: string;
	readonly claimed: string;
	readonly vocab: string;
	readonly claim: ClaimFact;
	readonly index: number;
	readonly refines: readonly string[];
	readonly pins: readonly Pin[];
	readonly absent: readonly string[];
	readonly present: readonly string[];
	readonly children: readonly ChildTest[];
	readonly guards?: ReadGuards;
	readonly stated?: StatedTests;
	readonly template: TemplateFact | undefined;
	readonly slots: readonly SlotRoute[];
	readonly value?: SlotRoute;
	readonly separated?: true;
	readonly spelled?: true;
	readonly decided?: true;
	readonly inherited?: true;
	readonly splitCopy?: string;
	readonly empty?: true;
	readonly emptySlots?: readonly string[];
}

export interface ReadGuards {
	readonly predicates: readonly PredicateFact[];
	readonly children: readonly ChildTest[];
}

export interface StatedTests {
	readonly list: SlotSelector;
	readonly predicates: readonly PredicateFact[];
	readonly children: readonly ChildTest[];
}

export function guardedOf<E extends { readonly claim?: { readonly predicates: readonly PredicateFact[] }; readonly children: readonly ChildTest[]; readonly guards?: ReadGuards }>(entry: E): E {
	const { guards, claim } = entry;
	if (guards === undefined || claim === undefined) return entry;
	return { ...entry, guards: undefined, claim: { ...claim, predicates: [...claim.predicates, ...guards.predicates] }, children: [...entry.children, ...guards.children] };
}

export type SlotRoute = (
	| {
			readonly route: 'slot';
			readonly name: string;
			readonly slot: ModelSlot;
			readonly except?: readonly string[];
			readonly kinds?: readonly string[];
			readonly path: readonly SlotStep[];
	  }
	| { readonly route: 'kind'; readonly name: string; readonly kind: string; readonly path: readonly SlotStep[] | undefined }
	| {
			readonly route: 'presence';
			readonly name: string;
			readonly via: readonly SlotSelector[];
			readonly token: string;
			readonly path: readonly SlotStep[] | undefined;
	  }
	| {
			readonly route: 'nested';
			readonly name: string;
			readonly via: readonly SlotSelector[];
			readonly parent: string;
			readonly selector: SlotSelector;
			readonly kinds?: readonly string[];
			readonly holds?: readonly string[];
			readonly except?: readonly string[];
			readonly slot: ModelSlot | undefined;
			readonly multiple: boolean;
			readonly path: readonly SlotStep[] | undefined;
	  }
	| { readonly route: 'delimiter'; readonly name: string; readonly delimiter: Delimiter; readonly items?: SlotStep; readonly singleElementNoTrailingKinds?: readonly string[]; readonly path: readonly SlotStep[] | undefined }
) & { readonly modifier?: true; readonly spelled?: true; readonly list?: boolean; readonly readsAsList?: true; readonly readOnly?: true };

export const readsList = (route: SlotRoute, slotHoldsList: boolean): boolean => route.list ?? slotHoldsList;

export const exceptOf = (route: SlotRoute): readonly string[] => (route.route === 'slot' || route.route === 'nested' ? (route.except ?? []) : []);

export type SeatedKinds = { readonly only: readonly string[] } | { readonly apart: readonly string[] };

export function seatedKindsOf(route: SlotRoute, items: readonly string[], named = (kind: string): string => kind): SeatedKinds | undefined {
	if (route.route !== 'nested') return undefined;
	if (route.holds !== undefined) return { only: route.holds.map(named) };
	const apart = exceptOf(route).map(named).filter((kind) => !items.includes(kind));
	return apart.length === 0 ? undefined : { apart };
}

export const VALUE = '$value';

export const entryRoutes = (entry: Pick<ReadEntry, 'slots' | 'value'>): readonly SlotRoute[] => (entry.value === undefined ? entry.slots : [...entry.slots, entry.value]);

const declaredArity = ({ vocabulary }: Pick<GrammarInput, 'vocabulary'>, path: string, route: SlotRoute, beside: readonly SlotRoute[] = []): SlotRoute => {
	const declared = vocabulary.slots(path).get(route.name);
	if (declared === undefined) return route;
	if (declared.arity !== 'either') return { ...route, list: declared.arity === 'list' };
	const own = beside.filter((other) => other.name === route.name);
	const listed = own.some((other) => fillBeside(route, other)) || (own.length > 0 && own.every(holdsList));
	return listed ? { ...route, readsAsList: true } : route;
};

const holdsList = (route: SlotRoute): boolean => (route.route === 'nested' ? route.multiple || holdsMany(route.slot) : route.route === 'slot' && holdsMany(route.slot));

const fillBeside = (a: SlotRoute, b: SlotRoute): boolean => {
	const [x, y] = [a.path ?? [], b.path ?? []];
	const at = x.findIndex((step, i) => step.owner !== y[i]?.owner || step.slot !== y[i]?.slot);
	return at >= 0 && y[at] !== undefined && x[at]!.owner === y[at]!.owner;
};

export interface StoppedRead {
	readonly kind: string;
	readonly vocab: string;
	readonly index: number;
}

export interface GrammarRoutes {
	readonly grammar: string;
	readonly readEntries: ReadonlyMap<string, readonly ReadEntry[]>;
	readonly vocabOf: ReadonlyMap<string, string>;
	readonly slots: ReadonlyMap<string, readonly SlotRoute[]>;
	readonly containers: ReadonlyMap<string, ContainerUnwrap>;
	readonly stopped: readonly StoppedRead[];
	readonly unplaced: readonly ClaimFact[];
	readonly claims: readonly RefinedClaim[];
}

export function slotByField(slots: readonly ModelSlot[], field: string): ModelSlot | undefined {
	return slots.find((s) => s.name === field || snake(s.propertyName) === field);
}

const shownKinds = (model: SlotModel, kind: string): readonly string[] => [kind, ...[...model.values()].filter((node) => node.standsBesideSource !== true && node.shownAs.includes(kind)).map((node) => node.kind)];

const showsName = (model: SlotModel, kind: string, name: string): boolean => kind === name || model.get(kind)?.shownAs.includes(name) === true;

const heldForms = (model: SlotModel, kind: string): readonly string[] => shownKinds(model, kind).flatMap((shown) => formsOf(model, shown));

function shownAsKind(model: SlotModel, from: string, kind: string): boolean {
	const node = modelNode(model, from);
	return from === kind || node?.shownAs.includes(kind) === true || (node?.splitFrom != null && shownAsKind(model, node.splitFrom, kind));
}

export function reachedBy(model: SlotModel, from: string, kind: string, seen: Set<string> = new Set<string>()): readonly string[] {
	if (shownAsKind(model, from, kind)) return [from];
	if (seen.has(from)) return [];
	seen.add(from);
	return (modelNode(model, from)?.subtypes ?? []).flatMap((subtype) => reachedBy(model, subtype, kind, seen));
}

export function slotByKind(model: SlotModel, slots: readonly ModelSlot[], kind: string): ModelSlot | undefined {
	return slots.find((s) => s.kinds.includes(kind)) ?? slots.find((s) => s.kinds.some((k) => reachedBy(model, k, kind).length > 0));
}

export const holdsNodes = (slot: ModelSlot): boolean => slot.storage !== 'boolean' && slot.kinds.length > 0;

export function listItems(node: ModelNode | undefined): ModelSlot | undefined {
	const held = node?.slots.filter(holdsNodes) ?? [];
	if (node !== undefined && held.length > 1)
		throw new Error(`bindings: ${node.kind} is a list whose items sit in ${held.length} slots (${held.map((slot) => slot.name).join(', ')}); a list holds its items in one slot`);
	return held.find((slot) => slot.multiple);
}

const separatedBy = (model: SlotModel, kind: string, claim: ClaimFact): boolean => {
	const separator = modelNode(model, kind)?.list?.separator;
	return separator !== undefined && claim.tokens.includes(separator);
};

type SlotRename = Extract<SlotFact, { readonly route: 'rename' }>;
type SlotCapture = Extract<SlotFact, { readonly route: 'rename' | 'dropped' }>;

const namesKind = <S extends SlotSelector>(selector: S): selector is S & { readonly kind: string } => selector.kind !== null && selector.kind !== WILDCARD;

const droppedToken = (capture: SlotCapture): string | undefined => (capture.route === 'dropped' && capture.field === null ? (capture.token ?? undefined) : undefined);

function capturedSlot(model: SlotModel, capture: SlotCapture, form: string): ModelSlot | undefined {
	const slots = shownSlots(model, form);
	const token = droppedToken(capture);
	return token === undefined ? slotFor(model, slots, capture) : slotHoldingText(model, slots, token);
}

export function spelledFieldOf(model: SlotModel, capture: SlotCapture, form: string): string | undefined {
	if (capture.route !== 'rename' || capture.field === null) return undefined;
	const kind = modelNode(model, form)?.spelledFields?.[capture.field];
	return kind !== undefined && (capture.kind === null || capture.kind === WILDCARD || capture.kind === kind) ? kind : undefined;
}

export function spelledMemberText(model: SlotModel, route: SlotRoute): string | undefined {
	return route.route === 'kind' && route.spelled === true && route.modifier !== true ? (modelNode(model, route.kind)?.text ?? undefined) : undefined;
}

export const holdsCapture = (model: SlotModel, capture: SlotCapture): boolean =>
	heldForms(model, capture.owner).some((form) => capturedSlot(model, capture, form) !== undefined || spelledFieldOf(model, capture, form) !== undefined);

function droppedForms(model: SlotModel, fact: SlotCapture, slot: ModelSlot): readonly string[] {
	if (fact.route !== 'dropped' || fact.field === null || !namesKind(fact)) return [];
	const named = concreteKinds(model, [fact.kind]);
	return concreteKinds(model, slot.kinds).every((kind) => named.includes(kind)) ? [] : named;
}

const tokenOf = (selector: SlotSelector | ContainerCapture): string | null => ('token' in selector ? selector.token : null);

function spellsToken(model: SlotModel, form: string, token: string): boolean {
	const node = modelNode(model, form);
	return node !== undefined && (node.spells.includes(token) || slotHoldingText(model, node.slots, token) !== undefined);
}

function holdsSelector(model: SlotModel, kind: string, selector: SlotSelector | ContainerCapture): boolean {
	const forms = heldForms(model, kind);
	const token = tokenOf(selector);
	if (token !== null) return forms.length > 0 && forms.every((form) => spellsToken(model, form, token));
	return forms.some((form) => slotFor(model, modelNode(model, form)?.slots ?? [], selector) !== undefined);
}

const containerSelectors = (container: ContainerFact): readonly (SlotSelector | ContainerCapture)[] => [container.element, ...container.captures, ...container.dropped];

export const holdsContainer = (model: SlotModel, container: ContainerFact): boolean => containerSelectors(container).every((selector) => holdsSelector(model, container.kind, selector));

function selectorText(selector: SlotSelector | ContainerCapture): string {
	const token = tokenOf(selector);
	if (token !== null) return `the token "${token}"`;
	return selector.field !== null ? `the field ${selector.field}` : selector.kind !== null ? `a ${selector.kind} child` : 'a child by position';
}

export function slotFor(model: SlotModel, slots: readonly ModelSlot[], n: SlotSelector): ModelSlot | undefined {
	if (n.field !== null) return slotByField(slots, n.field);
	if (n.kind !== null) return slotByKind(model, slots, n.kind);
	const previous = n.after === null ? undefined : slotFor(model, slots, n.after);
	if (previous?.multiple === true && n.after?.anchor === 'first') return previous;
	return slots.slice(previous === undefined ? 0 : slots.indexOf(previous) + 1).find(holdsNodes);
}

export function slotAnchor(model: SlotModel, holder: string, selector: SlotSelector): Anchor | null {
	const slots = shownSlots(model, holder);
	const own = slotFor(model, slots, selector);
	if (own?.multiple === true && selector.field === null && selector.kind === null && selector.after?.anchor === 'first' && slotFor(model, slots, selector.after) === own) return 'rest';
	const { first, last } = slotEdges(model, holder, selector);
	return first && last ? 'only' : first ? 'first' : last ? 'last' : null;
}

function slotEdges(model: SlotModel, holder: string, selector: SlotSelector): { readonly first: boolean; readonly last: boolean } {
	const slots = shownSlots(model, holder);
	const own = slotFor(model, slots, selector);
	const crosses = (neighbour: SlotSelector | undefined): boolean => neighbour !== undefined && slotFor(model, slots, neighbour) !== own;
	return {
		first: selector.anchor === 'first' || selector.anchor === 'only' || crosses(selector.adjacent?.previous),
		last: selector.anchor === 'last' || selector.anchor === 'only' || crosses(selector.adjacent?.next)
	};
}

const VALUE_NAMESPACE = 'literal';

export function valueTokensOf(routes: GrammarRoutes, fixedText: { has(kind: string): boolean }): ReadonlySet<string> {
	return new Set(
		[...routes.readEntries].flatMap(([kind, entries]) =>
			fixedText.has(kind) && entries.length > 0 && entries.every((entry) => entry.vocab.split('.')[0] === VALUE_NAMESPACE) ? [kind] : []
		)
	);
}

export function partsOf(routes: GrammarRoutes): ReadonlyMap<string, string> {
	return new Map([...routes.readEntries].flatMap(([kind, entries]) => entries.flatMap(({ claim }) => (claim.part === undefined ? [] : [[kind, claim.part] as const]))));
}

const shownNodes = new WeakMap<SlotModel, ReadonlyMap<string, readonly ModelNode[]>>();

function nodesShownAs(model: SlotModel, kind: string): readonly ModelNode[] {
	const known = shownNodes.get(model);
	if (known !== undefined) return known.get(kind) ?? [];
	const byName = Map.groupBy([...model.values()].flatMap((node) => node.shownAs.map((name) => ({ name, node }))), ({ name }) => name);
	shownNodes.set(model, new Map([...byName].map(([name, shown]) => [name, shown.map(({ node }) => node)])));
	return nodesShownAs(model, kind);
}

export function modelNode(model: SlotModel, kind: string): ModelNode | undefined {
	const own = model.get(kind);
	if (own !== undefined) return own;
	const shown = nodesShownAs(model, kind);
	const [node, ...others] = shown.filter(({ foldedInto }) => !shown.some((into) => into.kind === foldedInto));
	return others.length === 0 ? node : undefined;
}

function shownNameOnly(model: SlotModel, kind: string): boolean {
	return !model.has(kind) && nodesShownAs(model, kind).length > 0;
}

export function aliasContentSlot(node: ModelNode | undefined): ModelSlot | undefined {
	const [content, ...rest] = node?.modelType === 'supertypeEnvelope' ? node.slots : [];
	return rest.length === 0 ? content : undefined;
}

export interface EnvelopeStorage {
	readonly content: ModelSlot;
	readonly storage: ModelNode;
}

export function envelopeStorage(model: SlotModel, kind: string): EnvelopeStorage | undefined {
	const content = aliasContentSlot(modelNode(model, kind));
	const [stored, ...others] = content?.kinds ?? [];
	const storage = stored === undefined || others.length > 0 ? undefined : modelNode(model, stored);
	return content !== undefined && storage !== undefined && storage.slots.length > 0 ? { content, storage } : undefined;
}

export const shownSlots = (model: SlotModel, kind: string): readonly ModelSlot[] =>
	envelopeStorage(model, kind)?.storage.slots ?? modelNode(model, kind)?.slots ?? [];

export interface HeldStep {
	readonly holder: string;
	readonly slot: ModelSlot;
}

function heldBy(model: SlotModel, holder: string, find: (slots: readonly ModelSlot[]) => ModelSlot | undefined): readonly HeldStep[] | undefined {
	const envelope = envelopeStorage(model, holder);
	const slot = find(shownSlots(model, holder));
	if (slot === undefined) return undefined;
	return envelope === undefined ? [{ holder, slot }] : [{ holder, slot: envelope.content }, { holder: envelope.storage.kind, slot }];
}

export const heldSteps = (model: SlotModel, holder: string, selector: SlotSelector): readonly HeldStep[] | undefined =>
	heldBy(model, holder, (slots) => slotFor(model, slots, selector));

export interface HeldDown {
	readonly held: readonly (readonly HeldStep[])[];
	readonly kind: string | undefined;
}

export function heldStepsDown(model: SlotModel, holder: string | undefined, down: readonly SlotSelector[]): HeldDown | string {
	const held: (readonly HeldStep[])[] = [];
	for (const selector of down) {
		if (holder === undefined || holder === WILDCARD) return 'its capture sits under a wildcard';
		const steps = heldSteps(model, holder, selector);
		if (steps === undefined) return `no slot of ${holder} holds ${JSON.stringify(selector)}`;
		held.push(steps);
		holder = selector.kind ?? undefined;
	}
	return { held, kind: holder };
}

export const heldPath = (held: readonly HeldStep[], anchor: Anchor | null): SlotStep[] =>
	held.map((step, i) => stepOf(step.holder, step.slot.name, i === held.length - 1 ? anchor : null));

export type SlotNames = ReadonlyMap<string, string | null>;

const shownSlotName = (name: string | null | undefined, propertyName: string): string => camel(name ?? propertyName);

export function slotNameOf(renames: SlotNames, slotName: string, propertyName: string): string {
	return shownSlotName(renames.get(slotName), propertyName);
}

export function isLayout(input: GrammarInput, owner: string, slot: ModelSlot): boolean {
	return (
		input.layoutSlots.some((l) => (l.kind === null || l.kind === owner) && l.slot === slot.name) ||
		(slot.kinds.length > 0 && slot.terminals.length === 0 && slot.kinds.every((k) => modelNode(input.model, k)?.layout === true)) ||
		(slot.kinds.length > 0 &&
			slot.terminals.length === 0 &&
			slot.kinds.every((k) => input.bindings.unclaimed.some((u) => u.kind === k)))
	);
}

const TRANSPARENT_MODEL_TYPES: ReadonlySet<string> = new Set(['envelope', 'supertypeEnvelope', 'polymorph']);

export function layoutDefaultsOf(input: GrammarInput, readEntries: ReadonlyMap<string, readonly ReadEntry[]>): ReadonlyMap<string, string> {
	const readsAs = (kind: string): string | undefined => {
		if (readEntries.has(kind)) return kind;
		const node = modelNode(input.model, kind);
		const unwrap = node === undefined ? undefined : containerOf(input, node);
		return unwrap === undefined || unwrap.list || unwrap.kinds.length !== 1 ? undefined : readsAs(unwrap.kinds[0]!);
	};
	return new Map(
		[...input.model.values()].flatMap((node): (readonly [string, string])[] => {
			if (!node.seated || node.variantOf === null || readEntries.has(node.kind) || !holdsLayoutAlone(input, node.kind)) return [];
			const fallback = modelNode(input.model, node.variantOf)?.defaultSubtype;
			const target = fallback == null || fallback === node.kind ? undefined : readsAs(fallback);
			return target === undefined ? [] : [[node.kind, target]];
		})
	);
}

const untested = (entry: ReadEntry): boolean =>
	entry.pins.length === 0 && entry.present.length === 0 && entry.children.length === 0 && entry.claim.predicates.length === 0 && entry.separated !== true && entry.guards === undefined;

function containerOf(input: GrammarInput, node: ModelNode): ContainerUnwrap | undefined {
	const containers = declaredContainersOf(input, node);
	const declared = containers[0];
	if (declared === undefined && node.modelType === 'list') {
		const items = node.slots.find((slot) => slot.multiple);
		return items === undefined ? undefined : { slot: items.name, kinds: node.elementKinds, terminals: [], list: true };
	}
	const content = node.slots.filter((slot) => !isLayout(input, node.kind, slot));
	const element = declared
		? slotFor(input.model, node.slots, declared.element)
		: TRANSPARENT_MODEL_TYPES.has(node.modelType) && content.length === 1
			? content[0]
			: undefined;
	const named = namedElementsOf(containers);
	return element !== undefined && holdsNodes(element)
		? named === undefined
			? { slot: element.name, kinds: element.kinds, terminals: element.terminals, list: element.multiple }
			: { slot: element.name, kinds: named, terminals: [], list: element.multiple, named: true as const }
		: undefined;
}

function elementExclusionsOf(input: GrammarInput, kind: string, claim: ClaimFact): ChildTest[] {
	const node = modelNode(input.model, kind);
	if (node === undefined) return [];
	const unwrap = containerOf(input, node);
	const element = declaredContainersOf(input, node)[0]?.element;
	if (unwrap?.named !== true || element === undefined) return [];
	const tested = claim.children.some((child) => 'subject' in child && child.subject.up === 0 && child.subject.down[0] !== undefined && slotFor(input.model, node.slots, child.subject.down[0])?.name === unwrap.slot);
	return tested ? [] : [{ subject: { up: 0, down: [{ ...element, kind: null }] }, excludes: concreteKinds(input.model, unwrap.kinds) }];
}

function declaredContainersIn(model: SlotModel, declared: readonly ContainerFact[], kind: string): readonly ContainerFact[] {
	const containers = declared.filter((c) => holdsContainer(model, c));
	return [...containers.filter((c) => c.kind === kind), ...containers.filter((c) => c.kind !== kind && formsOf(model, c.kind).includes(kind))];
}

function declaredContainersOf(input: GrammarInput, node: ModelNode): readonly ContainerFact[] {
	return declaredContainersIn(input.model, input.bindings.containers, node.kind);
}

function namedElementsOf(containers: readonly ContainerFact[]): readonly string[] | undefined {
	const named = containers.flatMap(({ element }) => (element.field !== null && element.kind !== null && element.kind !== WILDCARD ? [element.kind] : []));
	return containers.length > 0 && named.length === containers.length ? [...new Set(named)] : undefined;
}

function containerDataSlots(input: GrammarInput, node: ModelNode, vocabOf: ReadonlyMap<string, string>): NonNullable<ContainerUnwrap['slots']> {
	const slots = new Map<string, ContainerDataSlot>();
	for (const container of declaredContainersOf(input, node)) {
		const resolved = containerSlots(input, container, vocabOf);
		if (resolved.targets.length === 0) continue;
		for (const { name, slot, modifier: flag } of resolved.slots) {
			const own = slot === undefined || flag ? undefined : node.slots.find((candidate) => candidate.name === slot.name);
			if (own === undefined || slots.has(name)) continue;
			const list = declaredListAt(input.vocabulary, container.kind, resolved.targets, name);
			slots.set(name, { name, slot: own, ...(list === undefined ? {} : { list }) });
		}
	}
	return [...slots.values()];
}

function narrowedTo(model: SlotModel, node: ModelNode, element: SlotSelector): string | null {
	const { kind } = element;
	const slot = slotFor(model, node.slots, element);
	if (kind === null || kind === WILDCARD || slot === undefined) return null;
	const named = concreteKinds(model, [kind]);
	return concreteKinds(model, slot.kinds).every((held) => named.includes(held)) ? null : kind;
}

function containerFlags(input: GrammarInput, node: ModelNode, vocabOf: ReadonlyMap<string, string>): { readonly flags: readonly string[]; readonly flagged?: readonly string[] } {
	const lines: { readonly flags: readonly string[]; readonly scope: string | null }[] = [];
	for (const container of declaredContainersOf(input, node)) {
		const resolved = containerSlots(input, container, vocabOf);
		if (resolved.targets.length === 0) continue;
		const set = resolved.slots.filter(
			({ capture, slot, modifier: flag }) => flag && (slot === undefined || (slot.required && slot.kinds.length === 0 && slot.terminals.every((terminal) => terminal === capture.token)))
		);
		if (set.length > 0) lines.push({ flags: set.map(({ name }) => name), scope: narrowedTo(input.model, node, container.element) });
	}
	const scopes = lines.map(({ scope }) => scope);
	if (scopes.includes(null) && scopes.some((scope) => scope !== null))
		throw new Error(`bindings: ${node.kind}'s container lines set modifiers both on every element and on ${scopes.filter((scope) => scope !== null).join(', ')} alone; one container's modifiers land on one set of elements`);
	const flags = [...new Set(lines.flatMap((line) => line.flags))];
	const flagged = [...new Set(scopes.filter((scope): scope is string => scope !== null))];
	for (const flag of flags) {
		const on = new Set(lines.filter((line) => line.flags.includes(flag)).map(({ scope }) => scope));
		const missing = flagged.filter((scope) => !on.has(scope));
		if (missing.length > 0)
			throw new Error(`bindings: ${node.kind}'s container lines set ${flag} on ${[...on].join(', ')} but not on ${missing.join(', ')}; one container's modifiers land on one set of elements`);
	}
	return { flags, ...(flagged.length === 0 ? {} : { flagged }) };
}

function declaredListAt(vocabulary: Vocabulary, kind: string, targets: readonly string[], name: string): boolean | undefined {
	const lists = targets.flatMap((target) => {
		const declared = vocabulary.slots(target).get(name);
		return declared === undefined || declared.arity === 'either' ? [] : [{ target, list: declared.arity === 'list' }];
	});
	const listed = lists.filter((at) => at.list);
	if (listed.length > 0 && listed.length < lists.length)
		throw new Error(`bindings: ${kind}'s @${name} is a list at ${listed.map((at) => at.target).join(', ')} and one value at ${lists.filter((at) => !at.list).map((at) => at.target).join(', ')}; one slot has one arity`);
	return lists[0]?.list;
}

const textOfKind = (model: SlotModel, kind: string): string | undefined => {
	const node = modelNode(model, kind);
	return isFixedText(node) ? node.text : undefined;
};

const textsOfKind = (model: SlotModel, kind: string): readonly string[] => {
	const node = modelNode(model, kind);
	return isFixedText(node) ? [node.text] : (node?.enumMembers ?? []).map((member) => member.text);
};

function onlyTextOf(model: SlotModel, kinds: readonly string[]): string | undefined {
	const texts = kinds.map((kind) => textsOfKind(model, kind));
	const [only, ...more] = new Set(texts.flat());
	return kinds.length > 0 && texts.every((own) => own.length > 0) && more.length === 0 ? only : undefined;
}

function fixedValues(model: SlotModel, slot: ModelSlot): readonly string[] | undefined {
	const texts = slot.kinds.map((kind) => textsOfKind(model, kind));
	return texts.every((own) => own.length > 0) ? [...slot.terminals, ...texts.flat()] : undefined;
}

function toldByRead(model: SlotModel, slot: ModelSlot, pinned: ReadonlySet<string>): boolean {
	const values = fixedValues(model, slot);
	if (slot.multiple || values === undefined || values.length === 0) return false;
	return values.every((v) => pinned.has(v)) || (slot.required && values.length === 1);
}

const slotHoldingText = (model: SlotModel, slots: readonly ModelSlot[], text: string): ModelSlot | undefined =>
	slots.find((s) => s.terminals.includes(text) || s.kinds.some((kind) => textOfKind(model, kind) === text));

function pinnedLiterals(model: SlotModel, slots: readonly ModelSlot[], claim: ClaimFact): [string, string][] {
	const literals: [string, string][] = Object.entries(claim.fieldLiterals);
	for (const text of claim.tokens) {
		const pinned = slotHoldingText(model, slots, text);
		if (pinned && !literals.some(([field]) => field === pinned.name)) literals.push([pinned.name, text]);
	}
	return literals;
}

function unheldTokens(model: SlotModel, kind: string, claim: ClaimFact): readonly string[] {
	const slots = shownSlots(model, kind);
	const separator = modelNode(model, kind)?.list?.separator;
	return claim.tokens.filter((text) => text !== separator && slotHoldingText(model, slots, text) === undefined && !textsOfKind(model, kind).includes(text));
}

function pinsOf(model: SlotModel, kind: string, claim: ClaimFact, renames: SlotNames): Pin[] {
	const slots = shownSlots(model, kind);
	const unheld = unheldTokens(model, kind, claim);
	if (unheld.length > 0)
		throw new Error(`bindings: ${kind}'s claim as ${claim.vocab} tests ${unheld.map((text) => `"${text}"`).join(', ')}, which no slot of ${kind} holds and its own text does not spell`);
	return pinnedLiterals(model, slots, claim).map(([field, text]) => {
		const slot = slotByField(slots, field);
		return { name: slotNameOf(renames, slot?.name ?? field, slot?.propertyName ?? field), slot: slot?.name ?? field, text };
	});
}

function absentSlotsOf(model: SlotModel, kind: string, claim: ClaimFact): string[] {
	const slots = shownSlots(model, kind);
	return claim.absent.flatMap((field) => slotByField(slots, field)?.name ?? []);
}

function testsOf(entry: ReadEntry): readonly string[] {
	const { pins, children, claim, separated, stated } = guardedOf(entry);
	const tests = { pins, children, predicates: claim.predicates, tokens: claim.tokens, literals: Object.entries(claim.fieldLiterals), separated: separated === true ? [separated] : [], stated: stated === undefined ? [] : [stated] };
	return Object.entries(tests).flatMap(([name, each]) => each.map((test) => `${name} ${JSON.stringify(test)}`));
}

function presentSlotsOf(entry: ReadEntry, entries: readonly ReadEntry[]): string[] {
	const placement = entry.claim.within.join('/');
	const tests = new Set(testsOf(entry));
	const at = entries.indexOf(entry);
	const negated = entries.flatMap((other, i) => {
		const first = i < at || other.vocab.startsWith(`${entry.vocab}.`);
		if (!first || other === entry || other.claim.toplevel !== entry.claim.toplevel || other.claim.within.join('/') !== placement || !testsOf(other).every((test) => tests.has(test))) return [];
		const lacking = other.absent.filter((slot) => !entry.absent.includes(slot));
		return lacking.length === 1 ? lacking : [];
	});
	return [...new Set(negated)];
}

interface Reached {
	readonly slots: readonly ModelSlot[];
	readonly owners: readonly string[];
	readonly holders: readonly string[];
}

function reachedAt(model: SlotModel, kind: string, site: CaptureSite): Reached | undefined {
	if (site.up !== 0) return undefined;
	let holders: readonly string[] = [kind];
	let owners: readonly string[] = [];
	let slots: ModelSlot[] = [];
	for (const selector of site.down) {
		const held = holders.flatMap((holder) => heldSteps(model, holder, selector)?.slice(-1) ?? []);
		if (held.length < holders.length) return undefined;
		slots = held.map((step) => step.slot);
		owners = held.map((step) => step.holder);
		holders = selector.kind !== null ? matchedKinds(model, [selector.kind]) : concreteKinds(model, slots.flatMap((slot) => slot.kinds));
	}
	return { slots, owners, holders };
}

function countsOne(model: SlotModel, reached: Reached | undefined, site: CaptureSite): boolean {
	const last = site.down.at(-1);
	return last !== undefined && (reached?.owners ?? []).some((owner, i) => reached?.slots[i]?.multiple === true && slotAnchor(model, owner, last) === 'only');
}

function tokenSite(model: SlotModel, kind: string, child: { readonly subject: CaptureSite; readonly token: string }): CaptureSite {
	const holders = reachedAt(model, kind, child.subject)?.holders ?? [];
	const names = new Set(holders.map((holder) => slotHoldingText(model, shownSlots(model, holder), child.token)?.name));
	const [name] = names;
	if (holders.length > 0 && name === undefined && names.size === 1 && holders.every((holder) => textsOfKind(model, holder).includes(child.token))) return child.subject;
	if (holders.length === 0 || names.size > 1 || name === undefined)
		throw new Error(`bindings: ${kind}'s claim tests a token "${child.token}" that no slot of ${holders.join(', ') || 'the node holding it'} holds`);
	return { ...child.subject, down: [...child.subject.down, { field: name, kind: null, after: null, anchor: null }] };
}

const matchedKinds = (model: SlotModel, kinds: readonly string[]): string[] => concreteKinds(model, kinds.flatMap((kind) => shownKinds(model, kind)));

const isAnonymous = (model: SlotModel, kind: string): boolean => modelNode(model, kind)?.anon === true;

function storedKinds(model: SlotModel, slot: ModelSlot): readonly string[] {
	const membersOf = (kind: string): readonly string[] => (isParserHiddenName(kind) ? (modelNode(model, kind)?.enumMembers ?? []) : []).map((member) => member.kind);
	const stored = concreteKinds(model, slot.kinds).flatMap((kind) => (membersOf(kind).length === 0 ? [kind] : membersOf(kind)));
	return [...new Set(stored)].sort();
}

const namedKinds = (model: SlotModel, slot: ModelSlot): string[] => storedKinds(model, slot).filter((kind) => !isAnonymous(model, kind));

const anonymousTokens = (model: SlotModel, slot: ModelSlot): string[] => [
	...slot.terminals,
	...storedKinds(model, slot).flatMap((kind) => (isAnonymous(model, kind) ? [textOfKind(model, kind) ?? kind] : []))
];

function guarantees(model: SlotModel, slot: ModelSlot, child: Exclude<ChildFact, { readonly token: string } | { readonly absent: true } | SiblingsFact>): boolean {
	if (!slot.required || (!('text' in child) && anonymousTokens(model, slot).length > 0)) return false;
	if ('present' in child) return true;
	if ('text' in child) {
		const values = fixedValues(model, slot);
		return values?.length === 1 && values[0] === child.text;
	}
	const kinds = matchedKinds(model, child.kinds);
	return concreteKinds(model, slot.kinds).every((k) => kinds.includes(k));
}

interface SiblingPlaces {
	readonly placed: readonly (Sibling & { readonly slot: ModelSlot; readonly index: number })[];
	readonly skipped: ReadonlySet<ModelSlot>;
}

function siblingPlaces(model: SlotModel, holder: string, siblings: readonly Sibling[]): SiblingPlaces | undefined {
	const slots = shownSlots(model, holder);
	const placed = siblings.flatMap((sibling) => {
		const slot = slotFor(model, slots, sibling.selector);
		return slot === undefined ? [] : [{ ...sibling, slot, index: slots.indexOf(slot) }];
	});
	if (placed.length < siblings.length) return undefined;
	const skipped = new Set<ModelSlot>();
	const skip = (from: number, to: number): void => slots.slice(from, to).filter(holdsNodes).forEach((slot) => skipped.add(slot));
	placed.forEach(({ selector, index }, i) => {
		const previous = placed[i - 1];
		if (selector.anchor === 'first' || selector.anchor === 'only') skip(0, index);
		if (selector.anchor === 'last' || selector.anchor === 'only') skip(index + 1, slots.length);
		if (selector.adjacent?.previous !== undefined && previous !== undefined) skip(previous.index + 1, index);
	});
	return { placed, skipped: new Set([...skipped].filter((slot) => namedKinds(model, slot).length > 0)) };
}

type SiblingsFact = Extract<ChildFact, { readonly siblings: readonly Sibling[] }>;

function siblingTestsAt(model: SlotModel, kind: string, holder: string, fact: SiblingsFact): ChildTest[] | string {
	const places = siblingPlaces(model, holder, fact.siblings);
	if (places === undefined) return [];
	const { placed, skipped } = places;
	const never = (why: string): string => `bindings: ${kind}'s claim never matches: ${why}`;
	const late = placed.findIndex(({ index }, i) => i > 0 && index < placed[i - 1]!.index);
	if (late > 0) return never(`its children come in an order ${holder}'s slots do not (${placed[late - 1]!.slot.name} before ${placed[late]!.slot.name})`);
	const site = (slot: ModelSlot, anchor: Anchor | null): CaptureSite => ({ ...fact.subject, down: [...fact.subject.down, { field: slot.name, kind: null, after: null, anchor }] });
	const tests: ChildTest[] = [];
	for (const slot of skipped) {
		if (slot.required && anonymousTokens(model, slot).length === 0) return never(`${holder}'s required slot ${slot.name} lies between an anchor and its node`);
		tests.push({ subject: site(slot, null), excludes: concreteKinds(model, slot.kinds) });
	}
	for (const slot of new Set(placed.map((p) => p.slot))) {
		const shared = placed.filter((p) => p.slot === slot);
		const [lead, follow] = shared;
		if (lead === undefined || follow === undefined) continue;
		if (!slot.multiple) return never(`${shared.length} of its children sit in ${holder}'s slot ${slot.name}, which holds one node`);
		const held = concreteKinds(model, slot.kinds);
		const bounded = shared.length === 2 && follow.selector.adjacent?.previous !== undefined && slotEdges(model, holder, lead.selector).first && slotEdges(model, holder, follow.selector).last;
		if (bounded) tests.push({ subject: site(slot, null), exactly: shared.length, held });
		if (shared.length === 2 && lead.selector.anchor === 'first' && follow.selector.after?.anchor === 'first') continue;
		const guaranteed = ({ bare, selector: { kind } }: Sibling): boolean => bare && (kind === null || held.every((k) => matchedKinds(model, [kind]).includes(k)));
		if (shared.length > 2 || !shared.every(guaranteed))
			throw new Error(`bindings: ${kind}'s claim tests ${shared.length} nodes of ${holder}'s slot ${slot.name} with their own tests; a read test counts only two nodes the slot guarantees`);
		if (!bounded) tests.push({ subject: site(slot, 'only'), excludes: held });
	}
	return tests;
}

function siblingTests(model: SlotModel, kind: string, fact: SiblingsFact): ChildTest[] | string {
	const tests = (reachedAt(model, kind, fact.subject)?.holders ?? []).map((holder) => siblingTestsAt(model, kind, holder, fact));
	const [first = []] = tests;
	if (tests.some((t) => JSON.stringify(t) !== JSON.stringify(first)))
		throw new Error(`bindings: ${kind}'s claim orders children below a node of several kinds whose slots differ`);
	return first;
}

const reachesThrough = (outer: CaptureSite, inner: CaptureSite): boolean =>
	outer.up === inner.up && outer.down.length > inner.down.length && inner.down.every((step, i) => JSON.stringify(step) === JSON.stringify(outer.down[i]));

function holdsNoSlotFor(model: SlotModel, kind: string, { up, down }: CaptureSite): boolean {
	const holders = reachedAt(model, kind, { up, down: down.slice(0, -1) })?.holders ?? [];
	return holders.length > 0 && holders.every((holder) => heldSteps(model, holder, down.at(-1)!) === undefined);
}

function childTestsOf(model: SlotModel, kind: string, fact: ChildFact, facts: readonly ChildFact[]): ChildTest[] | string {
	if ('siblings' in fact) return siblingTests(model, kind, fact);
	if ('absent' in fact) return holdsNoSlotFor(model, kind, fact.subject) ? [] : [fact];
	const child = 'token' in fact ? { subject: tokenSite(model, kind, fact), text: fact.token } : fact;
	const reached = reachedAt(model, kind, child.subject);
	const slots = reached?.slots ?? [];
	const through = (other: ChildFact): boolean =>
		other !== fact && !('siblings' in other) && (reachesThrough(other.subject, child.subject) || ('token' in other && JSON.stringify(other.subject) === JSON.stringify(child.subject)));
	const counted = countsOne(model, reached, child.subject) && !facts.some(through);
	if (slots.length > 0 && !counted && slots.every((slot) => guarantees(model, slot, child))) return [];
	if ('text' in child) return [child];
	const held = concreteKinds(model, slots.flatMap((slot) => slot.kinds));
	if ('present' in child) {
		const holders = slots.length > 0 ? [] : (reachedAt(model, kind, { ...child.subject, down: child.subject.down.slice(0, -1) })?.holders ?? []);
		if (holders.length > 0) return `bindings: ${kind}'s claim tests a child no slot of ${holders.join(', ')} holds after the ones before it; name its kind or its field`;
		return [{ subject: child.subject, kinds: slots.flatMap((slot) => namedKinds(model, slot)) }];
	}
	if (!child.captured || slots.every((slot) => slot.required)) return [{ subject: child.subject, kinds: concreteKinds(model, child.kinds) }];
	const matched = matchedKinds(model, child.kinds);
	const excludes = held.filter((k) => !matched.includes(k));
	return excludes.length === 0 ? [] : [{ subject: child.subject, excludes }];
}

function childTestsOn(model: SlotModel, kind: string, claim: ClaimFact): readonly ChildTest[] | string {
	const tests: ChildTest[] = [];
	for (const child of claim.children) {
		const own = childTestsOf(model, kind, child, claim.children);
		if (typeof own === 'string') return own;
		tests.push(...own);
	}
	return tests;
}

function meetable<T extends readonly ChildTest[]>(tests: T | string): T {
	if (typeof tests === 'string') throw new Error(tests);
	return tests;
}

const claimChildTests = (model: SlotModel, kind: string, claim: ClaimFact): readonly ChildTest[] => meetable(childTestsOn(model, kind, claim));

function admittedChildTests(input: GrammarInput, kind: string, claim: ClaimFact): ChildTest[] {
	return claimChildTests(input.model, kind, claim).flatMap((test): ChildTest[] => {
		if (!('exactly' in test)) return [test];
		const markers = test.held.filter((held) => input.bindings.unclaimed.some((unclaimed) => unclaimed.kind === held));
		return markers.length === 0 ? [test] : [test, { subject: test.subject, excludes: markers }];
	});
}

const atOrUnder = (path: string, other: string): boolean => path === other || path.startsWith(`${other}.`);

const inheritedClaims = (entry: { readonly vocab: string }, entries: readonly { readonly vocab: string; readonly index: number }[]): ReadonlySet<number> =>
	new Set(entries.filter((other) => atOrUnder(entry.vocab, other.vocab)).map((other) => other.index));

const unconditional = (entry: ReadEntry): boolean =>
	entry.guards === undefined &&
	entry.stated === undefined &&
	entry.claim.toplevel &&
	entry.claim.within.length === 0 &&
	entry.claim.predicates.length === 0 &&
	entry.claim.absent.length === 0 &&
	entry.pins.length === 0 &&
	entry.separated !== true &&
	entry.children.length === 0;

const attaches = (slot: SlotFact, inherited: ReadonlySet<number>): boolean => slot.claims === undefined || slot.claims.some((index) => inherited.has(index));

const afterFirst = (slot: SlotFact): slot is Extract<SlotFact, { readonly route: 'nested' }> => slot.route === 'nested' && slot.after?.anchor === 'first';

function firstItemRoutesFor(facts: readonly SlotFact[], entries: readonly ReadEntry[], entry: ReadEntry): (slot: SlotFact) => boolean {
	const inherited = inheritedClaims(entry, entries);
	const rest = new Set(facts.flatMap((slot) => (afterFirst(slot) && attaches(slot, inherited) ? [slot.name] : [])));
	const competes = (slot: SlotFact): boolean => slot.route !== 'dropped' && !afterFirst(slot) && rest.has(slot.name);
	const ownHere = (slot: SlotFact): boolean =>
		slot.claims?.some((index) => index === entry.index || entries.some((other) => other.index === index && other.claim.modifier === undefined && other.vocab !== entry.vocab && atOrUnder(entry.vocab, other.vocab))) === true;
	const replaced = new Set(facts.flatMap((slot) => (competes(slot) && slot.route !== 'dropped' && ownHere(slot) ? [slot.name] : [])));
	return (slot) => (afterFirst(slot) ? attaches(slot, inherited) && !replaced.has(slot.name) : !competes(slot) || ownHere(slot));
}

function guardedByBase(input: GrammarInput, kind: string, entries: readonly ReadEntry[]): ReadEntry[] {
	return entries.map((entry) => {
		const inherited = inheritedClaims(entry, entries);
		const routed = firstItemRoutesFor(input.bindings.slots, entries, entry);
		const captured = new Set(input.bindings.slots.flatMap((m) => (m.route !== 'dropped' && m.claims?.includes(entry.index) === true ? [m.name] : [])));
		const bases = input.bindings.slots.flatMap((m) =>
			afterFirst(m) && routed(m) && !captured.has(m.name) && m.claims !== undefined
				? m.claims.flatMap((index) => (inherited.has(index) ? [{ name: m.name, index, depth: input.bindings.claims[index]!.vocab.length }] : []))
				: []
		);
		const nearest = bases.filter((base) => bases.every((other) => other.name !== base.name || other.depth <= base.depth));
		const guards = [...new Set(nearest.map(({ index }) => index))]
			.flatMap((index) => input.bindings.claims[index]?.predicates ?? [])
			.filter((predicate) => predicate.operator === 'eq' && predicate.capture?.startsWith('_') === true && predicate.subject?.down.at(-1)?.anchor === 'first');
		const added = [...new Map(guards.map((predicate) => [JSON.stringify(predicate), predicate])).values()].filter(
			(predicate) => !entry.claim.predicates.some((held) => JSON.stringify(held) === JSON.stringify(predicate))
		);
		if (added.length === 0) return entry;
		const claim = { ...entry.claim, predicates: [...entry.claim.predicates, ...added] };
		const held = new Set(entry.children.map((child) => JSON.stringify(child)));
		return { ...entry, guards: { predicates: added, children: admittedChildTests(input, kind, claim).filter((child) => !held.has(JSON.stringify(child))) } };
	});
}

function statedByItem(model: SlotModel, entry: ReadEntry): ReadEntry {
	const { claim, kind, children } = entry;
	const listOf = (subject: CaptureSite | null): string | undefined => {
		const [first] = subject?.up === 0 ? subject.down : [];
		const held = first === undefined ? undefined : heldSteps(model, kind, first);
		return first !== undefined && held?.length === 1 && held[0]!.slot.multiple && slotAnchor(model, kind, first) === null ? JSON.stringify(first) : undefined;
	};
	const comparing = claim.within.length > 0 ? undefined : claim.predicates.find(({ subject }) => listOf(subject) !== undefined && subject!.down.length > 1);
	const stating = comparing === undefined ? undefined : listOf(comparing.subject);
	const [[apart, tests] = [undefined, []]] = [...Map.groupBy([...claim.predicates, ...children], ({ subject }) => listOf(subject))].filter(([list, held]) => list !== undefined && list !== stating && held.length > 1);
	if (apart !== undefined)
		throw new Error(`bindings: ${claim.vocab}'s claim on ${kind} has ${tests.length} tests on one item of its list (${apart}) and compares no text inside it; a read test would find them on different items`);
	if (comparing === undefined) return entry;
	const { true: predicates = [], false: others = [] } = Object.groupBy(claim.predicates, ({ subject }) => `${listOf(subject) === stating}`);
	return { ...entry, claim: { ...claim, predicates: others }, children: children.filter(({ subject }) => listOf(subject) !== stating), stated: { list: comparing.subject!.down[0]!, predicates, children: children.filter(({ subject }) => listOf(subject) === stating) } };
}

type Declares = (path: string, slot: string) => boolean;

const names = (slot: SlotFact, entry: { readonly vocab: string }, inherited: ReadonlySet<number>, declares: Declares): boolean =>
	attaches(slot, inherited) || (slot.route === 'rename' && declares(entry.vocab, slot.name));

export const namesEvery = (slot: SlotFact, entries: readonly { readonly vocab: string; readonly index: number }[], declares: Declares): boolean =>
	entries.every((entry) => names(slot, entry, inheritedClaims(entry, entries), declares));

const declaredBy =
	(vocabulary: Vocabulary): Declares =>
	(path, slot) =>
		vocabulary.kinds.has(path) && vocabulary.slots(path).has(slot);

const testCount = (entry: ReadEntry): number => claimTests(guardedOf(entry).claim) + (entry.stated?.predicates.length ?? 0);

const claimTests = (claim: ClaimFact): number =>
	Object.keys(claim.fieldLiterals).length + claim.tokens.length + claim.children.length + claim.predicates.length + claim.within.length;

const specificity = (entry: ReadEntry): number => {
	if (entry.stated !== undefined) return 0;
	const placed = entry.claim.within.length > 0;
	const predicated = guardedOf(entry).claim.predicates.length > 0;
	const literal = entry.pins.length > 0 || entry.claim.tokens.length > 0 || entry.children.length > 0;
	return placed && predicated ? 0 : predicated ? 1 : placed ? 2 : literal ? 3 : 4;
};

const PREDICATED = 2;

export function heldInto(model: SlotModel, at: string, step: SlotSelector): { readonly held: readonly HeldStep[]; readonly next: readonly ModelNode[] } | undefined {
	const held = heldSteps(model, at, step);
	const last = held?.at(-1);
	const named = step.kind;
	if (held === undefined || last === undefined || named === null) return undefined;
	const reached = [...new Set(last.slot.kinds.flatMap((k) => reachedBy(model, k, named)))];
	const next = reached.flatMap((kind) => modelNode(model, kind) ?? []);
	return next.length === 0 ? undefined : { held, next };
}

function stepInto(model: SlotModel, at: string, step: SlotSelector): { readonly steps: readonly SlotStep[]; readonly next: readonly ModelNode[] } | undefined {
	const into = heldInto(model, at, step);
	const last = into?.held.at(-1);
	if (into === undefined || last === undefined) return undefined;
	const anchor = slotAnchor(model, last.holder, step);
	return last.slot.multiple && anchor === null ? undefined : { steps: heldPath(into.held, anchor), next: into.next };
}

interface Chain {
	readonly steps: readonly SlotStep[];
	readonly at: ModelNode;
}

function viaPath(model: SlotModel, owner: string, via: readonly SlotSelector[]): readonly Chain[] {
	const start = modelNode(model, owner);
	return via.toReversed().reduce<readonly Chain[]>(
		(chains, step) =>
			chains.flatMap(({ steps, at }) => {
				const into = stepInto(model, at.kind, step);
				return into === undefined ? [] : into.next.map((next) => ({ steps: [...steps, ...into.steps], at: next }));
			}),
		start === undefined ? [] : [{ steps: [], at: start }]
	);
}

function heldElements(input: GrammarInput, slot: ModelSlot): readonly string[] {
	return slot.kinds.flatMap((kind) => {
		const node = modelNode(input.model, kind);
		const unwrap = node === undefined ? undefined : containerOf(input, node);
		return unwrap?.list ? unwrap.kinds : slot.multiple ? [kind] : [];
	});
}

function listFormItems(input: GrammarInput, node: ModelNode, slotNamesOf: (kind: string) => SlotNames): SlotRoute[] {
	const owner = node.variantOf;
	const items = listItems(node);
	if (items === undefined) return [];
	const own: SlotRoute[] = [{ route: 'slot', name: slotNameOf(slotNamesOf(node.kind), items.name, items.propertyName), slot: items, path: [{ owner: node.kind, slot: items.name }] }];
	if (owner === null || !formsOf(input.model, owner).includes(node.kind)) return own;
	for (const sibling of formsOf(input.model, owner)) {
		const at = modelNode(input.model, sibling);
		if (at === undefined || at.modelType === 'list') continue;
		const holder = at.slots.find((slot) => {
			const held = heldElements(input, slot);
			return held.length > 0 && node.elementKinds.every((kind) => held.includes(kind));
		});
		if (holder !== undefined)
			return [{ route: 'slot', name: slotNameOf(slotNamesOf(sibling), holder.name, holder.propertyName), slot: items, path: [{ owner: node.kind, slot: items.name }] }];
	}
	return own;
}

function interiorPartOf(model: SlotModel, slot: ModelSlot, claimed: (kind: string) => boolean): { readonly slot: ModelSlot; readonly step: SlotStep } | undefined {
	const [held, ...more] = slot.terminals.length === 0 ? concreteKinds(model, slot.kinds) : [];
	const node = held === undefined || more.length > 0 || claimed(held) ? undefined : modelNode(model, held);
	const part = node?.slots.find((inner) => inner.name === node.interiorPart);
	return node === undefined || part === undefined ? undefined : { slot: part, step: stepOf(node.kind, part.name, null) };
}

const holdsOnlyText = (slot: ModelSlot): boolean => slot.storage !== 'boolean' && slot.kinds.length === 0 && slot.terminals.length === 0;

type DeepSlot = Extract<SlotFact, { readonly route: 'presence' | 'nested' }>;

const isDeep = (slot: SlotFact): slot is DeepSlot => slot.route === 'presence' || slot.route === 'nested';

const isListDelimiter = (model: SlotModel, slot: SlotFact, kind: string): slot is Extract<DeepSlot, { readonly route: 'presence' }> =>
	slot.route === 'presence' && slot.anchor !== undefined && reachedBy(model, kind, slot.owner).length > 0;

function enumWordRoutes(model: SlotModel, kind: string, { modifier, name, token, via: [word, ...outer] }: Extract<DeepSlot, { readonly route: 'presence' }>): readonly SlotRoute[] {
	if (modifier !== true || word === undefined) return [];
	return viaPath(model, kind, outer).flatMap(({ steps, at }) => {
		const { held = [], next = [] } = heldInto(model, at.kind, word) ?? {};
		return next.flatMap(({ enumMembers }) => {
			const member = enumMembers.find(({ text }) => text === token);
			return member === undefined ? [] : [{ route: 'kind' as const, name: camel(name), kind: member.kind, path: [...steps, ...heldPath(held, slotAnchor(model, held.at(-1)!.holder, word))], modifier: true as const }];
		});
	});
}

function deepRoutesOf(model: SlotModel, kind: string, slot: DeepSlot): readonly SlotRoute[] {
	const words = slot.route === 'presence' ? enumWordRoutes(model, kind, slot) : [];
	if (words.length > 0) return words;
	const chains = viaPath(model, kind, slot.via);
	const routes = (chains.length === 0 ? [undefined] : chains).map((chain) => deepRouteAt(model, slot, chain));
	const reached = routes.filter((route) => route.path !== undefined);
	return reached.length > 0 ? reached : routes.slice(0, 1);
}

function deepRouteAt(model: SlotModel, fact: DeepSlot, chain: Chain | undefined): SlotRoute {
	if (fact.route === 'presence' && fact.anchor !== undefined) return delimiterRouteOf(fact, chain);
	if (fact.route === 'presence') {
		const held = chain === undefined ? undefined : heldBy(model, chain.at.kind, (slots) => slots.find((s) => s.terminals.includes(fact.token)));
		const spelled = fact.modifier === true && fact.via.length === 0 && chain !== undefined && held === undefined;
		return {
			route: 'presence',
			name: camel(fact.name),
			via: fact.via,
			token: fact.token,
			path: chain && held ? [...chain.steps, ...heldPath(held, null)] : undefined,
			...flagOf(fact),
			...(spelled ? { spelled: true } : {})
		};
	}
	const parent = chain?.at ?? modelNode(model, fact.parent);
	const held = parent === undefined ? undefined : heldSteps(model, parent.kind, fact);
	const last = held?.at(-1);
	const slot = last?.slot;
	return {
		route: 'nested',
		name: camel(fact.name),
		via: fact.via,
		parent: fact.parent,
		selector: slotSelectorOf(fact),
		slot,
		multiple: fact.multiple,
		path: chain && held && last ? [...chain.steps, ...heldPath(held, slotAnchor(model, last.holder, fact))] : undefined,
		...(fact.holds === undefined ? {} : { holds: fact.holds }),
		...flagOf(fact)
	};
}

function delimiterRouteOf(slot: Extract<DeepSlot, { readonly route: 'presence' }>, chain: Chain | undefined): SlotRoute {
	const name = camel(slot.name);
	const list = chain?.at;
	const separated = list?.list?.trailing === 'optional' && list.list.separator === slot.token;
	if (list === undefined || chain === undefined || slot.anchor !== 'last' || !separated)
		throw new Error(`bindings: ${list?.kind ?? slot.owner}'s ${name} anchors the token "${slot.token}"; an anchored token names a list's own optional separator after its last item`);
	const items = list.list?.singleElementNeedsTrailing === true ? listItems(list) : undefined;
	const lone = list.list?.singleElementNoTrailingKinds;
	return {
		route: 'delimiter',
		name,
		delimiter: Delimiter.Trailing,
		path: slot.via.length === 0 ? undefined : chain.steps,
		...(items === undefined ? {} : { items: stepOf(list.kind, items.name, null), ...(lone === undefined ? {} : { singleElementNoTrailingKinds: lone }) }),
		...flagOf(slot)
	};
}

export interface Guaranteed {
	readonly holds: (path: readonly SlotStep[] | undefined) => boolean;
	readonly many: (path: readonly SlotStep[]) => boolean;
	readonly present: (path: readonly SlotStep[]) => readonly string[] | undefined;
	readonly holdsOneOf: (path: readonly SlotStep[], among: (kind: string) => boolean) => boolean;
	readonly pinned: (path: readonly SlotStep[]) => string | undefined;
	readonly absent: (path: readonly SlotStep[]) => boolean;
	readonly told: (path: readonly SlotStep[]) => boolean;
}

export const pathKey = (path: readonly SlotStep[]): string => path.map((step) => `${step.owner} ${step.slot} ${step.anchor ?? ''}`).join(' > ');

export function guaranteedBy(
	model: SlotModel,
	given: {
		readonly kind: string;
		readonly children: readonly ChildTest[];
		readonly pins?: readonly Pin[];
		readonly absent?: readonly string[];
		readonly present?: readonly string[];
		readonly claim?: { readonly predicates: readonly PredicateFact[] };
		readonly guards?: ReadGuards;
	}
): Guaranteed {
	const entry = guardedOf(given);
	const tested = new Map<string, (readonly string[])[]>();
	const many = new Set<string>();
	const absent = new Set<string>();
	const reach = (down: readonly SlotSelector[], holder: string, path: readonly SlotStep[], i: number, visit: (at: readonly SlotStep[], selector: SlotSelector, final: boolean) => void): void => {
		const selector = down[i];
		const held = selector === undefined ? undefined : heldSteps(model, holder, selector);
		const last = held?.at(-1);
		if (selector === undefined || held === undefined || last === undefined) return;
		const at = [...path, ...heldPath(held, slotAnchor(model, last.holder, selector))];
		visit(at, selector, i === down.length - 1);
		for (const next of heldInto(model, holder, selector)?.next ?? []) reach(down, next.kind, at, i + 1, visit);
	};
	for (const child of entry.children)
		if (child.subject.up === 0)
			reach(child.subject.down, entry.kind, [], 0, (at, selector, final) => {
				if ('exactly' in child) {
					if (final && child.exactly > 1) tested.set(pathKey([...at.slice(0, -1), { ...at.at(-1)!, anchor: 'rest' }]), [child.held]);
					return;
				}
				const key = pathKey(at);
				if (final && 'absent' in child) return void absent.add(key);
				if (!('excludes' in child)) (tested.get(key) ?? tested.set(key, []).get(key)!).push(final && 'kinds' in child ? child.kinds : selector.kind === null ? [] : [selector.kind]);
				else if (final) many.add(key);
			});
	const heldSlot = (slot: string): readonly (readonly [string, ModelSlot])[] => {
		const held = heldSteps(model, entry.kind, { field: slot, kind: null, after: null, anchor: null });
		return held === undefined ? [] : [[pathKey(heldPath(held, null)), held.at(-1)!.slot]];
	};
	const spelled = (entry.claim?.predicates ?? []).flatMap((predicate) => {
		const [step, ...deeper] = predicate.subject?.down ?? [];
		const text = comparedText(predicate);
		if (text === undefined || predicate.capture?.startsWith('_') !== true || predicate.subject?.up !== 0 || step === undefined || deeper.length > 0) return [];
		const held = heldSteps(model, entry.kind, step);
		return held === undefined ? [] : [[pathKey(heldPath(held, null)), text] as const];
	});
	const pinned = new Map([...(entry.pins ?? []).flatMap((pin) => heldSlot(pin.slot).map(([key]) => [key, pin.text] as const)), ...spelled]);
	for (const predicate of entry.claim?.predicates ?? []) {
		const text = comparedText(predicate);
		const down = predicate.subject?.down ?? [];
		if (text === undefined || predicate.capture?.startsWith('_') !== true || predicate.subject?.up !== 0 || down.length < 2) continue;
		reach(down, entry.kind, [], 0, (at, _, final) => void (final && pinned.set(pathKey(at), text)));
	}
	for (const [key] of (entry.absent ?? []).flatMap(heldSlot)) absent.add(key);
	for (const [key, slot] of (entry.present ?? []).flatMap(heldSlot)) if (!tested.has(key)) tested.set(key, [slot.kinds]);
	const present = (path: readonly SlotStep[]): readonly string[] | undefined => {
		const kinds = tested.get(pathKey(path));
		return kinds === undefined ? undefined : concreteKinds(model, [...new Set(kinds.flat())]);
	};
	const told = (path: readonly SlotStep[]): boolean => {
		const kinds = present(path);
		if (kinds === undefined || kinds.length !== 1) return false;
		const slots = shownSlots(model, kinds[0]!);
		if (pinned.has(pathKey(path))) return slots.length === 0;
		return slots.length > 0 && slots.every((slot) => {
			const held = heldSteps(model, kinds[0]!, { field: slot.name, kind: null, after: null, anchor: null });
			if (held === undefined || held.slice(0, -1).some((step) => step.slot.multiple)) return false;
			return told([...path, ...heldPath(held, 'only')]) || (!held.at(-1)!.slot.multiple && told([...path, ...heldPath(held, null)]));
		});
	};
	return {
		pinned: (path) => pinned.get(pathKey(path)),
		absent: (path) => absent.has(pathKey(path)),
		holds: (path = []) => path.every((step, i) => step.anchor !== 'only' || tested.has(pathKey(path.slice(0, i + 1)))),
		many: (path) => many.has(pathKey(path)),
		present,
		holdsOneOf: (path, among) => (tested.get(pathKey(path)) ?? []).some((kinds) => kinds.length > 0 && concreteKinds(model, kinds).every(among)),
		told
	};
}

interface SlotShare {
	readonly slot: ModelSlot;
	readonly name: string;
	readonly captures: readonly SlotRename[];
	readonly elsewhere: ReadonlySet<string>;
	readonly terminals: readonly string[];
}

const reachesNoSlot = (kind: string, capture: string, why: string, otherwise = 'capture a grammar slot a route reads'): Error =>
	new Error(`bindings: ${kind}'s capture @${capture} reaches no slot of its path: ${why}; ${otherwise}, or mark it @dropped`);

function slotsOf(
	input: GrammarInput,
	kind: string,
	entries: readonly ReadEntry[],
	entry: ReadEntry,
	slotNamesOf: (kind: string) => SlotNames,
	claimed: (kind: string) => boolean
): SlotRoute[] {
	const guaranteed = guaranteedBy(input.model, entry);
	const inherited = inheritedClaims(entry, entries);
	const node = modelNode(input.model, kind);
	if (node === undefined) return [];
	if (node.modelType === 'list') {
		const delimiters = input.bindings.slots.filter((slot) => isListDelimiter(input.model, slot, kind));
		const items = listItems(node);
		const counted = items !== undefined && entries.some((entry) => entry.separated === true);
		const routes = delimiters
			.flatMap((slot) => deepRoutesOf(input.model, kind, { ...slot, owner: kind }))
			.map((route) => (counted && route.route === 'delimiter' ? { ...route, items: stepOf(kind, items.name, null) } : route));
		const read = [...listFormItems(input, node, slotNamesOf), ...routes.filter((route, i) => routes.findIndex((other) => other.name === route.name) === i)];
		const lost = input.bindings.slots.filter(isNamedSlot).find((slot) => showsName(input.model, kind, slot.owner) && attaches(slot, inherited) && !read.some((route) => route.name === camel(slot.name)));
		if (lost !== undefined) throw reachesNoSlot(kind, lost.name, `${kind} (claimed at bindings.scm line ${entry.claim.line}) is a list, which reads its items and its separator alone`);
		return read;
	}
	const envelope = envelopeStorage(input.model, kind);
	const holder = envelope?.storage.kind ?? kind;
	const claims = envelope?.storage.kind ?? node.aliasStorage ?? kind;
	const slots = envelope?.storage.slots ?? node.slots;
	const through: readonly SlotStep[] = envelope === undefined ? [] : [{ owner: kind, slot: envelope.content.name }];
	const pathTo = (slot: ModelSlot): readonly SlotStep[] => [...through, { owner: holder, slot: slot.name }];
	const kindNames = claims === kind ? slotNamesOf(kind) : new Map([...slotNamesOf(claims), ...slotNamesOf(kind)]);
	const owns = (fact: { readonly owner: string }): boolean => showsName(input.model, kind, fact.owner) || fact.owner === claims;
	const routesHere = (slot: SlotFact): boolean =>
		owns(slot) || (isDeep(slot) && attaches(slot, inherited) && captureReaches(input.model, slot, kind));
	const deepRoutes = (slot: DeepSlot): readonly SlotRoute[] => {
		if (slot.owner === kind) return deepRoutesOf(input.model, kind, slot);
		if (envelope === undefined) return deepRoutesOf(input.model, kind, slot.route === 'nested' && slot.parent === slot.owner ? { ...slot, parent: kind } : slot);
		return deepRoutesOf(input.model, holder, slot).map((route) => (route.path === undefined ? route : { ...route, path: [...through, ...route.path] }));
	};
	const told = new Map<string, Set<string>>();
	const tell = (slot: string, text: string): void => void (told.get(slot) ?? told.set(slot, new Set<string>()).get(slot))?.add(text);
	for (const pin of entries.flatMap((entry) => entry.pins)) tell(pin.slot, pin.text);
	const below = new Map<string, Set<string>>();
	const innerSlot = (at: string, step: SlotSelector): ModelSlot | undefined => slotFor(input.model, shownSlots(input.model, at), step);
	const beneath = new Map<string, Set<string>>();
	for (const child of entries.flatMap((entry) => entry.children)) {
		const [step, inner, third, ...deeper] = child.subject.down;
		const slot = child.subject.up === 0 && step !== undefined && deeper.length === 0 ? slotFor(input.model, slots, step) : undefined;
		if (slot === undefined) continue;
		if (third !== undefined) {
			const at = inner?.kind ?? null;
			const held = at === null ? undefined : innerSlot(at, third);
			if (at === null || held === undefined) continue;
			const key = `${at} ${held.name}`;
			const told = beneath.get(key) ?? beneath.set(key, new Set<string>()).get(key);
			for (const value of 'text' in child ? [child.text] : 'kinds' in child ? concreteKinds(input.model, child.kinds) : []) told?.add(value);
		} else if (inner !== undefined) {
			if (!('kinds' in child)) continue;
			for (const at of slot.kinds) {
				const name = innerSlot(at, inner)?.name;
				if (name === undefined) continue;
				const key = `${slot.name} ${at} ${name}`;
				const told = below.get(key) ?? below.set(key, new Set<string>()).get(key);
				for (const kind of concreteKinds(input.model, child.kinds)) told?.add(kind);
			}
		} else if ('text' in child) tell(slot.name, child.text);
		else if ('kinds' in child) for (const text of child.kinds.flatMap((k) => textOfKind(input.model, k) ?? [])) tell(slot.name, text);
	}
	const hiddenBelow = (slot: ModelSlot): readonly ModelSlot[] | undefined => {
		if (slot.multiple || slot.kinds.length === 0) return undefined;
		const covered = slot.kinds.map((at) =>
			shownSlots(input.model, at).find((inner) => {
				const told = below.get(`${slot.name} ${at} ${inner.name}`);
				return told !== undefined && inner.required && !inner.multiple && concreteKinds(input.model, inner.kinds).every((kind) => told.has(kind));
			})
		);
		return covered.every((inner) => inner !== undefined) ? (covered as ModelSlot[]) : undefined;
	};
	const accounted = (at: string, held: ModelSlot): boolean => {
		const told = beneath.get(`${at} ${held.name}`) ?? new Set<string>();
		const values = fixedValues(input.model, held);
		return (
			isLayout(input, at, held) ||
			slotNamesOf(at).get(held.name) === null ||
			input.bindings.slots.some((m) => routesHere(m) && m.route === 'nested' && m.parent === at && slotFor(input.model, shownSlots(input.model, at), m) === held) ||
			(values !== undefined && values.every((value) => told.has(value))) ||
			concreteKinds(input.model, held.kinds).every((k) => told.has(k))
		);
	};
	const refuseHidden = (slot: ModelSlot, covered: readonly ModelSlot[]): void => {
		for (const at of concreteKinds(input.model, covered.flatMap((inner) => inner.kinds))) {
			const held = modelNode(input.model, at);
			if (isFixedText(held) || (held?.enumMembers.length ?? 0) > 0) continue;
			const open = held === undefined || held.slots.length === 0 ? ['its text'] : shownSlots(input.model, at).filter((s) => !accounted(at, s)).map((s) => s.name);
			if (open.length > 0)
				throw new Error(
					`bindings: ${kind}'s read entries test every kind its ${slot.name} slot's node can hold, so no slot of the path reads it, but ${at} there holds ${open.join(', ')}, which no claim on ${kind} captures or tests; capture it or test it`
				);
		}
	};
	const identifier = entries.some((entry) => isIdentifierPath(entry.vocab));
	const textual = !identifier && textValued(input.vocabulary, entry.vocab);
	const scalarValued = input.vocabulary.kinds.has(entry.vocab) && input.vocabulary.slots(entry.vocab).get(VALUE)?.scalar !== undefined;
	const routed = firstItemRoutesFor(input.bindings.slots, entries, entry);
	const shaping = input.bindings.slots.filter((m) => routesHere(m) && m.route !== 'rename' && m.route !== 'dropped' && routed(m));
	const deep = shaping.filter((m) => attaches(m, inherited));
	const paths = new Map(shaping.flatMap((m) => (isDeep(m) ? [[m, deepRoutes(m)] as const] : [])));
	const counted = new Set([...paths.values()].flat().flatMap((route) => route.path?.filter((step) => step.owner === holder && step.anchor === 'only').map((step) => step.slot) ?? []));
	const modelled = (at: string | null): boolean => at === null || at === WILDCARD || modelNode(input.model, at) !== undefined;
	const unplaced = (route: SlotRoute): boolean => route.route === 'nested' && route.path === undefined && modelled(route.parent) && route.via.every((step) => modelled(step.kind));
	const leftOutOfCopy = (m: DeepSlot, route: SlotRoute): boolean =>
		node.splitFrom !== null && unplaced(route) && formsOf(input.model, m.owner).some((form) => form !== kind && deepRoutesOf(input.model, form, m).some((source) => source.path !== undefined));
	const reached = new Map([...paths].flatMap(([m, routes]) => {
		const held = routes.filter((route) => guaranteed.holds(route.path) && !leftOutOfCopy(m, route));
		return held.length === 0 ? [] : [[m, held] as const];
	}));
	const via = new Set(
		[...reached].flatMap(([m, routes]) => routes.flatMap((route) => (route.path === undefined || route.route === 'kind' ? m.via.flatMap((step) => step.kind ?? []) : [])))
	);
	const entered = new Map<string, Set<string>>();
	for (const route of [...reached.values()].flat())
		(route.path ?? []).forEach((step, i, path) => {
			const next = path[i + 1];
			if ((step.owner === kind || step.owner === holder) && next !== undefined && next.owner !== kind && next.owner !== holder)
				(entered.get(`${step.slot} ${next.owner}`) ?? entered.set(`${step.slot} ${next.owner}`, new Set<string>()).get(`${step.slot} ${next.owner}`)!).add(route.name);
		});
	const captures: readonly SlotRename[] = input.bindings.slots.flatMap((m) =>
		m.route === 'rename' && routed(m) && attaches(m, inherited) && (captureReaches(input.model, m, kind) || (claims !== kind && captureReaches(input.model, m, claims))) ? [m] : []
	);
	const declares = declaredBy(input.vocabulary);
	const named = input.bindings.slots.flatMap((m) =>
		m.route === 'rename' && m.modifier !== true && routed(m) && names(m, entry, inherited, declares) && (captureReaches(input.model, m, kind) || (claims !== kind && captureReaches(input.model, m, claims))) ? [m] : []
	);
	const precedence = (m: SlotFact): number => (!attaches(m, inherited) ? 0 : m.claims === undefined ? 1 : m.claims.includes(entry.index) ? 3 : 2);
	const byPrecedence = [...named].sort((a, b) => precedence(a) - precedence(b));
	const flags = captures.filter((m) => m.modifier === true);
	const spelledFlags: SlotRoute[] = [];
	const flagSlots = new Map(flags.flatMap((m) => {
		const slot = slotFor(input.model, slots, m);
		if (slot === undefined && formsOf(input.model, m.owner).every((form) => slotFor(input.model, modelNode(input.model, form)?.slots ?? [], m) === undefined)) {
			const spelled = m.field === null && modelNode(input.model, m.owner)?.variantOf != null ? spelledFlagRouteOf(m) : undefined;
			if (spelled !== undefined) {
				spelledFlags.push(spelled);
				return [];
			}
			throw new Error(`bindings: ${m.owner}'s modifier @${m.name} captures ${selectorText(m)}, which no form of ${m.owner} holds`);
		}
		return slot === undefined ? [] : [[m, slot] as const];
	}));
	const sharesOf = (slot: ModelSlot): readonly SlotShare[] => {
		const on = (m: SlotRename): boolean => slotFor(input.model, slots, m) === slot;
		const naming = byPrecedence.filter(on);
		const whole = naming.findLast((m) => !namesKind(m));
		const own = whole?.name ?? (kindNames.get(slot.name) === null ? null : (naming.at(-1)?.name ?? kindNames.get(slot.name)));
		const byKind = new Map(
			naming.flatMap((m) => (namesKind(m) && (whole === undefined || precedence(m) >= precedence(whole)) ? concreteKinds(input.model, [m.kind]).map((k) => [k, m.name] as const) : []))
		);
		const nameOf = (k: string): string | null | undefined => byKind.get(k) ?? own;
		const held = concreteKinds(input.model, slot.kinds);
		const tested = slot.multiple ? [] : (guaranteed.present(pathTo(slot)) ?? []);
		const possible = tested.length === 0 ? held : held.filter((k) => tested.includes(k));
		const others = [...new Set(possible.flatMap((k) => byKind.get(k) ?? []))].filter((name) => name !== own);
		const captured = captures.filter(on);
		const share = (name: string | undefined, captures: readonly SlotRename[], terminals: readonly string[]): SlotShare => ({
			slot,
			name: shownSlotName(name, slot.propertyName),
			captures,
			elsewhere: new Set(possible.every((k) => nameOf(k) === name) ? [] : held.filter((k) => nameOf(k) !== name)),
			terminals
		});
		const routesOwn = own !== null && (own !== undefined || ![...flagSlots.values()].includes(slot)) && (others.length === 0 || tested.length === 0 || possible.some((k) => nameOf(k) === own));
		return [
			...(routesOwn ? [share(own, captured.filter((m) => m.modifier === true || !others.includes(m.name)), slot.terminals)] : []),
			...others.map((name) => share(name, captured.filter((m) => m.modifier !== true && m.name === name), []))
		];
	};
	const unrouted = ({ slot, captures }: SlotShare, why: string, [capture] = captures): void => {
		if (capture !== undefined) throw reachesNoSlot(kind, capture.name, `its ${slot.name} slot ${why}`);
	};
	const routes: SlotRoute[] = [];
	const namedKinds = new Map<SlotRoute, readonly string[]>();
	for (const share of slots.flatMap(sharesOf)) {
		const { slot, name: named } = share;
		if (guaranteed.absent(pathTo(slot))) continue;
		if (isLayout(input, holder, slot)) {
			unrouted(share, 'is layout');
			continue;
		}
		if (scalarValued && (slot.valueSource === true || slot.registered === true)) {
			unrouted(share, 'is an option, or a slot the scalar its $value holds is written from');
			continue;
		}
		if (identifier && holdsOnlyText(slot)) {
			unrouted(share, 'holds only text on a kind read as an identifier');
			continue;
		}
		if (counted.has(slot.name) && !guaranteed.many([...through, { owner: holder, slot: slot.name, anchor: 'only' }])) {
			unrouted(share, 'is counted by a slot anchored as its only node');
			continue;
		}
		const kept = keptKinds(input.model, slot, share.captures);
		const gone = new Set([...share.elsewhere, ...input.bindings.slots.flatMap((m) => (m.route === 'dropped' && owns(m) && slotFor(input.model, slots, m) === slot ? droppedForms(input.model, m, slot) : []))]);
		const whole = new Set(share.captures.flatMap((m) => (m.modifier !== true && m.kind !== null ? [m.kind] : [])));
		const barred = barredKinds(input.model, slots, entry.claim, slot);
		const taken = (k: string): boolean => gone.has(k) || barred.has(k) || (!whole.has(k) && (via.has(k) || entered.has(`${slot.name} ${k}`)));
		const form = (k: string): boolean => gone.has(k) || entered.get(`${slot.name} ${k}`)?.has(named) === true;
		const below = concreteKinds(input.model, slot.kinds).some((k) => form(k) && !slot.kinds.includes(k));
		const keptBelow = new Set(concreteKinds(input.model, [...kept]));
		const out = (k: string): boolean => form(k) || !keptBelow.has(k);
		const opened = (kinds: readonly string[]): readonly string[] =>
			kinds.flatMap((k) => {
				const under = concreteKinds(input.model, [k]);
				const subtypes = modelNode(input.model, k)?.subtypes ?? [];
				return subtypes.length > 0 && under.some(out) && !under.every(out) ? opened(subtypes) : [k];
			});
		const only = share.captures.length > 0 || slot.multiple ? [] : (guaranteed.present(pathTo(slot)) ?? []);
		if (only.length > 0 && only.every((k) => entered.has(`${slot.name} ${k}`))) continue;
		const arms = below ? [...new Set(opened(slot.kinds))] : slot.kinds;
		const except = below
			? arms.filter((k) => (slot.kinds.includes(k) && taken(k)) || concreteKinds(input.model, [k]).every(out))
			: arms.filter((k) => taken(k) || !kept.has(k));
		if (except.length > 0 && except.length === arms.length) {
			if (!except.some((k) => entered.get(`${slot.name} ${k}`)?.has(named) === true)) unrouted(share, 'is the path of a deeper slot');
			continue;
		}
		const read = except.length === 0 ? slot : { ...slot, kinds: arms.filter((k) => !except.includes(k)), terminals: share.terminals };
		const rest = except.every((k) => barred.has(k)) ? read : { ...read, required: false };
		const captured = share.captures.length > 0;
		const present = concreteKinds(input.model, rest.kinds).filter((k) => guaranteed.present(pathTo(slot))?.includes(k) === true);
		const pin = guaranteed.pinned(pathTo(slot));
		const narrowed =
			present.length > 0
				? { ...rest, required: true, terminals: [], kinds: present }
				: pin !== undefined
					? { ...rest, required: true, terminals: rest.terminals.filter((t) => t === pin), kinds: concreteKinds(input.model, rest.kinds).filter((k) => textOfKind(input.model, k) === pin) }
					: undefined;
		const name = textual && (!captured || !input.vocabulary.slots(entry.vocab).has(named)) ? VALUE : named;
		const flag = entries.some((entry) => input.bindings.modifiersByPath?.get(entry.vocab)?.has(name) === true) ? { modifier: true as const } : {};
		if (captured && flag.modifier !== true && !slot.multiple && (pin ?? onlyTextOf(input.model, guaranteed.present(pathTo(slot)) ?? [])) !== undefined) {
			unrouted(share, 'is pinned to one fixed text by the same claim', share.captures.filter((m) => m.claims?.includes(entry.index) === true));
			continue;
		}
		if (!captured && pin !== undefined && !slot.multiple && narrowed !== undefined && narrowed.kinds.length === 0 && narrowed.terminals.length === 0) continue;
		const tested = captured ? rest : (narrowed ?? rest);
		if (!captured && guaranteed.told(pathTo(slot))) continue;
		if (toldByRead(input.model, tested, told.get(slot.name) ?? new Set<string>())) {
			unrouted(share, 'is told by the read');
			continue;
		}
		const hidden = captured ? undefined : hiddenBelow(slot);
		if (hidden !== undefined) {
			refuseHidden(slot, hidden);
			continue;
		}
		const path = pathTo(slot);
		const pinnedHere = (other: ReadEntry): readonly string[] => concreteKinds(input.model, guaranteedBy(input.model, other).present(pathTo(slot)) ?? []);
		const tellsKind = captured && present.length === 1 && entries.every((other) => other.vocab !== entry.vocab || pinnedHere(other).join() === present[0]);
		const part = tellsKind ? interiorPartOf(input.model, { ...read, kinds: present }, () => false) : interiorPartOf(input.model, read, claimed);
		if (part !== undefined) {
			routes.push({ route: 'slot', name, slot: part.slot, path: [...path, part.step], ...flag });
			continue;
		}
		const route: SlotRoute = except.length === 0 ? { route: 'slot', name, slot, path, ...flag } : { route: 'slot', name, slot: read, except, path, ...flag };
		routes.push(route);
		const landed = concreteKinds(input.model, read.kinds);
		const shown = share.captures.flatMap((m) => (m.modifier !== true && namesKind(m) ? shownKinds(input.model, m.kind) : []));
		const kinds = [...new Set(concreteKinds(input.model, shown))].filter((k) => landed.includes(k));
		if (kinds.length > 0) namedKinds.set(route, kinds);
	}
	for (const [fact, slot] of flagSlots) routes.push(flagRouteOf(kind, fact, slot, pathTo(slot)));
	routes.push(...spelledFlags);
	for (const m of captures) {
		const spelled = m.modifier === true || !declares(entry.vocab, m.name) ? undefined : spelledFieldOf(input.model, m, kind);
		if (spelled === undefined) continue;
		if (!isFixedText(modelNode(input.model, spelled))) throw new Error(`bindings: ${kind}'s @${m.name} captures its ${m.field} field, which its form spells as ${spelled}, a kind with no one text`);
		routes.push({ route: 'kind', name: camel(m.name), kind: spelled, path: undefined, spelled: true });
	}
	const ownPaths = [...reached].flatMap(([m, held]) => (m.claims?.includes(entry.index) === true ? held.flatMap((route) => (route.path === undefined ? [] : [route.path])) : []));
	const beneathOwn = (route: SlotRoute): boolean =>
		route.path !== undefined && ownPaths.some((path) => path.length > route.path!.length && stepPast(route.path, path) !== undefined);
	for (const slot of deep) {
		if (slot.route === 'kind') {
			const named = routes.find((r) => r.route === 'slot' && r.name === camel(slot.slot));
			const path = named?.route === 'slot' ? named.path : undefined;
			const held = slots.find((own) => own.name === path?.at(-1)?.slot);
			if (held !== undefined && slotByKind(input.model, [held], slot.kind) === undefined) continue;
			routes.push({ route: 'kind', name: camel(slot.name), kind: slot.kind, path, ...flagOf(slot) });
			continue;
		}
		if (!isDeep(slot)) continue;
		const known = new Set(routes.map((route) => JSON.stringify(route)));
		const own = slot.claims?.includes(entry.index) === true;
		const held = reached.get(slot) ?? [];
		if (held.some(unplaced))
			throw reachesNoSlot(
				kind,
				slot.name,
				'its route enters one of the many nodes a grammar slot holds with no anchor, or names a node no grammar slot on its way holds',
				'anchor that node, capture the grammar slot itself'
			);
		routes.push(...held.filter((route) => !known.has(JSON.stringify(route)) && (own || !beneathOwn(route))));
	}
	const joined = oneRoutePerPath(routes);
	for (const route of joined) {
		const landed = landedKinds(input.model, route);
		const deeper = joined.find((other) => {
			const next = other !== route && other.name === route.name ? stepPast(route.path, other.path) : undefined;
			return next !== undefined && landed.includes(next.owner);
		});
		if (deeper !== undefined)
			throw new Error(`bindings: ${kind}'s slot ${route.name} is routed both through ${pathText(route.path)} and deeper through ${pathText(deeper.path)}; one slot has one route through a grammar slot`);
	}
	const built = oneBuildPerSlot(input.model, excludingSiblings(input.model, splittingHolds(joined)), (route) => declaredArity(input, entry.vocab, route).list !== false, (route) => namedKinds.get(route) ?? []);
	refuseUnwrittenFirst(kind, entry.vocab, built, guaranteed);
	return inStatedOrder(kind, built.filter((route) => route.modifier !== true || !leavesOut(input.vocabulary, entry.vocab, route.name)), deep);
}

function refuseUnwrittenFirst(kind: string, vocab: string, routes: readonly SlotRoute[], guaranteed: Guaranteed): void {
	for (const route of routes) {
		if (!('path' in route) || route.path === undefined) continue;
		const at = route.path.findIndex((step) => step.anchor === 'rest');
		if (at < 0) continue;
		const { owner, slot } = route.path[at]!;
		const held = route.path.slice(0, at);
		if (guaranteed.pinned([...held, { owner, slot, anchor: 'first' }]) === undefined && guaranteed.pinned([...held, { owner, slot }]) === undefined)
			throw new Error(`bindings: ${kind}'s @${vocab} takes ${route.name} after a first item that no #eq? gives a text, so a build has nothing to write back ahead of them`);
	}
}

function inStatedOrder(kind: string, routes: readonly SlotRoute[], facts: readonly SlotFact[]): SlotRoute[] {
	const fills = (route: SlotRoute): boolean =>
		(route.route === 'nested' || route.route === 'slot') && route.path !== undefined && route.path.length > 0 && route.modifier !== true && route.readOnly !== true &&
		(route.route === 'nested' ? route.multiple || holdsMany(route.slot) : holdsMany(route.slot));
	const lists = new Map<string, SlotRoute[]>();
	for (const route of routes) if (fills(route)) (lists.get(JSON.stringify(route.path)) ?? lists.set(JSON.stringify(route.path), []).get(JSON.stringify(route.path))!).push(route);
	const follows = new Map<string, Set<string>>();
	for (const fact of facts)
		if (fact.route === 'nested' && fact.follows !== undefined) (follows.get(camel(fact.name)) ?? follows.set(camel(fact.name), new Set()).get(camel(fact.name))!).add(camel(fact.follows));
	const ordered = [...routes];
	for (const group of lists.values()) {
		const names = [...new Set(group.map((route) => route.name))];
		if (names.length < 2) continue;
		const after = (name: string): readonly string[] => [...(follows.get(name) ?? [])].filter((other) => other !== name && names.includes(other));
		const heads = names.filter((name) => after(name).length === 0);
		const chain = heads.length === 1 ? [...heads] : [];
		while (chain.length > 0 && chain.length < names.length) {
			const next = names.filter((name) => !chain.includes(name) && after(name).includes(chain.at(-1)!) && after(name).every((other) => chain.includes(other)));
			if (next.length !== 1) break;
			chain.push(next[0]!);
		}
		if (chain.length !== names.length) {
			const named = names.toSorted().map((name) => `@${name}`);
			throw new Error(`bindings: ${kind}'s ${named.slice(0, -1).join(', ')} and ${named.at(-1)} fill one list; write them as siblings in one pattern so their order is stated`);
		}
		const at = group.map((route) => ordered.indexOf(route)).toSorted((a, b) => a - b);
		const placed = group.toSorted((a, b) => chain.indexOf(a.name) - chain.indexOf(b.name));
		at.forEach((index, i) => (ordered[index] = placed[i]!));
	}
	return ordered;
}

const holdsMany = (slot: ModelSlot | undefined): boolean => slot !== undefined && (slot.multiple || slot.chain?.list === true);

function oneBuildPerSlot(model: SlotModel, routes: readonly SlotRoute[], listed: (route: SlotRoute) => boolean, named: (route: SlotRoute) => readonly string[]): SlotRoute[] {
	const groups = new Map<string, SlotRoute[]>();
	for (const route of routes)
		if ((route.route === 'slot' || route.route === 'nested') && route.path !== undefined && route.path.length > 0 && route.modifier !== true)
			(groups.get(route.name) ?? groups.set(route.name, []).get(route.name)!).push(route);
	const readOnly = new Set<SlotRoute>();
	const split = new Map<SlotRoute, readonly SlotRoute[]>();
	const captureOf = (route: SlotRoute): string => (route.route === 'nested' ? JSON.stringify([route.parent, route.via, route.selector]) : route.route);
	for (const group of groups.values()) {
		if (group.length < 2 || new Set(group.map(captureOf)).size < group.length) continue;
		const paths = group.map((route) => route.path!);
		const same = (i: number): boolean => paths.every((path) => path[i] !== undefined && path[i]!.owner === paths[0]![i]!.owner && path[i]!.slot === paths[0]![i]!.slot);
		let shared = 0;
		while (same(shared)) shared++;
		if (shared === 0) continue;
		const formOf = (route: SlotRoute): readonly string[] =>
			concreteKinds(model, route.path!.length > shared ? [route.path![shared]!.owner] : route.route === 'nested' && !capturesAny(route) ? capturedKinds(route)! : landedKinds(model, route));
		const forms = group.map(formOf);
		if (forms.some((form, i) => forms.some((other, j) => j > i && form.some((k) => other.includes(k))))) continue;
		const listedMany = (route: SlotRoute): boolean => listed(route) && holdsList(route);
		if (!group.some(listedMany)) {
			const within = (path: readonly SlotStep[]): string => JSON.stringify([path.slice(0, shared), path[shared]?.owner]);
			const forms = new Set(paths.filter((path) => path.length > shared).map(within));
			if (routes.some((other) => !group.includes(other) && other.path !== undefined && forms.has(within(other.path)))) continue;
			const stated = new Set(group.flatMap((route) => concreteKinds(model, route.route === 'slot' ? named(route) : route.route === 'nested' && !capturesAny(route) ? landedKinds(model, route) : [])));
			for (const route of group) {
				if (route.route !== 'nested' || !capturesAny(route)) continue;
				const kinds = concreteKinds(model, landedKinds(model, route)).filter((kind) => stated.has(kind));
				if (kinds.length > 0) split.set(route, [{ ...route, except: [...(route.except ?? []), ...kinds].sort() }, { ...route, kinds, readOnly: true as const }]);
			}
			continue;
		}
		for (const route of group) {
			if (listedMany(route)) continue;
			if (route.route === 'nested') {
				if (capturesAny(route)) readOnly.add(route);
				else split.set(route, [{ ...route, kinds: capturedKinds(route)! }]);
				continue;
			}
			const kinds = named(route);
			if (route.route !== 'slot' || kinds.length === 0) {
				readOnly.add(route);
				continue;
			}
			const except = route.except ?? [];
			const others = route.slot.kinds
				.filter((kind) => !except.includes(kind))
				.flatMap((kind) => {
					const under = concreteKinds(model, [kind]);
					const left = under.filter((form) => !kinds.includes(form));
					return left.length === under.length ? [kind] : left;
				});
			split.set(route, [
				{ ...route, slot: { ...route.slot, kinds }, except: [...except, ...others], kinds },
				...(others.length === 0 ? [] : [{ ...route, slot: { ...route.slot, kinds: others }, except: [...except, ...kinds], readOnly: true as const }])
			]);
		}
	}
	return routes.flatMap((route) => split.get(route) ?? [readOnly.has(route) ? { ...route, readOnly: true as const } : route]);
}

type NestedRoute = Extract<SlotRoute, { readonly route: 'nested' }>;

export const capturedKinds = (route: NestedRoute): readonly string[] | null => route.kinds ?? (route.selector.kind === null ? null : [route.selector.kind]);

const capturesAny = (route: NestedRoute): boolean => {
	const kinds = capturedKinds(route);
	return kinds === null || kinds.includes(WILDCARD);
};

export const namedKindsOf = (route: SlotRoute): readonly string[] | undefined =>
	route.route === 'slot' ? route.kinds : route.route === 'nested' && !capturesAny(route) ? capturedKinds(route)! : undefined;

function splittingHolds(routes: readonly SlotRoute[]): SlotRoute[] {
	return routes.map((route) => {
		if (route.route !== 'nested' || route.holds === undefined) return route;
		const at = JSON.stringify(route.path);
		if (route.path !== undefined && routes.some((other) => other.name !== route.name && JSON.stringify(other.path) === at)) return route;
		const { holds: _, ...unsplit } = route;
		return unsplit;
	});
}

function excludingSiblings(model: SlotModel, routes: readonly SlotRoute[]): SlotRoute[] {
	return routes.map((route) => {
		if (route.route !== 'nested' || route.path === undefined || !capturesAny(route)) return route;
		const seated = routes.flatMap((other) =>
			other !== route && other.route === 'nested' && other.holds !== undefined && JSON.stringify(other.path) === JSON.stringify(route.path) ? concreteKinds(model, other.holds) : []
		);
		const taken = routes.flatMap((other) => {
			if (other === route || other.path === undefined) return [];
			const next = stepPast(route.path, other.path);
			if (next !== undefined) return other.name === route.name ? concreteKinds(model, [next.owner]) : [];
			return other.route === 'nested' && other.modifier !== true && other.holds === undefined && !capturesAny(other) && JSON.stringify(other.path) === JSON.stringify(route.path) ? concreteKinds(model, capturedKinds(other)!) : [];
		});
		const landed = concreteKinds(model, landedKinds(model, route));
		const except = [...new Set([...taken.filter((kind) => landed.includes(kind)), ...seated])].sort();
		return except.length === 0 ? route : { ...route, except };
	});
}

function oneRoutePerPath(routes: readonly SlotRoute[]): SlotRoute[] {
	const kinded = (route: SlotRoute): route is NestedRoute => route.route === 'nested' && route.path !== undefined && route.selector.kind !== null && route.selector.kind !== WILDCARD;
	const claims = new Map(routes.flatMap((route) => (route.modifier === true && route.route !== 'slot' && route.path !== undefined ? [[JSON.stringify(route.path), route] as const] : [])));
	const claimOf = (route: SlotRoute): SlotRoute | undefined => (route.route === 'slot' && route.slot.storage === 'boolean' ? claims.get(JSON.stringify(route.path)) : undefined);
	const moved = new Set(routes.flatMap((route) => claimOf(route) ?? []));
	const joined: SlotRoute[] = [];
	for (const listed of routes) {
		if (moved.has(listed)) continue;
		const route = claimOf(listed) ?? listed;
		const at = kinded(route) ? joined.findIndex((other) => kinded(other) && other.name === route.name && other.multiple === route.multiple && JSON.stringify(other.path) === JSON.stringify(route.path)) : -1;
		if (at < 0) {
			joined.push(route);
			continue;
		}
		const held = joined[at] as NestedRoute;
		const { holds: _, ...kept } = held;
		const holds = held.holds === undefined || (route as NestedRoute).holds === undefined ? undefined : [...new Set([...held.holds, ...(route as NestedRoute).holds!])];
		joined[at] = { ...kept, kinds: [...new Set([...capturedKinds(held)!, ...capturedKinds(route as NestedRoute)!])], ...(holds === undefined ? {} : { holds }) };
	}
	return joined;
}

const slotSelectorOf = ({ field, kind, after, anchor, adjacent }: SlotSelector): SlotSelector => ({ field, kind, after, anchor, ...(adjacent === undefined ? {} : { adjacent }) });

function landedKinds(model: SlotModel, route: SlotRoute): readonly string[] {
	switch (route.route) {
		case 'slot':
			return route.slot.kinds.filter((kind) => !(route.except ?? []).includes(kind));
		case 'nested': {
			const named = capturedKinds(route);
			const held = route.slot?.kinds ?? [];
			const landed = named === null || named.includes(WILDCARD) ? held : held.filter((kind) => named.some((at) => reachedBy(model, kind, at).length > 0));
			return route.except === undefined ? landed : concreteKinds(model, landed).filter((kind) => !route.except!.includes(kind));
		}
		case 'kind':
			return [route.kind];
		case 'presence':
		case 'delimiter':
			return [];
	}
}

const stepPast = (path: readonly SlotStep[] | undefined, longer: readonly SlotStep[] | undefined): SlotStep | undefined =>
	path === undefined || longer === undefined || !path.every((step, i) => step.owner === longer[i]?.owner && step.slot === longer[i]?.slot) ? undefined : longer[path.length];

const pathText = (path: readonly SlotStep[] | undefined): string => (path ?? []).map((step) => `${step.owner}.${step.slot}`).join(' > ');

function flagRouteOf(kind: string, fact: SlotRename, slot: ModelSlot, path: readonly SlotStep[]): SlotRoute {
	const name = camel(fact.name);
	if (namesKind(fact)) return { route: 'kind', name, kind: fact.kind, path, modifier: true };
	const [only, ...more] = slot.terminals;
	const token = fact.token ?? (more.length === 0 ? only : undefined);
	if (token === undefined)
		throw new Error(`bindings: ${kind}'s modifier ${name} captures its ${slot.name} slot, which holds ${slot.terminals.join(', ')}; capture the one token the modifier tests`);
	return { route: 'presence', name, via: [], token, path, modifier: true };
}

function spelledFlagRouteOf(fact: SlotRename): SlotRoute | undefined {
	const name = camel(fact.name);
	if (namesKind(fact)) return { route: 'kind', name, kind: fact.kind, path: undefined, modifier: true, spelled: true };
	return fact.token === undefined ? undefined : { route: 'presence', name, via: [], token: fact.token, path: undefined, modifier: true, spelled: true };
}

const flagOf = (slot: SlotFact): { readonly modifier?: true } => (slot.modifier === true ? { modifier: true } : {});

const flaggedDelimiter = (kind: string, route: SlotRoute): SlotRoute => {
	if (route.route === 'delimiter' && route.modifier !== true) throw new Error(`bindings: ${kind}'s ${route.name} reads a list's trailing separator, which is a modifier`);
	return route;
};

function refinedParent(kind: string, entries: readonly { readonly vocab: string }[]): string | undefined {
	if (entries.length === 0) return undefined;
	const paths = [...new Set(entries.map((e) => e.vocab))];
	const least = paths.filter((path) => !paths.some((other) => path.startsWith(`${other}.`)));
	const parents = new Set(least.map((path) => path.slice(0, Math.max(0, path.lastIndexOf('.')))));
	const [shared] = parents;
	const parent = least.length === 1 && paths.length > 1 ? least[0] : parents.size === 1 ? shared : undefined;
	if (!parent)
		throw new Error(`bindings: ${kind} has only refining claims, and their paths share no parent (${entries.map((e) => e.vocab).join(', ')}); claim the kind itself`);
	return parent;
}

function concreteKindsOf(model: SlotModel, kind: string, seen: Set<string>): string[] {
	if (seen.has(kind)) return [];
	seen.add(kind);
	const node = modelNode(model, kind);
	return node === undefined || node.subtypes.length === 0 ? [node?.kind ?? kind] : node.subtypes.flatMap((subtype) => concreteKindsOf(model, subtype, seen));
}

export function readEntriesLookup(routes: GrammarRoutes, model: SlotModel): (kind: string, seen?: Set<string>) => readonly ReadEntry[] | undefined {
	const supertypesOf = new Map<string, string[]>();
	for (const n of model.values()) for (const s of n.subtypes) (supertypesOf.get(s) ?? supertypesOf.set(s, []).get(s)!).push(n.kind);
	const entriesFor = (kind: string, seen = new Set<string>()): readonly ReadEntry[] | undefined => {
		const found = routes.readEntries.get(kind);
		if (found !== undefined && found.length > 0) return found;
		for (const s of supertypesOf.get(kind) ?? []) {
			if (seen.has(s)) continue;
			seen.add(s);
			const up = entriesFor(s, seen);
			if (up !== undefined) return up;
		}
		return undefined;
	};
	return entriesFor;
}

export function portableClaims(routes: GrammarRoutes, model: SlotModel): (kind: string, listed: boolean) => boolean {
	const entriesFor = readEntriesLookup(routes, model);
	return (kind, listed) => entriesFor(kind) !== undefined || (!listed && routes.containers.has(kind));
}

export function concreteKinds(model: SlotModel, kinds: readonly string[]): string[] {
	const seen = new Set<string>();
	return [...new Set(kinds.flatMap((kind) => concreteKindsOf(model, kind, seen)))].sort();
}

function keptKinds(model: SlotModel, slot: ModelSlot, captures: readonly SlotRename[]): ReadonlySet<string> {
	const dataCaptures = captures.filter((m) => m.modifier !== true);
	const named = dataCaptures.flatMap((m) => (m.field === null && namesKind(m) ? [m.kind] : []));
	if (slot.kinds.length < 2 || dataCaptures.length === 0 || named.length < dataCaptures.length) return new Set(slot.kinds);
	const concrete = new Set(concreteKinds(model, named));
	return new Set(slot.kinds.filter((k) => named.includes(k) || concreteKinds(model, [k]).some((c) => concrete.has(c))));
}

function admittedKinds(model: SlotModel, claim: ClaimFact): string[] {
	const holder = claim.within[0];
	if (holder === undefined || holder === WILDCARD)
		throw new Error(`bindings: the wildcard claim @${claim.vocab} has no enclosing kind to read its kinds from`);
	const admitted = heldForms(model, holder).flatMap((form) => {
		const node = modelNode(model, form);
		const slots = node?.slots ?? [];
		return claim.field === null
			? [...slots.filter(holdsNodes).flatMap((slot) => slot.kinds), ...(node?.elementKinds ?? [])]
			: (slotByField(slots, claim.field)?.kinds ?? []);
	});
	return concreteKinds(model, admitted);
}

export function holdsChildTests(model: SlotModel, kind: string, claim: ClaimFact): boolean {
	const tests = childTestsOn(model, kind, claim);
	return (
		typeof tests !== 'string' &&
		tests.every((test) => {
			if (test.subject.up !== 0) return true;
			const down = heldStepsDown(model, kind, test.subject.down);
			if (typeof down === 'string') return false;
			const slot = down.held.at(-1)?.at(-1)?.slot;
			if (slot === undefined || !('kinds' in test) || slot.terminals.length > 0) return true;
			const admitted = new Set(concreteKinds(model, slot.kinds));
			return concreteKinds(model, test.kinds).some((held) => admitted.has(held));
		})
	);
}

function barredKinds(model: SlotModel, slots: readonly ModelSlot[], claim: ClaimFact, slot: ModelSlot): ReadonlySet<string> {
	return new Set(
		claim.predicates.flatMap(({ operator, subject, arguments: named }) => {
			const [selector, ...deeper] = subject?.up === 0 ? subject.down : [];
			if (operator !== 'not-kind-eq' || selector === undefined || deeper.length > 0 || slotFor(model, slots, selector) !== slot) return [];
			return matchedKinds(model, named.flatMap((argument) => ('text' in argument ? [argument.text] : [])));
		})
	);
}

export function holdsClaim(model: SlotModel, kind: string, claim: ClaimFact): boolean {
	const slots = shownSlots(model, kind);
	const barred = (slot: ModelSlot): boolean => {
		const kinds = barredKinds(model, slots, claim, slot);
		return kinds.size > 0 && slot.required && slot.terminals.length === 0 && concreteKinds(model, slot.kinds).every((held) => kinds.has(held));
	};
	return unheldTokens(model, kind, claim).length === 0 && holdsChildTests(model, kind, claim) && !slots.some(barred);
}

const decidedOn = (model: SlotModel, claim: ClaimFact, form: string, naming: BoundNaming): boolean =>
	literalClaimOf(claim) !== undefined && modelNode(model, form)?.splitFrom != null && form === boundKindName(claim.vocab, isParserHiddenName(form), naming);

function claimFormsOf(model: SlotModel, owner: string, claim: ClaimFact, naming: BoundNaming): readonly string[] {
	const forms = formsOf(model, owner);
	const [holder] = claim.within;
	const admitted = holder === undefined || holder === WILDCARD ? undefined : new Set(admittedKinds(model, claim));
	const placed = admitted === undefined ? forms : forms.filter((form) => form === owner || shownKinds(model, form).some((kind) => admitted.has(kind)));
	const holding = placed.filter((form) => form === owner || decidedOn(model, claim, form, naming) || holdsChildTests(model, form, claim));
	return holding.some(parsedForm(model)) ? holding : placed;
}

export function comparedText(predicate: PredicateFact): string | undefined {
	const [argument, ...rest] = predicate.arguments;
	return predicate.operator === 'eq' && argument !== undefined && 'text' in argument && rest.length === 0 ? argument.text : undefined;
}

export function comparesOwnText(predicate: PredicateFact): boolean {
	const [argument, ...rest] = predicate.arguments;
	const own = predicate.subject !== null && predicate.subject.up === 0 && predicate.subject.down.length === 0;
	return own && (predicate.operator === 'eq' || predicate.operator === 'match') && argument !== undefined && 'text' in argument && rest.length === 0;
}

export interface TestedFacts {
	readonly pins: readonly Pin[];
	readonly absent: readonly string[];
	readonly separated: boolean;
	readonly predicates: readonly PredicateFact[];
	readonly children: readonly ChildTest[];
	readonly compared: readonly PredicateFact[];
	readonly stated?: StatedTests;
}

const comparesCaptures = (entry: ReadEntry, predicate: PredicateFact): boolean => entry.claim.within.length > 0 && predicate.arguments.some((argument) => 'capture' in argument);

export function testedFactsOf(own: ReadEntry): TestedFacts {
	const entry = guardedOf(own);
	const decided = entry.decided === true;
	return {
		pins: entry.pins,
		absent: entry.absent,
		separated: entry.separated === true,
		predicates: decided ? [] : entry.claim.predicates.filter((p) => (entry.spelled !== true || !comparesOwnText(p)) && !comparesCaptures(entry, p)),
		children: decided ? [] : entry.children,
		compared: entry.claim.predicates.filter((p) => comparesCaptures(entry, p)),
		...(decided || entry.stated === undefined ? {} : { stated: entry.stated })
	};
}

function ownTextAdmits(claim: ClaimFact, text: string): boolean {
	return (
		claim.tokens.every((token) => token === text) &&
		claim.predicates.filter(comparesOwnText).every((p) => {
			const [argument] = p.arguments as [{ readonly text: string }];
			return p.operator === 'eq' ? argument.text === text : new RegExp(argument.text).test(text);
		})
	);
}

export interface MountHolder {
	readonly holder: string;
	readonly slot: string;
}

const mountHolders = new WeakMap<SlotModel, ReadonlyMap<string, readonly MountHolder[]>>();

export function mountHoldersOf(model: SlotModel, kind: string): readonly MountHolder[] {
	let byKind = mountHolders.get(model);
	if (byKind === undefined) {
		const built = new Map<string, MountHolder[]>();
		for (const node of model.values())
			for (const slot of node.slots)
				for (const mounted of Object.keys(slot.mounts ?? {})) (built.get(mounted) ?? built.set(mounted, []).get(mounted)!).push({ holder: node.kind, slot: slot.name });
		mountHolders.set(model, (byKind = built));
	}
	return byKind.get(kind) ?? [];
}

export function formsOf(model: SlotModel, kind: string, seen: ReadonlySet<string> = new Set()): readonly string[] {
	if (seen.has(kind)) return [];
	const within = new Set([...seen, kind]);
	const node = modelNode(model, kind);
	const supertype = node?.modelType === 'supertype';
	const nested = [...model.values()].filter((other) => (other.splitFrom === kind && formOfItsSource(other)) || (supertype && other.variantOf === kind));
	const source = node?.splitFrom != null && noDisplayOfItsOwn(node) ? formsOf(model, node.splitFrom, within) : [];
	const reached = [kind, ...nested.flatMap((other) => formsOf(model, other.kind, within)), ...source];
	const standing = supertype ? node.subtypes.filter((subtype) => copyOfAVariantAmong(model, subtype, reached)) : [];
	return [...new Set([...reached, ...standing.flatMap((copy) => formsOf(model, copy, within))])];
}

function copyOfAVariantAmong(model: SlotModel, kind: string, forms: readonly string[]): boolean {
	const source = modelNode(model, kind)?.splitFrom;
	return source != null && forms.includes(source) && modelNode(model, source)?.variantOf != null;
}

function formOfItsSource(copy: ModelNode): boolean {
	return copy.standsBesideSource !== true && (copy.clone || noDisplayOfItsOwn(copy));
}

function noDisplayOfItsOwn(copy: ModelNode): boolean {
	return copy.hidden || (copy.splitFrom !== null && copy.shownAs.includes(copy.splitFrom));
}

interface ReadKind {
	readonly kind: string;
	readonly spelled: boolean;
}

function readKinds(model: SlotModel, kind: string, claim: ClaimFact): readonly ReadKind[] {
	const [, ...shown] = shownKinds(model, kind).map((k) => ({ kind: k, spelled: false }));
	const members = modelNode(model, kind)?.enumMembers ?? [];
	if (members.length === 0) return [{ kind, spelled: false }, ...shown];
	const decides = claim.tokens.length > 0 || claim.predicates.some(comparesOwnText);
	return [...members.filter((member: EnumMember) => ownTextAdmits(claim, member.text)).map((member) => ({ kind: member.kind, spelled: decides })), ...shown];
}

interface ClaimRead {
	readonly form: string;
	readonly claimed: string;
	readonly vocab: string;
	readonly claim: ClaimFact;
	readonly index: number;
	readonly spelled: boolean;
	readonly decided: boolean;
	readonly splitCopy: string | undefined;
}

type ClaimReads = ReadonlyMap<string, readonly ClaimRead[]>;

function tokenKindOf(model: SlotModel, token: string): string | null {
	const [kind, ...more] = [...model.values()].filter((node) => node.anon && isFixedText(node) && node.slots.length === 0 && node.text === token);
	return kind === undefined || more.length > 0 ? null : kind.kind;
}

const parsedForm =
	(model: SlotModel) =>
	(form: string): boolean =>
		modelNode(model, form)?.modelType !== 'supertype' && shownKinds(model, form).some((kind) => modelNode(model, kind) !== undefined);

export function readsByKind(model: SlotModel, claims: readonly ClaimFact[], naming: BoundNaming): ClaimReads {
	const claimsOwn = new Set(claims.flatMap((c) => (c.kind === null || c.kind === WILDCARD ? [] : [`${c.kind} ${c.vocab}`])));
	const reads = new Map<string, ClaimRead[]>();
	claims.forEach((claim, index) => {
		const owner = claim.kind ?? (claim.token === undefined ? null : tokenKindOf(model, claim.token));
		if (owner === null) return;
		const forms = owner === WILDCARD ? admittedKinds(model, claim).filter((kind) => !claimsOwn.has(`${kind} ${claim.vocab}`)) : claimFormsOf(model, owner, claim, naming);
		const literal = owner !== WILDCARD && literalClaimOf(claim) !== undefined;
		const splitNamed = (kind: string): string => boundKindName(claim.vocab, isParserHiddenName(kind), naming);
		const split = literal && modelNode(model, splitNamed(owner))?.splitFrom != null ? splitNamed(owner) : undefined;
		for (const form of forms.filter(parsedForm(model)))
			for (const { kind, spelled } of readKinds(model, form, claim)) {
				const decided = owner !== WILDCARD && decidedOn(model, claim, form, naming);
				const splitCopy = decided || form === split ? undefined : split;
				const read = { form, claimed: owner === WILDCARD ? form : owner, vocab: claim.vocab, claim, index, spelled, decided, splitCopy };
				(reads.get(kind) ?? reads.set(kind, []).get(kind))?.push(read);
			}
	});
	return reads;
}

const plainRead =
	(model: SlotModel, kind: string) =>
	({ claim }: ClaimRead): boolean =>
		claim.predicates.length === 0 &&
		!separatedBy(model, kind, claim) &&
		pinnedLiterals(model, modelNode(model, kind)?.slots ?? [], claim).length === 0 &&
		claimChildTests(model, kind, claim).length === 0;

export const declaredContainerKinds = (model: SlotModel, containers: readonly ContainerFact[]): ReadonlySet<string> =>
	new Set(containers.flatMap((container) => formsOf(model, container.kind)));

export function refinedContainers(model: SlotModel, reads: ClaimReads, containers: readonly ContainerFact[]): ReadonlySet<string> {
	const declared = declaredContainerKinds(model, containers);
	return new Set(
		[...reads].flatMap(([kind, at]) => {
			const plain = plainRead(model, kind);
			const named = namedElementsOf(declaredContainersIn(model, containers, kind)) !== undefined;
			return declared.has(kind) && (named || !at.some((read) => read.claim.toplevel && plain(read))) ? [kind] : [];
		})
	);
}

export function kindVocabs(model: SlotModel, reads: ClaimReads, refined: ReadonlySet<string>): ReadonlyMap<string, string> {
	const vocabOf = new Map<string, string>();
	for (const [kind, at] of reads) {
		if (refined.has(kind)) continue;
		const plain = plainRead(model, kind);
		const top = at.filter((read) => read.claim.toplevel);
		const own = top.filter((read) => read.form === read.claimed);
		const vocab = own.find(plain)?.vocab ?? top.find(plain)?.vocab ?? refinedParent(kind, own.length > 0 ? own : top);
		if (vocab !== undefined) vocabOf.set(kind, vocab);
	}
	return vocabOf;
}

type ReadPick = (slot: NamedSlotFact, kind: string, at: readonly ClaimRead[]) => readonly ClaimRead[];

const pathsOfReads = (model: SlotModel, reads: ClaimReads, pick: ReadPick) =>
	(slot: NamedSlotFact): string[] => [
		...new Set([...reads].flatMap(([kind, at]) => (modelNode(model, kind) !== undefined && captureReaches(model, slot, kind) ? pick(slot, kind, at).map((read) => read.vocab) : [])))
	];

const attachedReads = (model: SlotModel): ReadPick => (slot, kind, at) => {
	if (modelNode(model, kind)?.modelType === 'list') return isListDelimiter(model, slot, kind) ? at : [];
	const paths = isDeep(slot) ? deepRoutesOf(model, kind, slot).map((route) => route.path) : [undefined];
	return at.filter((read) => {
		const guaranteed = guaranteedBy(model, { kind, children: claimChildTests(model, kind, read.claim) });
		return attaches(slot, inheritedClaims(read, at)) && paths.some((path) => guaranteed.holds(path));
	});
};

export function capturePaths(model: SlotModel, reads: ClaimReads): (slot: NamedSlotFact) => string[] {
	const attached = attachedReads(model);
	return pathsOfReads(model, reads, (slot, kind, at) => (slot.route === 'rename' ? at : attached(slot, kind, at)));
}

export function slotTargets(model: SlotModel, reads: ClaimReads): (slot: NamedSlotFact) => string[] {
	return pathsOfReads(model, reads, attachedReads(model));
}

export function envelopeTargets(model: SlotModel, container: ContainerFact, vocabOf: ReadonlyMap<string, string>): string[] {
	const named = container.element.kind;
	const elements = formsOf(model, container.kind).flatMap((holder) => {
		const held = slotFor(model, modelNode(model, holder)?.slots ?? [], container.element)?.kinds ?? [];
		return named === null || named === WILDCARD ? held : held.some((kind) => reachedBy(model, kind, named).length > 0) ? [named] : [];
	});
	return [
		...new Set(
			elements.flatMap((kind) =>
				formsOf(model, kind).flatMap((form) => {
					const vocab = vocabOf.get(form);
					return vocab === undefined ? [] : [vocab];
				})
			)
		)
	];
}

export const wrappedSlots = ({ model, bindings }: Pick<GrammarInput, 'model' | 'bindings'>, { readEntries }: Pick<GrammarRoutes, 'readEntries'>): readonly WrappedSlot[] => {
	const forms = new Map([...readEntries.keys()].map((kind) => [kind, kind]));
	return bindings.containers.flatMap((container) =>
		envelopeTargets(model, container, forms).flatMap((kind) => (readEntries.get(kind) ?? []).flatMap((entry) => container.captures.map((capture) => ({ container, entry, name: camel(capture.name) }))))
	);
};

export interface WrappedSlot {
	readonly container: ContainerFact;
	readonly entry: ReadEntry;
	readonly name: string;
}

export interface ContainerSlot {
	readonly capture: ContainerCapture;
	readonly name: string;
	readonly slot: ModelSlot | undefined;
	readonly modifier: boolean;
}

export function containerCaptureSlot(model: SlotModel, slots: readonly ModelSlot[], capture: ContainerCapture): ModelSlot | undefined {
	const { token } = capture;
	return token !== null ? slotHoldingText(model, slots, token) : slotFor(model, slots, capture);
}

export function containerSlots(
	input: GrammarInput,
	container: ContainerFact,
	vocabOf: ReadonlyMap<string, string>
): { readonly targets: readonly string[]; readonly slots: readonly ContainerSlot[] } {
	const modelSlots = modelNode(input.model, container.kind)?.slots ?? [];
	const targets = envelopeTargets(input.model, container, vocabOf);
	const slots = container.captures.map((capture) => {
		const name = camel(capture.name);
		const flagged = targets.filter((target) => input.bindings.modifiersByPath?.get(target)?.has(name) === true);
		if (flagged.length > 0 && flagged.length < targets.length)
			throw new Error(`bindings: ${container.kind}'s capture @${capture.name} is a modifier at ${flagged.join(', ')} and data at ${targets.filter((target) => !flagged.includes(target)).join(', ')}; one name names one thing`);
		return { capture, name, slot: containerCaptureSlot(input.model, modelSlots, capture), modifier: capture.token !== null || flagged.length > 0 };
	});
	return { targets, slots };
}

const isVariantOf = (model: SlotModel, kind: string, supertype: string): boolean => {
	const parent = modelNode(model, kind)?.variantOf ?? undefined;
	return parent !== undefined && modelNode(model, parent)?.modelType === 'supertype' && (parent === supertype || isVariantOf(model, parent, supertype));
};

export function captureReaches(model: SlotModel, slot: NamedSlotFact, kind: string): boolean {
	if (isListDelimiter(model, slot, kind)) return true;
	if (slot.route !== 'rename' && !(isDeep(slot) && (slot.claims !== undefined || isVariantOf(model, kind, slot.owner)))) return showsName(model, kind, slot.owner);
	const forms = formsOf(model, slot.owner);
	if (!forms.some((form) => showsName(model, kind, form))) return false;
	const holds = (form: string): boolean =>
		slot.route === 'rename' ? slotFor(model, shownSlots(model, form), slot) !== undefined : isDeep(slot) && viaPath(model, form, slot.via).length > 0;
	return holds(kind) || !forms.some(holds);
}

function liftMounted(model: SlotModel, refined: readonly RefinedClaim[], readEntries: Map<string, ReadEntry[]>, order: (kind: string, entries: ReadEntry[]) => void): void {
	const lifts = [...readEntries].flatMap(([kind, entries]) => entries.flatMap((entry) => (refined[entry.index]?.mountedIn == null ? [] : [{ kind, entry, holder: refined[entry.index]!.mountedIn! }])));
	for (const { kind, entry, holder } of lifts) {
		const [mount, other] = mountHoldersOf(model, kind).filter((at) => at.holder === holder);
		if (mount === undefined) throw new Error(`bindings: ${entry.vocab} reads ${kind} at its holder ${holder}, which mounts no form ${kind} reads as`);
		if (other !== undefined) throw new Error(`bindings: ${entry.vocab} reads ${kind} at its holder ${holder}, which mounts it in both ${mount.slot} and ${other.slot}`);
		const tests = entry.pins.length + entry.absent.length + entry.children.length;
		if (tests > 0 || entry.separated === true || entry.template !== undefined)
			throw new Error(`bindings: ${entry.vocab} reads ${kind} at its holder ${holder}, so its claim tests nothing of ${kind} itself`);
		const at = stepOf(holder, mount.slot, null);
		const lift = (route: SlotRoute): SlotRoute => {
			if ((route.route !== 'slot' && route.route !== 'kind') || route.path === undefined)
				throw new Error(`bindings: ${entry.vocab} reads ${kind} at its holder ${holder}, which routes no slot ${route.name} (a ${route.route} route) through ${kind}`);
			return { ...route, path: [at, ...route.path] };
		};
		const subject: CaptureSite = { up: 0, down: [{ field: mount.slot, kind: null, after: null, anchor: null }] };
		const children = meetable(childTestsOf(model, holder, { subject, kinds: [kind], captured: false }, []));
		const into = readEntries.get(holder);
		if (into === undefined) throw new Error(`bindings: ${entry.vocab} reads ${kind} at its holder ${holder}, which no claim reads`);
		into.push({ ...entry, kind: holder, children, present: [], slots: entry.slots.map(lift), ...(entry.value === undefined ? {} : { value: lift(entry.value) }) });
		order(holder, into);
	}
	for (const { kind, entry } of lifts) {
		const kept = (readEntries.get(kind) ?? []).filter((other) => other !== entry);
		if (kept.length === 0) readEntries.delete(kind);
		else readEntries.set(kind, kept);
	}
}

function slotNamedThroughContainer(input: GrammarInput, claimed: (kind: string) => boolean, fact: Extract<SlotFact, { readonly route: 'nested' }>): string | undefined {
	if (fact.via.length !== 1 || fact.via[0]!.field === null || fact.kind !== null || fact.anchor !== null || fact.after !== null || fact.adjacent !== undefined) return undefined;
	const through = fact.via[0]!;
	const slot = slotFor(input.model, shownSlots(input.model, fact.owner), through);
	const container = modelNode(input.model, fact.parent);
	if (slot?.chain?.list !== true || container === undefined || slot.chain.storage[0] !== container.kind || slot.chain.storage.some((kind) => claimed(kind))) return undefined;
	const sole = input.bindings.slots.every((other) => other === fact || other.route !== 'nested' || other.owner !== fact.owner || other.via[0]?.field !== through.field);
	return sole && slotFor(input.model, shownSlots(input.model, container.kind), fact)?.name === slot.chain.slots[0] ? slot.name : undefined;
}

function stampRefinements(entries: readonly ReadEntry[], namespaces: ReadonlySet<string>, basePathOf: (entry: ReadEntry) => string | null): ReadEntry[] {
	const direct = (entry: ReadEntry): readonly string[] =>
		entries.flatMap((other) => (other.vocab !== entry.vocab && (pathHasFacts(namespaces, other.vocab, entry.vocab) || basePathOf(entry) === other.vocab) ? [other.vocab] : []));
	return entries.map((entry) => {
		const refined = new Set<string>();
		const visit = (from: ReadEntry): void => {
			for (const path of direct(from))
				if (path !== entry.vocab && !refined.has(path)) {
					refined.add(path);
					for (const at of entries) if (at.vocab === path) visit(at);
				}
		};
		visit(entry);
		return { ...entry, refines: [...new Set(entries.map((other) => other.vocab))].filter((path) => refined.has(path)) };
	});
}

interface AnchoredStep {
	readonly holder: string;
	readonly slot: ModelSlot;
}

function anchoredSteps(model: SlotModel, from: string | undefined, down: readonly SlotSelector[]): readonly AnchoredStep[] {
	if (from === undefined || from === WILDCARD) return [];
	return down.flatMap((selector, i) =>
		(reachedAt(model, from, { up: 0, down: down.slice(0, i) })?.holders ?? []).flatMap((holder) => {
			const last = heldSteps(model, holder, selector)?.at(-1);
			return last === undefined || !last.slot.multiple || slotAnchor(model, last.holder, selector) === null ? [] : [last];
		})
	);
}

function refuseToken(model: SlotModel, binding: string, { holder, slot }: AnchoredStep, why: string): void {
	const [token] = anonymousTokens(model, slot);
	if (token !== undefined) throw new Error(`bindings: ${binding} ${holder}'s slot ${slot.name}, which can also hold the token "${token}"; ${why}`);
}

function refuseAnchoredTests(model: SlotModel, kind: string, claimed: string, claim: ClaimFact): void {
	const binding = `${claimed}'s claim as ${claim.vocab}`;
	const siblings = claim.children.filter((child): child is SiblingsFact => 'siblings' in child);
	const compared = claim.predicates.flatMap(({ subject, arguments: given }) => [subject, ...given.map((argument) => ('capture' in argument ? argument.site : undefined))]);
	const sites = [
		...claim.children.flatMap((child) => ('siblings' in child ? [] : [child.subject])),
		...siblings.flatMap(({ subject, siblings: children }) => children.map(({ selector }) => ({ ...subject, down: [...subject.down, selector] }))),
		...compared.flatMap((site) => site ?? [])
	];
	for (const { up, down } of sites)
		for (const step of anchoredSteps(model, up === 0 ? kind : claim.within[up - 1], down))
			refuseToken(model, `${binding} anchors a child in`, step, "a query's anchor skips an anonymous token and a read counts it, so leave the anchor out, and capture the whole slot where it leads to a capture");
	for (const fact of siblings)
		for (const holder of reachedAt(model, kind, fact.subject)?.holders ?? []) {
			const { placed = [], skipped = [] } = siblingPlaces(model, holder, fact.siblings) ?? {};
			for (const slot of skipped)
				refuseToken(model, `${binding} anchors a child past`, { holder, slot }, "a query's anchor skips an anonymous token there and stops at a node, so leave the anchor out");
			for (const { slot } of placed.filter((place, i) => place.slot.multiple && placed.findIndex((other) => other.slot === place.slot) < i))
				refuseToken(model, `${binding} counts children in`, { holder, slot }, 'a query counts no anonymous token and a read does, so test one child');
		}
}

const CAPTURE_ADVICE = "a query's anchor skips an anonymous token and a read counts it, so capture the whole slot";

const captureLabel = (fact: SlotCapture): string => (fact.route === 'rename' ? `@${fact.name}` : '@dropped');

function refuseAnchoredCaptures(model: SlotModel, entry: ReadEntry): void {
	for (const route of entryRoutes(entry))
		for (const step of route.path ?? []) {
			const slot = step.anchor === undefined ? undefined : modelNode(model, step.owner)?.slots.find((held) => held.name === step.slot);
			if (slot?.multiple === true) refuseToken(model, `${entry.kind}'s capture @${route.name} is anchored in`, { holder: step.owner, slot }, CAPTURE_ADVICE);
		}
}

export function resolveRoutes(given: GrammarInput): GrammarRoutes {
	const reads = readsByKind(given.model, given.bindings.claims, given.vocabulary);
	const throughContainers = new Map<SlotFact, { readonly slot: string; readonly name: string }>(
		given.bindings.slots.flatMap((fact) => {
			if (fact.route !== 'nested') return [];
			const slot = slotNamedThroughContainer(given, (kind) => reads.has(kind), fact);
			return slot === undefined ? [] : [[fact, { slot, name: fact.name }] as const];
		})
	);
	const input: GrammarInput = { ...given, bindings: { ...given.bindings, slots: given.bindings.slots.filter((fact) => !throughContainers.has(fact)) } };

	const modelled = (kind: string): boolean => heldForms(input.model, kind).some((form) => modelNode(input.model, form) !== undefined);
	const heldLines = new Set(input.bindings.containers.filter((container) => holdsContainer(input.model, container)).map((container) => container.pattern.line));
	for (const container of input.bindings.containers.filter((container) => !heldLines.has(container.pattern.line) && modelled(container.kind)))
		for (const selector of containerSelectors(container))
			if (!holdsSelector(input.model, container.kind, selector))
				throw new Error(`bindings: ${container.kind}'s container selects ${selectorText(selector)}, which no form of ${container.kind} holds`);

	const slotNames = new Map<string, Map<string, string | null>>();
	const speaksFor = (fact: SlotCapture): number => (fact.route === 'dropped' ? 1 : namesKind(fact) ? 0 : 2);
	const naming = input.bindings.slots.flatMap((fact) => (fact.route === 'dropped' || (fact.route === 'rename' && fact.modifier !== true) ? [fact] : []));
	for (const fact of naming.toSorted((a, b) => speaksFor(a) - speaksFor(b))) {
		for (const form of formsOf(input.model, fact.owner)) {
			const slot = capturedSlot(input.model, fact, form);
			for (const step of droppedToken(fact) === undefined ? anchoredSteps(input.model, form, [fact]) : []) refuseToken(input.model, `${fact.owner}'s capture ${captureLabel(fact)} is anchored in`, step, CAPTURE_ADVICE);
			if (slot !== undefined && droppedForms(input.model, fact, slot).length === 0 && (fact.route === 'dropped' || namesEvery(fact, reads.get(form) ?? [], declaredBy(input.vocabulary)))) (slotNames.get(form) ?? slotNames.set(form, new Map<string, string | null>()).get(form))?.set(slot.name, fact.route === 'rename' ? fact.name : null);
		}
		if (modelled(fact.owner) && !holdsCapture(input.model, fact)) {
			const token = droppedToken(fact);
			throw new Error(`bindings: ${fact.owner}'s ${captureLabel(fact)} captures ${token === undefined ? selectorText(fact) : `the token "${token}"`}, which no form of ${fact.owner} holds`);
		}
	}
	for (const [fact, { slot, name }] of throughContainers)
		for (const form of formsOf(input.model, fact.owner))
			if (namesEvery(fact, reads.get(form) ?? [], declaredBy(input.vocabulary))) (slotNames.get(form) ?? slotNames.set(form, new Map<string, string | null>()).get(form))?.set(slot, name);
	const slotNamesOf = (kind: string): SlotNames => slotNames.get(kind) ?? new Map<string, string | null>();

	const readEntries = new Map<string, ReadEntry[]>();
	const onSplitCopies = new Set<ReadEntry>();
	for (const [kind, at] of reads)
		if (!shownNameOnly(input.model, kind))
			readEntries.set(
				kind,
				at.map(({ form, claimed, vocab, claim, index, spelled, decided, splitCopy }) => {
					refuseAnchoredTests(input.model, kind, claimed, claim);
					const entry: ReadEntry = {
						kind,
						claimed,
						vocab,
						claim,
						index,
						refines: [],
						pins: pinsOf(input.model, kind, claim, slotNamesOf(kind)),
						absent: absentSlotsOf(input.model, kind, claim),
						present: [],
						children: [...admittedChildTests(input, kind, claim), ...elementExclusionsOf(input, kind, claim)],
						template: claim.template,
						slots: [],
						...(separatedBy(input.model, kind, claim) ? { separated: true as const } : {}),
						...(spelled ? { spelled: true as const } : {}),
						...(decided ? { decided: true as const } : {}),
						...(claimed !== kind ? { inherited: true as const } : {}),
						...(splitCopy === undefined ? {} : { splitCopy })
					};
					if (form !== claimed && modelNode(input.model, form)?.splitFrom != null) onSplitCopies.add(entry);
					return entry;
				})
			);

	for (const [kind, entries] of readEntries) readEntries.set(kind, guardedByBase(input, kind, entries).map((entry) => statedByItem(input.model, entry)));

	const refined = refinedContainers(input.model, reads, input.bindings.containers);
	const vocabOf = kindVocabs(input.model, reads, refined);
	const rank = (e: ReadEntry): number => (e.inherited === true ? 1 : 0);
	const order = (kind: string, entries: ReadEntry[]): void => {
		const named = (e: ReadEntry): number => (boundKindName(e.vocab, isParserHiddenName(kind), input.vocabulary) === kind ? 0 : 1);
		const tested = (e: ReadEntry): number => Math.min(specificity(e), PREDICATED);
		entries.sort((a, b) => tested(a) - tested(b) || named(a) - named(b) || specificity(a) - specificity(b) || rank(a) - rank(b) || testCount(b) - testCount(a) || a.index - b.index);
	};
	for (const [kind, entries] of readEntries) order(kind, entries);
	const stopped: StoppedRead[] = [];
	for (const [kind, entries] of readEntries) {
		const own = entries.filter((entry) => entry.inherited !== true && unconditional(entry));
		const stops = (entry: ReadEntry): boolean => onSplitCopies.has(entry) && own.some((o) => !atOrUnder(entry.vocab, o.vocab) && !atOrUnder(o.vocab, entry.vocab));
		for (const entry of entries.filter(stops)) stopped.push({ kind, vocab: entry.vocab, index: entry.index });
		readEntries.set(kind, entries.filter((entry) => !stops(entry)));
	}

	for (const [kind, entries] of readEntries) readEntries.set(kind, entries.map((entry) => ({ ...entry, present: presentSlotsOf(entry, entries) })));

	const declares = declaredBy(input.vocabulary);
	const restricted = (kind: string, entry: ReadEntry): boolean =>
		entry.claimed !== kind && modelNode(input.model, entry.claimed)?.modelType === 'supertype' && input.vocabulary.kinds.has(entry.vocab);
	const routesDeclared = (kind: string, entry: ReadEntry) => (route: SlotRoute): boolean => !restricted(kind, entry) || declares(entry.vocab, route.name);
	for (const [kind, entries] of readEntries)
		readEntries.set(
			kind,
			entries.map((entry) => {
				const routed = slotsOf(input, kind, entries, entry, slotNamesOf, (held) => reads.has(held));
				const value = routed.find((route) => route.name === VALUE);
				return {
					...entry,
					slots: routed
						.filter((route) => route !== value)
						.filter(routesDeclared(kind, entry))
						.map((route) => declaredArity(input, entry.vocab, flaggedDelimiter(kind, route), routed)),
					...(value === undefined ? {} : { value })
				};
			})
		);
	const claims = refineClaims(input.bindings.claims, (kind) => formsOf(input.model, kind), (kind) => mountHoldersOf(input.model, kind).map(({ holder }) => holder), input.vocabulary.namespaces);
	liftMounted(input.model, claims, readEntries, order);
	for (const [kind, target] of layoutDefaultsOf(input, readEntries)) {
		const entries = (readEntries.get(target) ?? []).filter(untested).map((entry): ReadEntry => ({ ...entry, kind, absent: [], template: undefined, slots: [], empty: true }));
		if (entries.length > 0) readEntries.set(kind, entries);
	}
	stateEmptySlots(input, readEntries);
	for (const [kind, entries] of readEntries) readEntries.set(kind, stampRefinements(entries, input.vocabulary.namespaces, (entry) => claims[entry.index]!.basePath));

	for (const entries of readEntries.values()) for (const entry of entries) refuseAnchoredCaptures(input.model, entry);

	const slotRoutes = new Map<string, SlotRoute[]>();
	for (const [kind, routed] of readEntries) {
		const union: SlotRoute[] = [];
		const keys: string[] = [];
		for (const entry of routed) {
			let at = -1;
			for (const route of entry.slots) {
				const key = JSON.stringify(route);
				const found = keys.indexOf(key);
				if (found >= 0) {
					at = found;
					continue;
				}
				at += 1;
				keys.splice(at, 0, key);
				union.splice(at, 0, route);
			}
		}
		slotRoutes.set(kind, union);
	}

	const containers = new Map<string, ContainerUnwrap>();
	for (const node of input.model.values()) {
		const unwrap = containerOf(input, node);
		if (unwrap === undefined) continue;
		const slots = containerDataSlots(input, node, vocabOf);
		const { flags, flagged } = containerFlags(input, node, vocabOf);
		const isRefined = refined.has(node.kind);
		const separated = (readEntries.get(node.kind) ?? []).some((entry) => entry.separated === true);
		if (isRefined && unwrap.list && !separated)
			throw new Error(`bindings: ${node.kind} is claimed and also unwraps to its elements, a list; only a list claimed by its own separator holds one element when the claim fails`);
		containers.set(node.kind, { ...unwrap, ...(isRefined && separated ? { list: false } : {}), ...(slots.length === 0 ? {} : { slots }), ...(flags.length === 0 ? {} : { modifiers: flags }), ...(flagged === undefined ? {} : { modified: flagged }), ...(isRefined ? { refined: true as const } : {}) });
	}

	const placed = new Set([...readEntries.values()].flatMap((entries) => entries.map((entry) => entry.index)));
	const unplaced = input.bindings.claims.filter((_, index) => !placed.has(index));

	return { grammar: input.grammar, readEntries, vocabOf, slots: slotRoutes, containers, stopped, unplaced, claims };
}

export function unreadClaims({ readEntries }: Pick<GrammarRoutes, 'readEntries'>): readonly ReadEntry[] {
	const entries = [...readEntries.values()].flat();
	const read = new Set(entries.flatMap(({ claim, index }) => (claim.within.length === 0 || readsAbove(claim) ? [index] : [])));
	return [...new Map(entries.filter(({ index }) => !read.has(index)).map((entry) => [entry.index, entry] as const)).values()];
}

export const unreadClaimText = ({ kind, holder, line }: { readonly kind: string; readonly holder: string; readonly line: number }): string =>
	`no read reaches the claim on ${kind} in ${holder} (bindings.scm line ${line}), since a read does not know where a node stands. Give the claim a test on an item of ${holder}, or claim ${kind} without its holder`;

export interface UncapturedKinds {
	readonly entry: ReadEntry;
	readonly names: readonly string[];
	readonly holder: string;
	readonly slot: string;
	readonly kinds: readonly string[];
}

export function uncapturedKinds(input: GrammarInput, { readEntries }: Pick<GrammarRoutes, 'readEntries'>): readonly UncapturedKinds[] {
	return [...readEntries].flatMap(([kind, entries]) => entries.flatMap((entry) => uncapturedBy(input, kind, entry)));
}

interface ReadPlace {
	readonly path: readonly SlotStep[];
	readonly slot: ModelSlot;
	readonly names: ReadonlySet<string>;
	readonly taken: ReadonlySet<string>;
	readonly tokens: ReadonlySet<string>;
	readonly whole: boolean;
}

function readPlaces(input: GrammarInput, entry: ReadEntry, guaranteed: Guaranteed): readonly ReadPlace[] {
	const { model } = input;
	const routes = entryRoutes(entry).filter((route) => route.path !== undefined && route.path.length > 0);
	const places = new Map<string, { readonly path: readonly SlotStep[]; readonly names: Set<string>; readonly taken: Set<string>; readonly tokens: Set<string>; whole: boolean }>();
	const placeAt = (path: readonly SlotStep[], name: string) => {
		const place = places.get(pathText(path)) ?? places.set(pathText(path), { path, names: new Set(), taken: new Set(), tokens: new Set(), whole: false }).get(pathText(path))!;
		place.names.add(name);
		return place;
	};
	for (const route of routes) {
		const path = route.path!;
		path.slice(1).forEach((next, i) => placeAt(path.slice(0, i + 1), route.name).taken.add(next.owner));
		const place = placeAt(path, route.name);
		for (const taken of takenKinds(model, route)) place.taken.add(taken);
		if (route.route === 'presence') place.tokens.add(route.token);
		if (route.route !== 'presence' && route.route !== 'kind' && namedKindsOf(route) === undefined) place.whole = true;
	}
	return [...places.values()].flatMap((place): readonly ReadPlace[] => {
		const { owner, slot: named } = place.path.at(-1)!;
		const slot = shownSlots(model, owner).find((held) => held.name === named) ?? modelNode(model, owner)?.slots.find((held) => held.name === named);
		if (slot === undefined || isLayout(input, owner, slot) || guaranteed.absent(place.path)) return [];
		const above = routes.some((route) => {
			const next = stepPast(route.path, place.path);
			return next !== undefined && takenKinds(model, route).includes(next.owner);
		});
		return above ? [] : [{ ...place, slot }];
	});
}

interface DroppedHere {
	readonly kinds: ReadonlySet<string>;
	readonly tokens: ReadonlySet<string>;
}

function droppedAt({ model, bindings }: GrammarInput, kind: string, owner: string, slot: ModelSlot): DroppedHere {
	const facts = bindings.slots.flatMap((fact) =>
		fact.route === 'dropped' && (fact.home === undefined || showsName(model, kind, fact.home)) && showsName(model, owner, fact.owner) && capturedSlot(model, fact, owner)?.name === slot.name ? [fact] : []
	);
	return {
		kinds: new Set(facts.flatMap((fact) => (fact.token !== undefined ? [] : concreteKinds(model, namesKind(fact) ? [fact.kind] : slot.kinds)))),
		tokens: new Set(facts.flatMap((fact) => (fact.token !== undefined ? [fact.token] : namesKind(fact) ? [] : slot.terminals)))
	};
}

const fixedMembersOf = (model: SlotModel, kind: string): readonly { readonly kind: string; readonly text: string }[] => {
	const node = modelNode(model, kind);
	return isFixedText(node) ? [{ kind, text: node.text }] : (node?.enumMembers ?? []);
};

function uncapturedBy(input: GrammarInput, kind: string, entry: ReadEntry): readonly UncapturedKinds[] {
	const { model } = input;
	const guaranteed = guaranteedBy(model, entry);
	return readPlaces(input, entry, guaranteed).flatMap(({ path, slot, names, taken, tokens }) => {
		const holder = path.at(-1)!.owner;
		const tested = slot.multiple ? [] : (guaranteed.present(path) ?? []);
		const barred = path.length === 1 ? barredKinds(model, shownSlots(model, kind), entry.claim, slot) : new Set<string>();
		const dropped = droppedAt(input, kind, holder, slot);
		const spelled = (held: string): boolean => {
			const members = fixedMembersOf(model, held);
			return members.length > 0 && (slot.terminals.length > 0 || members.every((member) => tokens.has(member.text) || taken.has(member.kind)));
		};
		const kinds = concreteKinds(model, slot.kinds).filter(
			(held) => (tested.length === 0 || tested.includes(held)) && !barred.has(held) && !dropped.kinds.has(held) && !spelled(held) && !holdsLayoutAlone(input, held) && ![...taken].some((at) => shownAsKind(model, held, at) || shownAsKind(model, at, held))
		);
		return kinds.length === 0 ? [] : [{ entry, names: [...names].sort(), holder, slot: slot.name, kinds }];
	});
}

export interface UnreadTokens {
	readonly kind: string;
	readonly path: string;
	readonly at: readonly SlotStep[];
	readonly tokens: readonly string[];
	readonly routed: boolean;
}

export function unreadTokens(input: GrammarInput, { readEntries }: Pick<GrammarRoutes, 'readEntries'>): readonly UnreadTokens[] {
	return [...readEntries].flatMap(([kind, entries]) =>
		[...Map.groupBy(entries, (entry) => entry.vocab)].flatMap(([path, own]) => {
			const found = own.map((entry) => new Map(unreadBy(input, kind, entry, entries).map((unread) => [pathText(unread.at), unread] as const)));
			return [...found[0]!].flatMap(([place, { at, tokens, routed }]) => {
				const everywhere = tokens.filter((token) => found.every((one) => one.get(place)?.tokens.includes(token) === true));
				return everywhere.length === 0 ? [] : [{ kind, path, at, tokens: everywhere, routed }];
			});
		})
	);
}

function unreadBy(input: GrammarInput, kind: string, entry: ReadEntry, entries: readonly ReadEntry[]): readonly Pick<UnreadTokens, 'at' | 'tokens' | 'routed'>[] {
	const { model } = input;
	const guaranteed = guaranteedBy(model, entry);
	const routed = readPlaces(input, entry, guaranteed);
	const entered = new Set(entryRoutes(entry).flatMap((route) => route.path?.[0]?.slot ?? []));
	const beside = shownSlots(model, kind).flatMap((slot): readonly ReadPlace[] => {
		const path = [{ owner: kind, slot: slot.name }];
		return entered.has(slot.name) || isLayout(input, kind, slot) || guaranteed.absent(path) ? [] : [{ path, slot, names: new Set(), taken: new Set(), tokens: new Set(), whole: false }];
	});
	const testedTokens = tokenTestsOf(model, kind, entry, entries);
	return [...routed, ...beside].flatMap(({ path, slot, taken, tokens, whole }) => {
		const held = concreteKinds(model, slot.kinds);
		const kindTested = !slot.multiple && (guaranteed.present(path)?.length ?? 0) > 0;
		if (kindTested || (whole && path.length > 1) || (!slot.multiple && held.every((one) => fixedMembersOf(model, one).length > 0 || holdsLayoutAlone(input, one)))) return [];
		const dropped = droppedAt(input, kind, path.at(-1)!.owner, slot);
		const tested = testedTokens.get(pathText(path));
		const told = (text: string): boolean => tokens.has(text) || dropped.tokens.has(text) || tested?.has(text) === true;
		const members = held.flatMap((one) => (dropped.kinds.has(one) || holdsLayoutAlone(input, one) ? [] : fixedMembersOf(model, one))).filter((member) => !taken.has(member.kind));
		const unread = [...new Set([...slot.terminals, ...members.map(({ text }) => text)])].filter((text) => !told(text)).sort();
		return unread.length === 0 ? [] : [{ at: path, tokens: unread, routed: whole }];
	});
}

type TextTest = Extract<ChildTest, { readonly text: string }>;

function tokenTestsOf(model: SlotModel, kind: string, entry: ReadEntry, entries: readonly ReadEntry[]): ReadonlyMap<string, ReadonlySet<string>> {
	const tests = new Map<string, Set<string>>();
	const add = (test: TextTest): void => {
		const at = placeOfTest(model, kind, test);
		if (at !== undefined) (tests.get(at) ?? tests.set(at, new Set()).get(at)!).add(test.text);
	};
	const isText = (test: ChildTest): test is TextTest => 'text' in test;
	const known = new Set(entry.children.map((test) => JSON.stringify(test)));
	const leadsTo = (test: ChildTest, token: TextTest): boolean => {
		const at = placeOfTest(model, kind, test);
		return at !== undefined && 'kinds' in test && placeOfTest(model, kind, token)?.startsWith(`${at} > `) === true;
	};
	entry.children.filter(isText).forEach(add);
	for (const other of entries) {
		if (!other.refines.includes(entry.vocab) || !addsNothingElse(entry, other)) continue;
		const more = other.children.filter((test) => !known.has(JSON.stringify(test)));
		const [token, ...rest] = more.filter(isText);
		if (token !== undefined && rest.length === 0 && more.every((test) => test === token || leadsTo(test, token))) add(token);
	}
	return tests;
}

const addsNothingElse = (entry: ReadEntry, other: ReadEntry): boolean =>
	other.absent.every((slot) => entry.absent.includes(slot)) &&
	other.present.every((slot) => entry.present.includes(slot)) &&
	other.pins.every((pin) => entry.pins.some((own) => JSON.stringify(own) === JSON.stringify(pin))) &&
	other.claim.within.length === 0 &&
	other.claim.predicates.every((predicate) => entry.claim.predicates.some((own) => JSON.stringify(own) === JSON.stringify(predicate)));

function placeOfTest(model: SlotModel, kind: string, { subject }: ChildTest): string | undefined {
	if (subject.up !== 0) return undefined;
	const down = heldStepsDown(model, kind, subject.down);
	return typeof down === 'string' ? undefined : pathText(down.held.flatMap((held) => heldPath(held, null)));
}

function takenKinds(model: SlotModel, route: SlotRoute): readonly string[] {
	const landed = concreteKinds(model, landedKinds(model, route));
	const named = namedKindsOf(route);
	if (route.route !== 'nested' || named === undefined) return landed;
	const captured = concreteKinds(model, named);
	return landed.filter((kind) => captured.some((at) => shownAsKind(model, kind, at)));
}

function holdsLayoutAlone(input: GrammarInput, kind: string): boolean {
	const node = modelNode(input.model, kind);
	const slots = shownSlots(input.model, kind);
	if (node?.layout === true) return true;
	return slots.length > 0 ? slots.every((slot) => isLayout(input, kind, slot)) : isLayoutSymbol(input, node?.templateLayout);
}

const isLayoutSymbol = (input: GrammarInput, template: unknown): boolean => isSymbolLayout(template) && modelNode(input.model, template.SYMBOL)?.layout === true;

const SHOWN_KINDS = 8;

export const uncapturedKindsText = ({ names, holder, slot, kinds, line }: Omit<UncapturedKinds, 'entry'> & { readonly line: number }): string => {
	const listed = kinds.length > SHOWN_KINDS ? `${kinds.slice(0, SHOWN_KINDS).join(', ')} and ${kinds.length - SHOWN_KINDS} more` : kinds.join(', ');
	return `the claim at bindings.scm line ${line} reads ${holder}'s ${slot} slot as ${names.map((name) => `@${name}`).join(' and ')}, but the slot also holds ${listed}, which a read would leave out. Capture ${kinds.length === 1 ? 'it' : 'them'}, mark ${kinds.length === 1 ? 'it' : 'them'} @dropped, or bar ${kinds.length === 1 ? 'it' : 'them'} from the claim with #not-kind-eq?`;
};

function stateEmptySlots({ bindings: { emptySlots = [] }, model, vocabulary }: GrammarInput, readEntries: Map<string, ReadEntry[]>): void {
	for (const { owner, name, line } of emptySlots) {
		const forms = formsOf(model, owner).filter((form) => (readEntries.get(form) ?? []).length > 0);
		const refused = (reason: string): Error => new Error(`bindings.scm line ${line}: #set! empty names ${name} of ${owner}, ${reason}`);
		if (forms.length === 0) throw refused('a kind no claim reads');
		for (const form of forms) {
			const entries = readEntries.get(form)!;
			for (const { vocab, slots } of entries) {
				if (!takesLists(vocabulary.slots(vocab).get(name))) throw refused(`and ${vocab} has no list slot of that name`);
				if (slots.some((route) => route.name === name)) throw refused('which the claims of that kind read from its content');
			}
			readEntries.set(form, entries.map((entry) => ({ ...entry, emptySlots: [...(entry.emptySlots ?? []), name] })));
		}
	}
}

export const unwrittenModifierText = ({ kind, modifier, line }: { readonly kind: string; readonly modifier: string; readonly line: number }): string =>
	`the claim on ${kind} at bindings.scm line ${line} reads the modifier ${modifier}, but no builder has a place to write it. Capture the one token or kind that stands for it, or capture what it holds as a slot`;

export const undeclaredSlotText = ({ kind, slot, line }: { readonly kind: string; readonly slot: string; readonly line: number }): string =>
	`the claim on ${kind} at bindings.scm line ${line} reads the slot ${slot}, which the vocabulary does not declare on this path in the features the language composes, so no type shows it. Declare it, compose its feature, or capture it under a name the path has`;

export const unreadSlotText = ({ kind, slot, line }: { readonly kind: string; readonly slot: string; readonly line: number }): string =>
	`the vocabulary requires the slot ${slot} on this path, and the claim on ${kind} at bindings.scm line ${line} does not read it from every ${kind}, so a read can lack what its type promises. Capture it, state it with #set! empty where the kind never holds the list, or declare it optional`;

export function unenteredForms(input: GrammarInput, routes: GrammarRoutes): string[] {
	return input.bindings.claims.flatMap((claim, index) => {
		const owner = claim.kind;
		if (owner === null || owner === WILDCARD) return [];
		return claimFormsOf(input.model, owner, claim, input.vocabulary)
			.filter((form) => form !== owner && parsedForm(input.model)(form))
			.flatMap((form) =>
				readKinds(input.model, form, claim).flatMap(({ kind }) =>
					shownNameOnly(input.model, kind) || (routes.readEntries.get(kind) ?? []).some((e) => e.index === index) || routes.stopped.some((s) => s.kind === kind && s.index === index) ? [] : [kind]
				)
			)
			.map((kind) => `${input.grammar}: ${kind} has no entry for its supertype ${owner}'s claim @${claim.vocab}, so it reads by no path there when no claim of its own holds`);
	});
}
