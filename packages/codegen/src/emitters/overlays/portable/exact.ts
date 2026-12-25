import { type PortableBuildArm, nullaryBuilt, readableModifiers, tableSeats, textBuilt } from '@sittir/model/portable-table';
import { seatReadsOf, slotFactsOf } from '@sittir/model/portable-unread';
import { readableEntries } from '@sittir/common/engine';
import type { PortableCarry } from '@sittir/types';
import { type ModelNode, type SlotModel } from '../../../bindings/facts.ts';
import { type ModelSlot } from '@sittir/model/node-model-portable';
import { derive, levelSlots, type Derivation, type Scalar } from '../../../bindings/derive.ts';
import { capturedKinds, concreteKinds, entryRoutes, exceptOf, guaranteedBy, modelNode, partsOf, readEntriesLookup, seatedKindsOf, valueTokensOf, type ReadEntry, type SeatedKinds } from '../../../bindings/routes.ts';
import { type SlotStep } from '@sittir/model/node-model-portable';
import { stringLiteral as q } from '../../../util/string-literal.ts';
import { fixedTextKinds } from '../../kind-discriminant.ts';
import { findKindEntry } from '../../../compiler/model/kind-discriminant.ts';
import { AbstractAssembledCompound, hasOptionalElements, storageNodeOf } from '../../../compiler/model/node-map.ts';
import { foldNarrowingNameOf, foldNarrowingsOf } from '../../types.ts';
import type { PortableMapInput } from './portable-map.ts';

export function refinedBy(model: SlotModel, entries: readonly ReadEntry[], entry: ReadEntry): (path: readonly SlotStep[]) => readonly string[] {
	const refinements =
		entry.claim.within.length > 0
			? []
			: entries
					.filter(
						(other) =>
							other.refines.includes(entry.vocab) &&
							other.claim.within.length === 0 &&
							other.children.length === 1 &&
							other.pins.length === 0 &&
							other.absent.length === 0 &&
							other.present.length === 0 &&
							other.claim.predicates.length === 0
					)
					.map((other) => guaranteedBy(model, other));
	return (path) => [...new Set(refinements.flatMap((sure) => sure.present(path) ?? []))];
}

export type RawReason = Exclude<PortableCarry['reason'], 'unclaimed' | 'error'>;

export interface RawArm {
	readonly kind: string;
	readonly reasons: readonly RawReason[];
}

export interface ExactSet {
	readonly arms: readonly string[];
	readonly kinds: readonly string[];
	readonly unmapped: readonly string[];
	readonly texts: readonly string[];
	readonly scalars: readonly Scalar[];
	readonly raw: readonly RawArm[];
	readonly narrowings: Readonly<Record<string, readonly (readonly string[])[]>>;
	readonly readers: Readonly<Record<string, readonly string[]>>;
	readonly holes: boolean;
}

export type ExactSlots = ReadonlyMap<string, ReadonlyMap<string, ExactSet>>;

export type ExactArms = ReadonlyMap<string, ExactSlots>;

export interface ExactSets {
	readonly slots: ExactSlots;
	readonly arms: ExactArms;
}

const KIND_REASONS: ReadonlySet<RawReason> = new Set<RawReason>(['modifiers', 'readOnly', 'unread', 'text']);

export const rawGroupOf = (reasons: readonly RawReason[]): 'kind' | 'value' => (reasons.some((reason) => KIND_REASONS.has(reason)) ? 'kind' : 'value');

export interface ExactReads {
	readonly own: Derivation;
	readonly entries: readonly (readonly [kind: string, list: readonly ReadEntry[]])[];
	readonly readPathsOf: (list: readonly ReadEntry[]) => string[];
	readonly placedPathsOf: (list: readonly ReadEntry[], holder?: string) => string[];
	readonly readPaths: ReadonlySet<string>;
	readonly entriesFor: (kind: string) => readonly ReadEntry[] | undefined;
	readonly readerOf: (kind: string) => string | undefined;
	readonly literalTextsOf: (kind: string) => readonly string[] | undefined;
	readonly slotLevelOf: (path: string, slot: string) => string | undefined;
	readonly token: (kind: string) => boolean;
	readonly viewed: readonly string[];
	readonly textPaths: readonly string[];
	readonly viewClassOf: (kind: string) => ViewClass;
	readonly readsIn: (kinds: Iterable<string>, holder?: string) => RouteReads;
	readonly readsHeld: (held: Iterable<readonly [holder: string, kinds: Iterable<string>]>) => RouteReads;
}

