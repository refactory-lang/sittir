import type { PortableSpelledFact, PortableSpelling } from '@semmetree/model/portable-table';
import { emitShapeFailure } from '../../../compiler/diagnostics/emit-diagnostics.ts';
import type { ModelSlot, SlotSelector } from '@semmetree/model/node-model-portable';
import type { CaptureSite, SlotModel } from '../../../bindings/facts.ts';
import { camel } from '../../../bindings/names.ts';
import { shownSlots, slotFor, type GrammarRoutes, type ReadEntry, type SlotRoute } from '../../../bindings/routes.ts';
import { EMPTY, type Body, type IfNode } from '@semmetree/model/render-body';
import { armTests } from '../../render-body.ts';
import type { PortableFactRecord } from './read-tests.ts';

interface Spelled {
	readonly kind: string;
	readonly item: Record<string, unknown>;
	readonly slots: Map<string, string | Spelled | null>;
	readonly absent: Set<string>;
	value?: string;
}

const WORD = /[\p{L}\p{N}_]/u;

function takenBody(spelled: Spelled, { arms, fallback }: IfNode, refuse: (why: string) => never): Body {
	const taken = arms.find((arm) => armTests(arm).some((name) => spelled.slots.has(name)));
	if (taken === undefined) return fallback ?? EMPTY;
	return taken.kinds === undefined ? taken.body : refuse(`${spelled.kind}'s render body tests the kind its ${taken.test} holds`);
}

function spelledPieces(spelled: Spelled, bodyOf: (kind: string) => Body | undefined, refuse: (why: string) => never): readonly (string | null)[] {
	if (spelled.slots.size === 0) return [spelled.value ?? refuse(`its item ${spelled.kind} states neither a text nor a slot`)];
	const pieces: (string | null)[] = [];
	const placed = new Set<string>();
	const spell = (body: Body): void => {
		for (const part of body) {
			if (part.kind === 'seam') continue;
			if (part.kind === 'text') pieces.push(part.text);
			else if (part.kind === 'if') spell(takenBody(spelled, part, refuse));
			else if (part.kind === 'slot') {
				const value = spelled.slots.get(part.name);
				if (value === undefined) continue;
				placed.add(part.name);
				pieces.push(...valuePieces(value, bodyOf, refuse));
			} else refuse(`${spelled.kind}'s render body has a ${part.kind} part, which spells no one text`);
		}
	};
	spell(bodyOf(spelled.kind) ?? refuse(`${spelled.kind}, a kind its item holds, has no render body`));
	const unplaced = [...spelled.slots.keys()].filter((name) => !placed.has(name));
	if (unplaced.length > 0) refuse(`${spelled.kind}'s render body places no ${unplaced.join(', ')}`);
	return pieces;
}

const valuePieces = (value: string | Spelled | null, bodyOf: (kind: string) => Body | undefined, refuse: (why: string) => never): readonly (string | null)[] =>
	value !== null && typeof value === 'object' ? spelledPieces(value, bodyOf, refuse) : [value];

function refuseUnstated({ kind, slots, absent }: Spelled, routesOf: (kind: string) => readonly { readonly slot: string; readonly route: SlotRoute }[], refuse: (why: string) => never): void {
	const unstated = routesOf(kind).find(({ slot }) => !slots.has(slot) && !absent.has(slot));
	if (unstated !== undefined) refuse(`its tests neither state nor negate ${kind}'s ${unstated.slot}, so an item that holds one would build back without it`);
	for (const held of slots.values()) if (held !== null && typeof held === 'object') refuseUnstated(held, routesOf, refuse);
}

function spelledText(kind: string, spelled: readonly (string | null)[], refuse: (why: string) => never): readonly string[] {
	const pieces = spelled.filter((piece) => piece !== '');
	for (let i = 1; i < pieces.length; i++) {
		const [before, after] = [pieces[i - 1]!, pieces[i]!];
		if (before !== null && after !== null && WORD.test(before.at(-1)!) && WORD.test(after[0]!)) refuse(`${kind} spells ${JSON.stringify(before)} and ${JSON.stringify(after)} with no gap between them`);
	}
	return pieces.reduce<string[]>((parts, piece) => (piece === null ? [...parts, ''] : [...parts.slice(0, -1), parts.at(-1)! + piece]), ['']);
}