export interface RouteReads {
	readonly paths: readonly string[];
	readonly readers: Readonly<Record<string, readonly string[]>>;
	readonly texts: readonly string[];
	readonly unmapped: readonly string[];
	readonly varies: boolean;
	readonly claimed: readonly string[];
	readonly kept: readonly string[];
}

export type ViewClass = 'text' | 'claimed' | 'refined' | 'never' | 'token' | 'varies' | 'container' | 'unmapped';

export function exactReadsOf({ routes, input, nodeMap, kindEntries, readTest, covered }: PortableMapInput): ExactReads {
	const typed = (kind: string): boolean => findKindEntry(kindEntries, kind) !== undefined;
	const { model } = input;
	const own = derive([input]);
	const nodeOf = (kind: string): ModelNode | undefined => modelNode(model, kind);
	const entries = [...routes.readEntries].filter(([, list]) => list.length > 0).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
	const readPathsOf = (list: readonly ReadEntry[]): string[] => [
		...new Set(readableEntries(list.map((entry) => ({ entry, path: entry.vocab, refines: entry.refines, within: entry.claim.within, test: readTest(entry) }))).flatMap(({ entry, path }) => (covered.has(entry) ? [] : [path])))
	];
	const placedPathsOf = (list: readonly ReadEntry[], holder?: string): string[] => [
		...new Set(list.flatMap((entry) => (entry.claim.within.length === 0 || covered.has(entry) || (holder !== undefined && entry.claim.within[0] !== holder) ? [] : [entry.vocab])))
	];
	const readable = entries.filter(([kind]) => (nodeOf(kind)?.subtypes.length ?? 0) === 0);
	const readPaths = new Set(readable.flatMap(([, list]) => readPathsOf(list)));
	const entriesFor = readEntriesLookup(routes, model);
	const claimantOf = new Map([...routes.readEntries].map(([kind, list]) => [list, kind] as const));
	const readerOf = (kind: string): string | undefined => {
		const list = entriesFor(kind);
		return list === undefined ? undefined : claimantOf.get(list);
	};
	const fixedText = new Map(fixedTextKinds(nodeMap, kindEntries));
	const literalTextsOf = (kind: string): readonly string[] | undefined => {
		const node = nodeOf(kind);
		if (node?.modelType === 'enum') return node.enumMembers.map((m) => m.text);
		const text = fixedText.get(kind) ?? node?.text;
		return text === null || text === undefined ? undefined : [text];
	};
	const slotLevelOf = (path: string, slot: string): string | undefined => {
		if (levelSlots(own, path).has(slot)) return path;
		const parent = own.refinements.get(path)?.parent ?? (path.includes('.') ? path.slice(0, path.lastIndexOf('.')) : undefined);
		return parent === undefined ? undefined : slotLevelOf(parent, slot);
	};
	const token = (kind: string): boolean => nodeOf(kind)?.modelType === 'enum' || fixedText.has(kind);
	const literals = valueTokensOf(routes, fixedText);
	const textual = (kind: string): boolean => token(kind) && !literals.has(kind);
	const claimersOf = new Map<string, string[]>();
	for (const [kind, list] of entries) for (const e of list) (claimersOf.get(e.vocab) ?? claimersOf.set(e.vocab, []).get(e.vocab)!).push(kind);
	const claimed = [...claimersOf.keys()].sort();
	const viewed = claimed.filter((path) => claimersOf.get(path)!.some((kind) => !textual(kind)));
	const textPaths = claimed.filter((path) => claimersOf.get(path)!.some(textual));
	const varies = (kind: string): boolean => {
		const node = nodeOf(kind);
		return node !== undefined && node.modelType !== 'enum' && (node.pattern !== null || input.textTokens.has(kind)) && !fixedText.has(kind);
	};
	const unclaimed = new Set(input.bindings.unclaimed.map((u) => u.kind));
	const viewClassOf = (kind: string): ViewClass => {
		if (textual(kind)) return 'text';
		const unwrap = routes.containers.get(kind);
		if (entriesFor(kind) !== undefined) return unwrap?.refined === true ? 'refined' : 'claimed';
		if (unclaimed.has(kind)) return 'never';
		if (literalTextsOf(kind) !== undefined) return 'token';
		if (varies(kind)) return 'varies';
		return unwrap !== undefined ? 'container' : 'unmapped';
	};
	const losesItsSlots = (container: string): boolean => {
		const { slot: held, slots = [], kinds, terminals } = routes.containers.get(container)!;
		if (slots.length === 0) return false;
		const claimed = (entriesFor(container) ?? []).flatMap((entry) => {
			const sure = guaranteedBy(model, entry);
			if (!slots.every(({ slot }) => sure.present([{ owner: container, slot: slot.name }]) !== undefined)) return [];
			return entryRoutes(entry).flatMap((route) => (route.route === 'slot' && route.slot.name === held ? [route.slot] : []));
		});
		const taken = new Set(claimed.flatMap((slot) => concreteKinds(model, slot.kinds)));
		const element = readsIn(concreteKinds(model, kinds).filter((kind) => !taken.has(kind)), container);
		return terminals.some((text) => !claimed.some((slot) => slot.terminals.includes(text))) || element.texts.length > 0 || element.varies || element.paths.some((path) => slots.some(({ name }) => !input.vocabulary.slots(path).has(name)));
	};
	const readsHeld = (held: Iterable<readonly [holder: string, kinds: Iterable<string>]>): RouteReads => {
		const readers = new Map<string, Set<string>>();
		const readAs = (path: string, kind: string): void => void (readers.get(path) ?? readers.set(path, new Set()).get(path)!).add(readerOf(kind)!);
		const texts = new Set<string>();
		const unmapped = new Set<string>();
		const claimed = new Set<string>();
		const kept = new Set<string>();
		const seen = new Set<string>();
		let varying = false;
		const visit = (kinds: Iterable<string>, holder: string): void => {
			for (const kind of concreteKinds(model, [...kinds])) {
				const node = nodeOf(kind);
				const at = `${holder} ${kind}`;
				if (node === undefined || !typed(kind) || seen.has(at)) continue;
				seen.add(at);
				if (node.modelType === 'enum') visit(node.enumMembers.map((m) => m.kind), holder);
				const view = viewClassOf(kind);
				if (entriesFor(kind) !== undefined) claimed.add(kind);
				if (view === 'claimed' || view === 'refined') for (const path of [...readPathsOf(entriesFor(kind)!), ...placedPathsOf(entriesFor(kind)!, holder)]) readAs(path, kind);
				if (view === 'text' || view === 'token') for (const text of literalTextsOf(kind) ?? []) texts.add(text);
				if (view === 'text') for (const path of readPathsOf(entriesFor(kind) ?? [])) readAs(path, kind);
				if (view === 'unmapped') unmapped.add(kind);
				if (view === 'varies') varying = true;
				if (view === 'refined' || view === 'container') {
					const unwrap = routes.containers.get(kind)!;
					for (const text of unwrap.terminals) texts.add(text);
					visit(unwrap.kinds, kind);
					if (losesItsSlots(kind)) kept.add(kind);
				}
			}
		};
		for (const [holder, kinds] of held) visit(kinds, holder);
		return { kept: [...kept].sort(), paths: [...readers.keys()].sort(), readers: Object.fromEntries([...readers].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([path, kinds]) => [path, [...kinds].sort()])), texts: [...texts].sort(), unmapped: [...unmapped].sort(), varies: varying, claimed: [...claimed].sort() };
	};
	const readsIn = (kinds: Iterable<string>, holder = ''): RouteReads => readsHeld([[holder, kinds]]);
	return { own, entries, readPathsOf, placedPathsOf, readPaths, entriesFor, readerOf, literalTextsOf, slotLevelOf, token, viewed, textPaths, viewClassOf, readsIn, readsHeld };
}

export function exactSetsOf(input: PortableMapInput, reads: ExactReads = exactReadsOf(input)): ExactSets {
	const { routes, input: grammarInput, nodeMap, kindEntries, table, claims, presetCarried, totalIntegerReads, freeTextClosedBy, modifiers: flags } = input;
	const { model, vocabulary } = grammarInput;
	const { own, readPaths, entriesFor, readPathsOf, placedPathsOf, literalTextsOf, slotLevelOf, readsIn, readsHeld, viewClassOf } = reads;
	const nodeOf = (kind: string): ModelNode | undefined => modelNode(model, kind);
	const idOf = (kind: string): number | undefined => findKindEntry(kindEntries, kind)?.id;
	const token = (kind: string): boolean => nodeOf(kind)?.modelType === 'enum' || literalTextsOf(kind) !== undefined;
	const armsOfKind = (kind: string): readonly (readonly [path: string, arm: PortableBuildArm])[] => {
		const id = idOf(kind);
		const list = entriesFor(kind);
		if (id === undefined || list === undefined) return [];
		return readPathsOf(list).flatMap((path) => (table.paths[path]?.arms ?? []).flatMap((arm) => (arm.kind === id ? [[path, arm] as const] : [])));
	};
	const reached = (kind: string): ReadonlySet<string> => {
		const out = new Set<string>();
		for (const entry of entriesFor(kind) ?? []) {
			for (const route of entryRoutes(entry)) if (route.modifier !== true) for (const step of route.path ?? []) if (step.owner === kind) out.add(step.slot);
			for (const slot of [...entry.pins.map((pin) => pin.slot), ...entry.absent, ...entry.present]) out.add(slot);
		}
		return out;
	};
	const fixedIds = new Set(fixedTextKinds(nodeMap, kindEntries).flatMap(([kind]) => idOf(kind) ?? []));
	const heldWith = new Set(tableSeats(table).flatMap((seat) => ((seat.within?.at(-1)?.slots?.length ?? 0) > 0 ? [seat.at[0]] : [])));
	const { unreadInArm } = seatReadsOf({
		folds: table.folds ?? {},
		...slotFactsOf(table.slots),
		arms: Object.values(table.paths).flatMap((path) => path.arms),
		claimsOf: (kind) => claims.get(kind) ?? [],
		tellsText: (kind) => !fixedIds.has(kind) && table.delimiters?.[kind]?.meaning.length !== 0,
		readWhole: (kind) => heldWith.has(kind)
	});
	const reasonsCache = new Map<string, readonly RawReason[]>();
	const reasonsOf = (kind: string): readonly RawReason[] => {
		const cached = reasonsCache.get(kind);
		if (cached !== undefined) return cached;
		const node = nodeOf(kind);
		const id = idOf(kind);
		const arms = armsOfKind(kind).filter(([, arm]) => arm.literal === undefined);
		const out: RawReason[] = [];
		if (node === undefined || id === undefined || token(kind)) {
			reasonsCache.set(kind, out);
			return out;
		}
		const through = node.textLeavesThrough;
		if (through.length > 0 && node.slots.every((slot) => concreteKinds(model, slot.kinds).every((k) => through.includes(k)))) {
			const leaves = [...new Set(through.flatMap(reasonsOf))];
			reasonsCache.set(kind, leaves);
			return leaves;
		}
		const held = node.slots.flatMap((slot) => concreteKinds(model, slot.kinds));
		if (table.tokens?.[id] !== undefined) out.push('opaque');
		if (held.some((k) => { const held = idOf(k); return held !== undefined && table.delimiters?.[held]?.readOnly !== undefined; })) out.push('readOnly');
		const structural = arms.map(([, arm]) => arm);
		if ((entriesFor(kind) ?? []).some((entry) => presetCarried.has(entry))) out.push('preset');
		const unshaped = readPathsOf(entriesFor(kind) ?? []).some((path) => {
			const read = table.paths[path];
			const own = (read?.arms ?? []).filter((arm) => arm.kind === id && arm.literal === undefined);
			return read?.scalar === true && own.some((arm) => arm.carriesNode !== true) && own.every((arm) => arm.scalar === undefined);
		});
		if (unshaped || structural.some((arm) => arm.scalar !== undefined && (arm.scalar === 'float' || !totalIntegerReads.has(arm.kind)))) out.push('scalar');
		const builtWhole = structural.length > 0 && structural.every((arm) => nullaryBuilt(table, arm));
		const readsText = !builtWhole && (node.slots.length === 0 || (structural.length > 0 && structural.every((arm) => (arm.slots.length === 0 && arm.seated !== undefined) || textBuilt(table, arm))));
		if (readsText && !structural.every((arm) => textBuilt(table, arm))) out.push('text');
		const readable = new Set(structural.flatMap(readableModifiers));
		if ((flags.get(kind) ?? []).some((flag) => !readable.has(flag))) out.push('modifiers');
		const touched = reached(kind);
		if (structural.length > 0 && (node.slots.some((slot) => !touched.has(slot.name) && concreteKinds(model, slot.kinds).some((k) => !token(k))) || arms.some(([path, arm]) => unreadInArm(path, arm).length > 0))) out.push('unread');
		reasonsCache.set(kind, out);
		return out;
	};
	const carried = new Map<string, Map<string, { readonly slot: ModelSlot; readonly readers: readonly string[] }[]>>();
	for (const [container, unwrap] of routes.containers)
		if ((unwrap.slots?.length ?? 0) > 0)
			for (const [path, readers] of Object.entries(readsIn(unwrap.kinds, container).readers))
				for (const { name, slot } of unwrap.slots!) {
					const at = carried.get(path) ?? carried.set(path, new Map()).get(path)!;
					at.set(name, [...(at.get(name) ?? []), { slot, readers }]);
				}
	const parts = partsOf(routes);
	const seatedIn = (seated: SeatedKinds, holder: string, kind: string, texts: Set<string>): readonly (readonly [holder: string, kind: string])[] => {
		const named = new Set(concreteKinds(model, 'only' in seated ? seated.only : seated.apart));
		const visit = (at: string, held: string, seen: ReadonlySet<string>): readonly (readonly [string, string])[] =>
			concreteKinds(model, [held]).flatMap((item) => {
				if (seen.has(item)) return [];
				if (named.has(item)) return 'only' in seated ? [[at, item] as const] : [];
				const view = viewClassOf(item);
				const unwrap = view === 'container' || (view === 'refined' && 'only' in seated) ? routes.containers.get(item) : undefined;
				if (unwrap === undefined || (unwrap.slots?.length ?? 0) > 0) return 'only' in seated ? [] : [[at, item] as const];
				if ('apart' in seated) for (const text of unwrap.terminals) texts.add(text);
				return unwrap.kinds.flatMap((inner) => visit(item, inner, new Set([...seen, item])));
			});
		return visit(holder, kind, new Set());
	};
	const takesHoles = ({ owner, slot }: SlotStep): boolean => {
		const node = nodeMap.nodes.get(owner);
		const held = node === undefined ? undefined : storageNodeOf(node);
		return held instanceof AbstractAssembledCompound && held.slots.some((at) => at.name === slot && hasOptionalElements(at));
	};
	const routeKinds = (
		path: string,
		name: string,
		reader?: string
	): { readonly kinds: readonly string[]; readonly texts: readonly string[]; readonly interior: boolean; readonly holes: boolean; readonly parts: readonly string[]; readonly owned: ReadonlyMap<string, ReadonlySet<string>> } => {
		const slots = (carried.get(path)?.get(name) ?? []).flatMap(({ slot, readers }) => (reader === undefined || readers.includes(reader) ? [slot] : []));
		const kinds = new Set<string>(slots.flatMap((slot) => slot.kinds));
		const heldParts = new Set<string>();
		const owned = new Map<string, Set<string>>([['', new Set(slots.flatMap((slot) => slot.kinds))]]);
		const texts = new Set<string>(slots.flatMap((slot) => slot.terminals));
		let interior = false;
		let holes = false;
		for (const [kind, list] of routes.readEntries)
			for (const entry of reader === undefined || reader === kind ? list : []) {
				if (entry.vocab !== path) continue;
				const closes = new Set(freeTextClosedBy.get(entry) ?? []);
				const sure = guaranteedBy(model, entry);
				const refined = refinedBy(model, list, entry);
				for (const route of entry.slots) {
					if (route.name !== name || route.modifier === true) continue;
					const except = new Set(exceptOf(route));
					const slotKinds = route.route === 'kind' ? [route.kind] : route.route === 'slot' || route.route === 'nested' ? (route.slot?.kinds ?? []).filter((k) => !except.has(k)) : [];
					const last = route.path?.at(-1);
					const owner = last === undefined ? undefined : modelNode(model, last.owner);
					if (last !== undefined && takesHoles(last)) holes = true;
					const lexed = owner?.modelType === 'lexedPattern' ? owner.slots.find((at) => at.name === last?.slot) : undefined;
					if (owner?.modelType === 'lexedPattern' && lexed?.storage !== 'boolean' && lexed?.fixedTokens !== true) {
						const part = parts.get(owner.kind);
						if (part === undefined) interior = true;
						else heldParts.add(part);
					}
					const pinned = route.route === 'nested' ? capturedKinds(route) : null;
					const held = new Set(concreteKinds(model, slotKinds));
					const tested = route.path === undefined ? undefined : sure.present(route.path);
					const narrowed = tested !== undefined && tested.length > 0;
					const read = narrowed ? tested.filter((at) => held.has(at)) : pinned === null ? slotKinds : concreteKinds(model, pinned).filter((at) => held.has(at));
					const taken = new Set(route.path === undefined ? [] : refined(route.path));
					const unrefined = taken.size === 0 ? read : concreteKinds(model, read).filter((at) => !taken.has(at));
					const seated = seatedKindsOf(route, slotKinds);
					const own = (holder: string, k: string): void => void (owned.get(holder) ?? owned.set(holder, new Set()).get(holder)!).add(k);
					for (const k of unrefined)
						if (!closes.has(nodeOf(k)?.kind ?? k)) {
							kinds.add(k);
							if (seated === undefined) own(last?.owner ?? '', k);
							else for (const [holder, item] of seatedIn(seated, last?.owner ?? '', k, texts)) own(holder, item);
						}
					if (!narrowed && pinned === null && route.route === 'slot') for (const text of route.slot.terminals) texts.add(text);
				}
			}
		return { kinds: [...kinds].sort(), texts: [...texts].sort(), interior, holes, parts: [...heldParts].sort(), owned };
	};
	const narrowing = foldNarrowingsOf(nodeMap, kindEntries);
	const emptied: string[] = [];
	const narrowedNameOf = (kind: string): string | null | undefined => {
		const node = nodeMap.nodes.get(kind);
		if (node?.foldedInto === undefined) return undefined;
		return narrowing.has(node) ? foldNarrowingNameOf(node) : null;
	};
	const narrowedMembers = new Map([...narrowing.keys()].map((member) => [foldNarrowingNameOf(member), member] as const));
	const admittedBy = (name: string, accessor: string): ReadonlySet<string> => {
		const held = modelNode(model, narrowedMembers.get(name)!.kind)?.slots.find((slot) => slot.propertyName === accessor);
		return new Set(held === undefined ? [''] : [...concreteKinds(model, held.kinds), ...held.terminals.map((text) => q(text)), ...(held.required ? [] : [''])]);
	};
	const intersect = (names: readonly string[]): boolean =>
		[...new Set(names.flatMap((name) => narrowing.get(narrowedMembers.get(name)!)!.map(([accessor]) => accessor)))].every(
			(accessor) =>
				!names.some((name) => modelNode(model, narrowedMembers.get(name)!.kind)?.slots.find((slot) => slot.propertyName === accessor)?.multiple === true) &&
				names.map((name) => admittedBy(name, accessor)).reduce((held, next) => new Set([...held].filter((key) => next.has(key)))).size > 0
		);
	const admittedByEvery = (owners: readonly (readonly string[])[]): (readonly string[])[] => {
		const combos = [
			...new Map(owners.reduce<(readonly string[])[]>((held, names) => held.flatMap((combo) => names.map((name) => [...new Set([...combo, name])].sort())), [[]]).map((combo) => [combo.join(' & '), combo] as const)).values()
		];
		return combos
			.filter((combo) => !combos.some((other) => other.length < combo.length && other.every((name) => combo.includes(name))))
			.filter((combo) => combo.length === 1 || intersect(combo))
			.sort((a, b) => (a.join(' & ') < b.join(' & ') ? -1 : 1));
	};
	const narrowingsAt = (owned: ReadonlyMap<string, ReadonlySet<string>>): Readonly<Record<string, readonly (readonly string[])[]>> => {
		const byChild = new Map<string, Map<string, readonly string[] | null>>();
		const positions = new Map<string, ReadonlySet<string>>();
		const unwrapped = new Set<string>();
		const place = (owner: string, kinds: Iterable<string>): void => {
			const held = new Set(concreteKinds(model, [...kinds]));
			positions.set(owner, new Set([...(positions.get(owner) ?? []), ...held]));
			for (const kind of held) {
				const view = viewClassOf(kind);
				if ((view === 'refined' || view === 'container') && !unwrapped.has(kind)) {
					unwrapped.add(kind);
					place(kind, routes.containers.get(kind)!.kinds);
				}
			}
		};
		for (const [owner, kinds] of owned) place(owner, kinds);
		for (const [owner, kinds] of positions) {
			const at = new Map<string, Set<string> | null>();
			for (const kind of kinds) {
				const name = narrowedNameOf(kind);
				if (name === undefined) continue;
				const claims = entriesFor(kind) ?? [];
				for (const child of unwrapped.has(kind) ? [...readPathsOf(claims), ...placedPathsOf(claims, owner)] : readsIn([kind], owner).paths) {
					const held = at.get(child);
					at.set(child, name === null || held === null ? null : new Set([...(held ?? []), name]));
				}
			}
			for (const [child, names] of at) (byChild.get(child) ?? byChild.set(child, new Map()).get(child)!).set(owner, names === null ? null : [...names].sort());
		}
		return Object.fromEntries(
			[...byChild].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).flatMap(([child, owners]) => {
				const constrained = [...owners.values()].filter((names): names is readonly string[] => names !== null);
				return constrained.length === 0 ? [] : [[child, admittedByEvery(constrained)] as const];
			})
		);
	};
	const takesNothing = ({ kinds, texts, scalars, unmapped, narrowings }: ExactSet): boolean =>
		Object.values(narrowings).some((admitted) => admitted.length === 0) &&
		texts.length + scalars.length + unmapped.length === 0 &&
		kinds.every((child) => narrowings[child]?.length === 0 && (table.paths[child]?.arms ?? []).length === 0);
	const rawAt = (claimed: readonly string[]): readonly RawArm[] =>
		claimed.flatMap((kind) => {
			const reasons = reasonsOf(kind);
			return reasons.length === 0 ? [] : [{ kind, reasons }];
		});
	const claimed = new Set([...routes.readEntries.values()].flatMap((list) => list.map((entry) => entry.vocab)));
	const setAt = (path: string, slot: string, reader?: string): ExactSet | undefined => {
		const level = slotLevelOf(path, slot);
		const { kinds: routed, texts: terminals, interior, holes, parts: held, owned } = routeKinds(path, slot, reader);
		if ((level === undefined || reader !== undefined) && routed.length === 0 && terminals.length === 0 && !interior && held.length === 0) return undefined;
		const arms = level === undefined ? [] : [...levelSlots(own, level).get(slot)!.kinds];
		const read = readsHeld(owned);
		const admitsNull = vocabulary.kinds.has(path) && vocabulary.slots(path).get(slot)?.admitsNull === true;
		const unmapped = read.unmapped.map((kind) => `${grammarInput.grammar}:${kind}`);
		const scalars: readonly Scalar[] = interior || read.varies ? ['string'] : [];
		return { arms, kinds: [...new Set([...read.paths, ...held])].sort(), unmapped: [...new Set(unmapped)].sort(), texts: [...new Set([...read.texts, ...terminals])].sort(), scalars, raw: [...rawAt(read.claimed), ...read.kept.map((kind): RawArm => ({ kind, reasons: ['unread'] }))], narrowings: narrowingsAt(owned), readers: read.readers, holes: holes && admitsNull };
	};
	const slots = new Map<string, Map<string, ExactSet>>();
	for (const path of [...vocabulary.kinds.keys()].filter((p) => readPaths.has(p) || claimed.has(p)).sort())
		for (const [slot, declared] of vocabulary.slots(path)) {
			if (declared.modifier) continue;
			const set = setAt(path, slot);
			if (set === undefined) continue;
			if (takesNothing(set)) emptied.push(`${path}.${slot} holds ${set.kinds.join(', ')}`);
			(slots.get(path) ?? slots.set(path, new Map()).get(path)!).set(slot, set);
		}
	if (emptied.length > 0) throw new Error(`portable: a slot has nothing to take, since no node of a fold it holds fits every one of its kinds and no arm builds a structure of it: ${emptied.join('; ')}`);
	const readers = new Map<string, Set<string>>();
	for (const sets of slots.values())
		for (const set of sets.values()) for (const [path, kinds] of Object.entries(set.readers)) for (const kind of kinds) (readers.get(path) ?? readers.set(path, new Set()).get(path)!).add(kind);
	const arms = new Map(
		[...readers].flatMap(([path, kinds]): [string, ExactSlots][] =>
			kinds.size < 2 || !slots.has(path)
				? []
				: [[path, new Map([...kinds].sort().map((kind) => [kind, new Map([...slots.get(path)!.keys()].flatMap((slot) => [[slot, setAt(path, slot, kind)] as const].filter((at): at is readonly [string, ExactSet] => at[1] !== undefined)))] as const))]]
		)
	);
	return { slots, arms };
}