export function portableSpellingOf(entry: ReadEntry, model: SlotModel, routes: GrammarRoutes, bodyOf: (kind: string) => Body | undefined): PortableSpelling {
	const refuse = (why: string): never => {
		throw emitShapeFailure({ code: 'portable-vocabulary-mismatch', ownerKind: entry.kind, message: `${entry.kind} as ${entry.vocab} is a fact ${entry.stated === undefined ? 'its container' : 'an item of its own list'} spells, but ${why}`, details: { vocab: entry.vocab } });
	};
	const vocabOf = (kind: string): string => routes.vocabOf.get(kind) ?? refuse(`${kind}, a kind its item holds, reads as no path`);
	const routesOf = (holder: string): readonly { readonly slot: string; readonly route: SlotRoute }[] =>
		(routes.readEntries.get(holder)?.find((other) => other.vocab === routes.vocabOf.get(holder))?.slots ?? []).flatMap((route) => {
			const last = route.path?.at(-1);
			return last?.owner === holder ? [{ slot: last.slot, route }] : [];
		});
	const slotNameOf = (holder: string, slot: string): string => {
		const named = routesOf(holder).find((candidate) => candidate.route.route === 'slot' && candidate.slot === slot);
		return named?.route.name ?? refuse(`${holder}'s ${slot}, a slot its item spells, is no slot of ${holder}'s path`);
	};
	const ofContainer = <T extends { readonly subject: CaptureSite | null }>(tests: readonly T[]): readonly T[] => tests.filter(({ subject }) => subject?.up === 1);
	const { predicates: placed, children } = entry.stated ?? { predicates: ofContainer(entry.claim.predicates), children: ofContainer(entry.children) };
	const [held, element] = placed[0]?.subject?.down ?? [];
	const wrapper = held?.kind ?? refuse('its tests name no kind of item');
	const through = !routes.vocabOf.has(wrapper) && element?.kind != null;
	const itemKind = through ? element!.kind! : wrapper;
	const reached = through ? 2 : 1;
	const holding = (kind: string): Spelled => ({ kind, item: { $path: vocabOf(kind) }, slots: new Map(), absent: new Set() });
	const slotAt = (at: Spelled, selector: SlotSelector): ModelSlot => slotFor(model, shownSlots(model, at.kind), selector) ?? refuse(`no slot of ${at.kind} holds what it tests`);
	const enter = (at: Spelled, selector: SlotSelector): Spelled => {
		const slot = slotAt(at, selector);
		const held = at.slots.get(slot.name);
		if (held !== null && typeof held === 'object') return held;
		const nested = holding(selector.kind ?? (slot.kinds.length === 1 ? slot.kinds[0]! : refuse(`${at.kind}'s ${slot.name} holds more than one kind`)));
		at.slots.set(slot.name, nested);
		at.item[slotNameOf(at.kind, slot.name)] = nested.item;
		return nested;
	};
	const spelled = holding(itemKind);
	const holes: Record<string, string[]> = {};
	for (const predicate of placed) {
		const steps = predicate.subject!.down;
		if (steps[0]?.kind !== wrapper || (through && steps[1]?.kind !== itemKind)) refuse('its tests reach more than one kind of item');
		const down = steps.slice(reached);
		const [argument] = predicate.arguments;
		if (predicate.operator !== 'eq' || argument === undefined || predicate.arguments.length > 1) return refuse(`#${predicate.operator}? spells no text`);
		const last = down.at(-1);
		if (last === undefined) {
			const text = 'text' in argument ? argument.text : refuse("its item's own text is a capture");
			spelled.item.$value = text;
			spelled.value = text;
			continue;
		}
		const at = down.slice(0, -1).reduce(enter, spelled);
		const slot = slotAt(at, last);
		if ('text' in argument) {
			at.item[slotNameOf(at.kind, slot.name)] = argument.text;
			at.slots.set(slot.name, argument.text);
		} else {
			holes[camel(argument.capture)] = down.map((selector, i) => {
				const holder = down.slice(0, i).reduce(enter, spelled);
				return slotNameOf(holder.kind, slotAt(holder, selector).name);
			});
			at.slots.set(slot.name, null);
		}
	}
	for (const child of children) {
		const down = 'absent' in child ? child.subject.down.slice(reached) : [];
		const field = down.at(-1);
		if (field === undefined) continue;
		const at = down.slice(0, -1).reduce(enter, spelled);
		at.absent.add(slotAt(at, field).name);
	}
	refuseUnstated(spelled, routesOf, refuse);
	const [entered, ...others] = through ? [] : spelled.slots.values();
	const pieces = entered === undefined || others.length > 0 ? spelledPieces(spelled, bodyOf, refuse) : valuePieces(entered, bodyOf, refuse);
	return { item: spelled.item as PortableSpelling['item'], ...(Object.keys(holes).length === 0 ? {} : { holes }), text: spelledText(itemKind, pieces, refuse) };
}

export function portableSpelledFactOf(fact: PortableFactRecord, entries: readonly ReadEntry[], model: SlotModel, routes: GrammarRoutes, bodyOf: (kind: string) => Body | undefined): PortableSpelledFact {
	const spellings = new Map(entries.map((entry) => portableSpellingOf(entry, model, routes, bodyOf)).map((spelling) => [JSON.stringify(spelling), spelling]));
	return { name: fact.name, ...(fact.modifier === undefined ? {} : { modifier: fact.modifier }), slot: fact.slot, spellings: [...spellings.values()] };
}
