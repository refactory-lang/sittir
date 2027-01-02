import { type HoledSeat, type PortableBranch, type PortableBuildArm, type PortableBuildPath, type PortableBuildTable, type PortableCallShape, type PortableContainer, type PortableDelimiterToken, type PortableHeldSlot, type PortableKeyedMount, type PortableModifierStep, type PortableNameParts, type PortableMount, type PortableMountCall, type PortablePickTest, type PortablePreset, type PortableReadTexts, type PortableSeat, type PortableSlotRoute, type PortableSlotStep, type PortableSlotText, type PortableSpelledFact, type PortableTemplate, type PortableValueBuild, builtModifiers, builtSlots, builtSteps, containerSlots, takesTextValue, textBuilt } from '@semmetree/model/portable-table';
import { QUALIFIED, QUALIFIED_SLOTS, SIMPLE, defaultNameParts } from '../../../compiler/model/name-text.ts';
import { asciiJson } from '../../../util/generated-source.ts';
import { compareOrdinal } from '../../../util/ordinal.ts';
import { kindsWithWrappers, wrapperSeats } from '@semmetree/model/portable-seats';
import { armReadsSlots, type SlotClaim, slotClaimsOf } from '@semmetree/model/portable-unread';
import type { PortableCondition } from '@semmetree/model/portable-read-table';
import type { QueryPlan, QuerySubject } from '@semmetree/types';
import type { AnyRule } from '@semmetree/model/rule';
import { emitShapeFailure } from '../../../compiler/diagnostics/emit-diagnostics.ts';
import { Delimiter } from '@semmetree/model/delimiter';
import { isParserHiddenName } from '@semmetree/model/rule-patterns';
import { modifierFormOf } from '@semmetree/model/portable-forms';
import { buildsOnlyItem, holdsList, reachApart } from '@semmetree/model/portable-seats';
import { holds } from '@semmetree/model/plan-holds';
import { portablePathHasFacts, readableEntries } from '../../../bindings/read-entries.ts';
import type { ChildTest, GrammarRoutes, SlotRoute, ReadEntry, UnreadTokens } from '../../../bindings/routes.ts';
import type { SlotStep } from '@semmetree/model/node-model-portable';
import { capturedKinds, concreteKinds, entryRoutes, exceptOf, guaranteedBy, modelNode, mountHoldersOf, namedKindsOf, partsOf, guardedOf, portableClaims, seatedKindsOf, shownSlots, spelledMemberText, VALUE, valueTokensOf, type Guaranteed, type MountHolder } from '../../../bindings/routes.ts';
import { testedFormsOf, type TestedForm } from './tested-forms.ts';
import { slotSubjectOf, tableReadEntries, type PortableFactRecord } from './read-tests.ts';
import { portableSpelledFactOf } from './spelled-facts.ts';
import { renderBodyOf } from '../../templates.ts';
import type { Body } from '@semmetree/model/render-body';
import { nodeSlotNumbers, nodeSlotShapeOf } from '../../render-module.ts';
import type { ClaimFact, SlotModel, TemplateFact } from '../../../bindings/facts.ts';
import type { ModelMount, ModelSlot } from '@semmetree/model/node-model-portable';
import type { VocabularyScalar } from '../../../bindings/vocabulary.ts';
import type { NodeMap } from '../../../compiler/types.ts';
import { forwardedTargetKind } from '../../../compiler/model/shared.ts';
import { CHOICE, SEQ, STRING } from '@semmetree/model/rule-types'; // @rule-type-consts
import { AbstractAssembledCompound, AssembledLexedPattern, AssembledPattern, AssembledSupertype, AssembledBranch, AssembledEnvelope, buildableMembersOf, hasOptionalElements, holdsFixedText, isDelimiterToken, isMergeDisplay, isMultiple, isNodeRef, isNonEmpty, isPatternValue, isRequired, isTerminalValue, memberOf as canonicalMemberOf, slotFilledWhenOmitted, storageKindOfRef, storageKindOfValue, slotMinimum, storageNodeOf, surfaceNodeOf, valueParseKindsOf, type AssembledNode, type AssembledNodeBase, type AssembledNonterminal, type EdgeTerminal, type NodeRef } from '../../../compiler/model/node-map.ts';
import { storageKeyOf } from '@semmetree/model/node-map';
import { wrapperChainFor } from '../../../compiler/model/wrapper-chain.ts';
import { includesNonEmpty, patternDfa } from '../../../compiler/model/pattern-automaton.ts';
import type { PatternDfa } from '@semmetree/model/pattern-automaton';
import { addsNoText, slotResolverKinds } from '../../../compiler/model/from.ts';
import { interiorSlotGuards, collidesWithEarlier, interiorTextForm, type RoutedTextForm, numberSlotsSpellValue, readsEveryInteger, wholeTextPattern } from '../../interior.ts';
import { DECIMAL_PARTS, kindNumberShape, numberSpelling, numericSlotShape, slotPattern, spelledNumberShape, wholeTextShape, type NumberShape } from '../../../compiler/model/interior.ts';
import { foldSlotsOf, leafReDeclaration, takenKeywordEntries, wordSiteOf } from '../../factories.ts';
import { wordLeafKinds } from '../../../compiler/model/reserved-wordsets.ts';
import { fixedTextKinds, kindDiscriminantExprForId } from '../../kind-discriminant.ts';
import { findKindEntry, type KindEnumEntry } from '../../../compiler/model/kind-discriminant.ts';
import { membershipKindsOf } from '../../membership.ts';
import { finalSeatOf, standsEmpty } from '../../shared.ts';
import { registeredSlots } from '../../../compiler/model/shared.ts';
import { coOptionalBranchOfNode } from '../../../compiler/model/factories.ts';
import { admitsOnlyWhitespace, lineEndingsOf } from '../../../compiler/model/line-endings.ts';
import { lexedContentSlot } from '../../../compiler/model/shared.ts';
import type { PickDiagnosticCode } from '../../../types/diagnostics.ts';
import { resolveFieldStorageInfo } from '../../../compiler/model/field-storage.ts';

const CARRIES_NODE_FLAGS: Readonly<Record<string, readonly string[]>> = { 'expression.interpolation': ['debug'] };

const FORM_PRODUCT_LIMIT = 8;

type ArmScalar = NonNullable<PortableBuildArm['scalar']>;

const ARM_SCALARS = ['integer', 'float', 'bigint'] as const satisfies readonly ArmScalar[];

const armScalar = (shape: NumberShape | undefined, value: VocabularyScalar | undefined): ArmScalar | undefined =>
	shape === undefined || value === undefined ? undefined : value === 'bigint' ? 'bigint' : shape.base === 'float' ? 'float' : 'integer';

export interface PickDiagnostic {
	readonly code: PickDiagnosticCode;
	readonly path: string;
	readonly kinds: readonly string[];
	readonly holder?: string;
	readonly slot?: string;
	readonly arms?: number;
	readonly slots?: readonly string[];
	readonly text?: string;
	readonly line?: number;
}

export interface PortableBuildInput {
	readonly routes: GrammarRoutes;
	readonly model: SlotModel;
	readonly nodeMap: NodeMap;
	readonly kindEntries: readonly KindEnumEntry[];
	readonly modifierPlans: ReadonlyMap<string, ReadonlyMap<string, QueryPlan | null>>;
	readonly unreadTokens: readonly UnreadTokens[];
	readonly features: readonly string[];
	readonly factOf: (entry: ReadEntry) => PortableFactRecord | undefined;
	readonly readTest: (entry: ReadEntry) => readonly PortableCondition[];
	readonly modifiersOf: (path: string) => readonly string[];
	readonly valueScalarOf: (path: string) => VocabularyScalar | undefined;
	readonly readsText: (path: string) => boolean;
	readonly headOf: (path: string) => string | undefined;
	readonly isDefault: (claim: ClaimFact) => boolean;
	readonly declares: (path: string, slot: string) => boolean;
	readonly bodies: ReadonlyMap<string, Body>;
}

export interface PortableBuildOutput {
	readonly table: PortableBuildTable;
	readonly diagnostics: readonly PickDiagnostic[];
	readonly claims: ReadonlyMap<number, readonly SlotClaim[]>;
	readonly presetCarried: ReadonlySet<ReadEntry>;
	readonly totalIntegerReads: ReadonlySet<number>;
	readonly freeTextClosedBy: ReadonlyMap<ReadEntry, readonly string[]>;
	readonly holes: readonly HoledSeat[];
	readonly textChoices: Readonly<Record<string, readonly string[]>>;
}

interface RoutedFill {
	readonly name: string;
	readonly site: { readonly path: readonly SlotStep[] };
	readonly seats: readonly { readonly kinds: ReadonlySet<string>; readonly entered: readonly string[] }[];
	readonly slot: Pick<PortableSlotRoute, 'steps'>;
}

interface Arm {
	readonly kind: string;
	readonly entry: ReadEntry;
	readonly arm: Omit<PortableBuildArm, 'when' | 'holders'>;
	readonly slotKinds: ReadonlyMap<string, ReadonlySet<number>>;
	readonly required: ReadonlySet<string>;
	readonly standing: ReadonlySet<string>;
	readonly tested: ReadonlySet<string>;
	readonly spelled: readonly Extract<PortablePickTest, { readonly spelled: string }>[];
	readonly picked?: TextPick;
	readonly text: string | undefined;
	readonly value: boolean | number | undefined;
	readonly scalar: ArmScalar | undefined;
	readonly complete: boolean;
	readonly builds: string;
	readonly chosen: boolean;
	readonly site?: readonly [holder: number, key: string];
}

type TextPick = Extract<PortablePickTest, { readonly texts: readonly string[] }>;

const widenedPick = (a: TextPick | undefined, b: TextPick | undefined): TextPick | undefined =>
	a === undefined || b === undefined ? undefined : { slot: a.slot, texts: [...new Set([...a.texts, ...b.texts])].sort() };

const portableTemplate = (template: TemplateFact): PortableTemplate => ({ slot: template.target, pattern: template.template, holes: template.holes, match: template.match });

function writesAfter(node: AssembledNodeBase<AnyRule>, element: AssembledNonterminal): boolean {
	const content = new Set(element.values.flatMap((ref) => (ref.node === undefined ? (ref.parseKind?.name ?? []) : (storageKindOfValue(ref) ?? []))));
	const isContent = (terminal: EdgeTerminal): boolean => terminal !== 'empty' && 'symbol' in terminal && content.has(terminal.symbol);
	const onlyTerminator = node.slots.every((slot) => slot === element || slot.name === 'terminator');
	return onlyTerminator && node.leadingTerminals.every(isContent) && node.endTerminals.every((terminal) => terminal !== 'empty' && !isContent(terminal));
}

const sameSlotStep = (a: PortableSlotStep, b: PortableSlotStep): boolean =>
	a.key === b.key && a.builder === b.builder && a.mounted?.key === b.mounted?.key && a.mounted?.call === b.mounted?.call;

const buildsThrough = (whole: PortableSlotRoute, last: PortableSlotStep, deeper: PortableSlotStep): boolean =>
	last.builder === undefined &&
	deeper.builder !== undefined &&
	deeper.many !== true &&
	(deeper.mounted === undefined || deeper.mounted.call === 'merge') &&
	whole.seats.length > 0 &&
	whole.seats.every(
		(seat) =>
			seat.kinds.length > 0 &&
			seat.kinds.every((kind) => deeper.kinds?.includes(kind) ?? true) &&
			seat.leaf === undefined &&
			seat.text !== true &&
			seat.tokens === undefined &&
			(seat.within ?? []).length === 0
	);

function takesFirstItem(list: PortableSlotRoute, taker: PortableSlotRoute): boolean {
	const end = list.steps.length - 1;
	if (taker === list || end < 0 || !(list.multiple || list.list === true) || taker.steps.length <= end + 1 || taker.steps[end]!.anchor === undefined) return false;
	if (!list.steps.every((step, i) => step.key === taker.steps[i]!.key && step.stored === taker.steps[i]!.stored && (i === end || sameSlotStep(step, taker.steps[i]!)))) return false;
	const [outer, ...inner] = taker.steps.slice(end).filter((step) => step.many === true);
	if (outer!.anchor !== 'first' || inner.some((step) => step.anchor !== 'first' && step.anchor !== 'only'))
		throw new Error(`portable build: ${taker.name}'s anchored route takes an item of the ${list.name} list other than its first`);
	return true;
}

const anchoredIn = (routes: readonly PortableSlotRoute[]) => (list: PortableSlotRoute): PortableSlotRoute => {
	const takers = routes.filter((taker) => takesFirstItem(list, taker));
	if (takers.length > 1) throw new Error(`portable build: ${takers.map(({ name }) => name).join(' and ')} each take the first item of the ${list.name} list`);
	return takers.length === 0 ? list : { ...list, anchored: takers[0]!.name };
};

const SPLIT = 'split';

const sharesKind = (a: PortableSlotRoute, b: PortableSlotRoute): boolean => a.seats.some((seat) => seat.kinds.some((kind) => b.seats.some((other) => other.kinds.includes(kind))));

const splitIn = (slots: readonly PortableSlotRoute[], owners: readonly (readonly number[])[], path: string, declares: (path: string, slot: string) => boolean) => {
	const divided = new Set<PortableSlotRoute>();
	const together = (i: number, j: number): boolean => owners.some((owner) => owner.includes(i) && owner.includes(j));
	for (const name of new Set(slots.map((route) => route.name))) {
		const lists = [...slots.keys()].filter((i) => slots[i]!.name === name && slots[i]!.anchored === undefined && holdsList(slots[i]!));
		const shared = lists.filter((i) => lists.some((j) => j !== i && together(i, j) && reachApart(slots[i]!, slots[j]!) && sharesKind(slots[i]!, slots[j]!)));
		if (shared.length === 0) continue;
		if (shared.length > 2) throw emitShapeFailure({ code: 'portable-vocabulary-mismatch', message: `${path}'s ${name} reaches ${shared.length} places that hold one kind, and a ${SPLIT} count divides a list between two` });
		if (!declares(path, SPLIT)) throw emitShapeFailure({ code: 'portable-vocabulary-mismatch', message: `${path}'s ${name} reaches two places that hold one kind, so only a ${SPLIT} count tells an item's place, and ${path} declares no ${SPLIT}` });
		divided.add(slots[shared[1]!]!);
	}
	return (route: PortableSlotRoute): PortableSlotRoute => (divided.has(route) ? { ...route, split: SPLIT } : route);
};

const unclaimedIn = (table: PortableBuildTable, structural: (kind: number) => string | undefined): PickDiagnostic[] => {
	const containing = containerSlots(table);
	const folded = new Set(Object.entries(table.folds ?? {}).flatMap(([fold, members]) => [Number(fold), ...members]));
	const built = new Set(Object.values(table.paths).flatMap((row) => row.arms.map((arm) => arm.kind)));
	const sites = new Map<string, Set<string>>();
	for (const [path, row] of Object.entries(table.paths))
		for (const arm of row.arms)
			for (const route of [...arm.slots, ...(arm.readOnly ?? [])])
				for (const seat of route.seats) {
					if (seat.text === true) continue;
					for (const id of seat.kinds) {
						const kind = structural(id);
						if (kind === undefined || built.has(id) || containing.has(id) || folded.has(id)) continue;
						if (seat.contents?.[id] !== undefined || Object.values(seat.tokens ?? {}).includes(id) || (seat.texts ?? []).includes(id)) continue;
						if (route.reads !== undefined && !route.reads.includes(id)) continue;
						(sites.get(kind) ?? sites.set(kind, new Set()).get(kind)!).add(JSON.stringify([path, route.name]));
					}
				}
	return [...sites].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([kind, at]) => {
		const seated = [...at].map((site) => JSON.parse(site) as [string, string]).sort(([a, x], [b, y]) => (a < b ? -1 : a > b ? 1 : x < y ? -1 : x > y ? 1 : 0));
		const [path, slot] = seated[0]!;
		return { code: 'portable-kind-unclaimed', path, kinds: [kind], holder: kind, slot, slots: seated.map(([at, name]) => `${at}.${name}`) };
	});
};

export const wrapperSeatsDiffering = (table: PortableBuildTable, kindName: (kind: number) => string = String): PickDiagnostic[] =>
	Object.entries(table.paths).flatMap(([path, row]) => {
		const differing = new Set<string>();
		const report = (slot: string, kind: number): void => void differing.add(JSON.stringify([slot, kind]));
		for (const arm of row.arms) {
			for (const route of arm.slots) {
				const chains = new Map<number, string>();
				for (const seat of wrapperSeats(route.seats)) {
					const [kind, chain] = [seat.kinds[0]!, JSON.stringify(seat.within)];
					if ((chains.get(kind) ?? chain) !== chain) report(route.name, kind);
					chains.set(kind, chain);
				}
			}
			for (const test of arm.when) {
				if (!('kinds' in test)) continue;
				const seats = arm.slots.filter((route) => route.name === test.slot).flatMap((route) => route.seats);
				const refused = seats.filter((seat) => seat.kinds.some((kind) => !test.kinds.includes(kind)));
				for (const seat of wrapperSeats(refused)) if (kindsWithWrappers(seats, test.kinds).includes(seat.kinds[0]!)) report(test.slot, seat.kinds[0]!);
			}
		}
		return [...differing].map((key): PickDiagnostic => {
			const [slot, kind] = JSON.parse(key) as [string, number];
			return { code: 'portable-wrapper-seats-differ', path, slot, kinds: [kindName(kind)] };
		});
	});

function conflicts(a: PortableSlotRoute, b: PortableSlotRoute): boolean {
	if (takesFirstItem(a, b) || takesFirstItem(b, a)) return false;
	const x = builtSteps(a.steps);
	const y = builtSteps(b.steps);
	for (const [i, step] of x.slice(0, y.length).entries()) {
		if (step.key !== y[i]!.key) return false;
		if (sameSlotStep(step, y[i]!)) continue;
		if (i === x.length - 1 && i < y.length - 1) return !buildsThrough(a, step, y[i]!);
		if (i === y.length - 1 && i < x.length - 1) return !buildsThrough(b, y[i]!, step);
		return true;
	}
	return x.length !== y.length || !holdsList(a) || !holdsList(b);
}

export function unreadListItems(
	routes: readonly PortableSlotRoute[],
	held: (route: PortableSlotRoute, step: number) => readonly number[]
): { readonly route: PortableSlotRoute; readonly step: number } | undefined {
	const alike = (outer: PortableSlotStep, inner: PortableSlotStep): boolean =>
		outer.key === inner.key && outer.stored === inner.stored && (outer.kinds === undefined || (inner.kinds !== undefined && inner.kinds.every((kind) => outer.kinds!.includes(kind))));
	for (const route of routes)
		for (const [i, step] of route.steps.entries()) {
			if (step.many !== true || step.kinds === undefined) continue;
			const reaches = (other: PortableSlotRoute, depth: number): boolean => other !== route && other.steps.length >= depth && other.steps.slice(0, depth).every((own, j) => alike(own, route.steps[j]!));
			if (routes.some((other) => other.steps.length > 0 && other.steps.length <= i && reaches(other, other.steps.length))) continue;
			const siblings = routes.filter((other) => other.steps.length > i && reaches(other, i) && other.steps[i]!.key === step.key);
			if (siblings.some((other) => other.steps[i]!.kinds === undefined)) continue;
			const taken = new Set([...step.kinds, ...siblings.flatMap((other) => other.steps[i]!.kinds!)]);
			if (!held(route, i).every((kind) => taken.has(kind))) return { route, step: i };
		}
	return undefined;
}

function ownersOf(slots: readonly PortableSlotRoute[], apart: (i: number, j: number) => boolean): readonly (readonly number[])[] {
	const fit = (i: number, j: number): boolean => !conflicts(slots[i]!, slots[j]!) && !apart(i, j);
	const owners: number[][] = [];
	const grow = (owner: readonly number[], open: readonly number[], closed: readonly number[]): void => {
		if (open.length === 0) {
			if (closed.length === 0) owners.push([...owner]);
			return;
		}
		const [next, ...rest] = open;
		grow([...owner, next!], rest.filter((i) => fit(i, next!)), closed.filter((i) => fit(i, next!)));
		grow(owner, rest, [...closed, next!]);
	};
	grow([], slots.map((_, i) => i), []);
	return owners;
}

const shapesOf = (slot: PortableSlotRoute): ReadonlySet<string> => {
	const shapes = (seats: readonly PortableSeat[], form: string): string[] =>
		seats.flatMap((seat) => [...(seat.text ? [`${form} text`] : []), ...seat.kinds.filter((kind) => slot.reads?.includes(kind) !== false).map((kind) => `${form} ${kind}`)]);
	return new Set([...(holdsList(slot) ? shapes(slot.seats, 'list') : []), ...(slot.multiple ? [] : shapes(slot.seats.filter((seat) => seat.many !== true), 'one'))]);
};

function undecidedShape(slots: readonly PortableSlotRoute[], a: readonly number[], b: readonly number[], flags: Readonly<Record<string, PortableModifierStep>>): readonly string[] | undefined {
	const formsOf = (owner: readonly number[]) => owner.flatMap((i) => modifierFormOf(slots[i]!.steps, flags) ?? []);
	const right = formsOf(b);
	if (formsOf(a).some((form) => right.some((other) => other.modifier === form.modifier && other.set !== form.set))) return undefined;
	const routesIn = (owner: readonly number[], name: string): readonly PortableSlotRoute[] => owner.flatMap((i) => (slots[i]!.name === name ? [slots[i]!] : []));
	const names = (owner: readonly number[]): ReadonlySet<string> => new Set(owner.map((i) => slots[i]!.name));
	const onlyItem = (routes: readonly PortableSlotRoute[]): boolean => routes.length === 1 && buildsOnlyItem(routes[0]!);
	const overlaps = (name: string): boolean => {
		if (onlyItem(routesIn(a, name)) !== onlyItem(routesIn(b, name))) return false;
		const left = new Set(routesIn(a, name).flatMap((slot) => [...shapesOf(slot)]));
		return routesIn(b, name).some((slot) => [...shapesOf(slot)].some((shape) => left.has(shape)));
	};
	const takes = (owner: readonly number[], name: string, shape: readonly string[]): boolean =>
		routesIn(owner, name).some((slot) => (slot.requires ?? []).every((group) => group.some((other) => shape.includes(other))));
	const settle = (shape: readonly string[]): readonly string[] => {
		const drop = shape.find((name) => !takes(a, name, shape) || !takes(b, name, shape));
		return drop === undefined ? shape : settle(shape.filter((name) => name !== drop));
	};
	const shape = settle([...names(a)].filter((name) => names(b).has(name) && overlaps(name)));
	if (shape.length === 0) return undefined;
	const key = (slot: PortableSlotRoute): string => JSON.stringify(slot.steps);
	const differs = shape.some((name) => {
		const left = new Set(routesIn(a, name).map(key));
		const right = routesIn(b, name).map(key);
		return right.length !== left.size || right.some((route) => !left.has(route));
	});
	return differs ? shape : undefined;
}

const kindsAt = (preset: PortablePreset, steps: readonly PortableSlotStep[]): readonly number[] => {
	if (!steps.every((step, i) => preset.steps[i]?.key === step.key)) return [];
	return preset.steps.length === steps.length ? [...(preset.kind === undefined ? [] : [preset.kind]), ...(preset.amongKinds ?? [])] : (preset.steps[steps.length - 1]?.kinds ?? []);
};

const landingOf = (steps: readonly PortableSlotStep[], within: readonly PortableContainer[]): string => {
	const last = steps.at(-1);
	const tail = last === undefined ? [] : [last.key, ...within.map((container) => container.key)].map((key, i) => `${key}:${within[i]?.builder ?? ''}`);
	return [...steps.slice(0, -1).map((step) => `${step.key}:${step.builder ?? ''}`), ...tail].join(' > ');
};

export const directBuilderUnfilled = (
	shape: PortableCallShape | undefined,
	arm: { readonly slots: readonly unknown[]; readonly presets: readonly unknown[]; readonly modifiers: object; readonly scalar: unknown; readonly content: unknown },
	requiresSlot: boolean
): boolean => shape === 'direct' && requiresSlot && arm.slots.length === 0 && arm.presets.length === 0 && Object.keys(arm.modifiers).length === 0 && arm.scalar === undefined && arm.content === undefined;

export function landsTwice(routes: readonly PortableSlotRoute[]): { readonly route: PortableSlotRoute; readonly landing: string } | undefined {
	const overlap = (a: PortableSlotRoute, b: PortableSlotRoute): boolean => a.reads === undefined || b.reads === undefined || a.reads.some((kind) => b.reads!.includes(kind));
	const landed = new Map<string, PortableSlotRoute[]>();
	for (const route of routes)
		for (const seat of route.seats) {
			const landing = landingOf(route.steps, seat.within ?? []);
			const at = `${route.name} ${landing}`;
			const others = landed.get(at) ?? [];
			if (others.some((other) => other !== route && overlap(other, route))) return { route, landing };
			if (!others.includes(route)) landed.set(at, [...others, route]);
		}
	return undefined;
}

const alwaysHolds = (plan: QueryPlan | null): boolean => plan !== null && plan.op === 'and' && plan.of.length === 0;

const sortedIds = (ids: Iterable<number>): readonly number[] => [...new Set(ids)].sort((a, b) => a - b);

const disjoint = (sets: readonly ReadonlySet<number>[]): boolean =>
	sets.every((a, i) => sets.every((b, j) => i === j || [...a].every((id) => !b.has(id))));

export function portableBuildTable({ routes, model, nodeMap, kindEntries, modifierPlans: flagPlans, unreadTokens, features, factOf, readTest, modifiersOf: flagsOf, valueScalarOf, readsText, headOf, isDefault, declares, bodies }: PortableBuildInput): PortableBuildOutput {
	const typeOf = (kind: string): number | undefined => findKindEntry(kindEntries, kind)?.id;
	const subjectOf = slotSubjectOf(nodeMap);
	const tableEntries = tableReadEntries(routes.readEntries, factOf, typeOf);
	const factoryShapeOf = (kind: string): PortableCallShape | undefined => nodeMap.nodes.get(kind)?.factoryShape;
	const fixedText = new Map(fixedTextKinds(nodeMap, kindEntries));
	const builders = new Map<string, PortableCallShape>();
	const optionKeys = new Map<string, readonly string[]>();
	const branches = new Map<string, PortableBranch>();
	const nodeOf = (kind: string): AssembledNode | undefined => nodeMap.nodes.get(modelNode(model, kind)?.kind ?? kind);
	const claimed = portableClaims(routes, model);
	const slotOf = (owner: string, slot: string): AssembledNonterminal | undefined => {
		const node = nodeOf(owner);
		return node === undefined ? undefined : storageNodeOf(node).slots.find((s) => s.name === slot);
	};
	const inApartArms = (a: readonly SlotStep[], b: readonly SlotStep[]): boolean => {
		const at = a.findIndex((step, i) => b[i] === undefined || !sameStep(step, b[i]!));
		const [x, y] = [a[at], b[at]];
		if (x === undefined || y === undefined || x.owner !== y.owner) return false;
		const [held, other] = [slotOf(x.owner, x.slot)?.arms, slotOf(y.owner, y.slot)?.arms];
		return held !== undefined && other !== undefined && held.choice === other.choice && !held.held.some(({ arm }) => other.held.some((own) => own.arm === arm));
	};
	const formsOf = (fills: readonly { readonly slot: PortableSlotRoute; readonly site: { readonly path: readonly SlotStep[] } }[], required: ReadonlySet<string>): readonly (readonly number[])[] => {
		const forms = ownersOf(fills.map((fill) => fill.slot), (i, j) => inApartArms(fills[i]!.site.path, fills[j]!.site.path));
		const namesIn = (form: readonly number[]): ReadonlySet<string> => new Set(form.map((i) => fills[i]!.slot.name));
		const needed = [...required].filter((name) => fills.some(({ slot }) => slot.name === name));
		const able = forms.filter((form) => needed.every((name) => namesIn(form).has(name)));
		const buildable = new Set(able.flatMap((form) => [...namesIn(form)]));
		return forms.filter((form) => able.includes(form) || [...namesIn(form)].some((name) => !buildable.has(name)));
	};
	const storageName = (kind: string): string => modelNode(model, kind)?.kind ?? kind;
	const sourceName = (kind: string): string => nodeOf(kind)?.foldedCopyOf?.kind ?? storageName(kind);
	const inGrammarOrder = <F extends { readonly slot: PortableSlotRoute; readonly site: { readonly path: readonly SlotStep[] } }>(fills: readonly F[]): readonly F[] => {
		const holders = [...new Set(fills.flatMap(({ site }) => site.path.map(({ owner }) => storageName(owner))))];
		const placeIn = (owner: string, name: string): number => {
			const node = nodeOf(owner);
			return node === undefined ? -1 : storageNodeOf(node).slots.findIndex((slot) => slot.name === name);
		};
		const placesOf = ({ site }: F): readonly number[] => site.path.flatMap(({ owner, slot }) => [holders.indexOf(storageName(owner)), placeIn(owner, slot)]);
		const byPlace = (a: F, b: F): number => {
			const [left, right] = [placesOf(a), placesOf(b)];
			const at = left.findIndex((place, i) => place !== right[i]);
			return at < 0 ? left.length - right.length : left[at]! - (right[at] ?? -1);
		};
		const lists = Map.groupBy(
			fills.filter(({ slot }) => holdsList(slot)),
			({ slot }) => slot.name
		);
		for (const own of lists.values()) own.sort(byPlace);
		return fills.map((fill) => (holdsList(fill.slot) ? lists.get(fill.slot.name)!.shift()! : fill));
	};
	const { sameStep, stepsTo, formOf, formsReadBefore, holdsKind, entersOtherKind } = testedFormsOf(model, nodeMap);
	const held = (owner: string, subject: ChildTest['subject']): readonly SlotStep[] | undefined => stepsTo(owner, subject)?.map(({ owner: holder, slot }) => ({ owner: holder, slot }));
	const flagSites = new Map<string, Set<string> | 'any'>();
	for (const slots of routes.slots.values())
		for (const route of slots) {
			if (route.modifier !== true || route.route !== 'kind') continue;
			const kind = storageName(route.kind);
			const step = route.path?.at(-1);
			const known = flagSites.get(kind);
			if (step === undefined || known === 'any') flagSites.set(kind, 'any');
			else (known ?? flagSites.set(kind, new Set()).get(kind) as Set<string>).add(`${storageName(step.owner)} ${step.slot}`);
		}
	const flagOnly: ReadonlySet<string> = new Set(flagSites.keys());
	const flagContent = (kind: string): string | undefined => {
		const node = nodeOf(kind);
		const storage = node === undefined ? undefined : storageNodeOf(node);
		return flagOnly.has(storageName(kind)) && storage instanceof AssembledLexedPattern ? lexedContentSlot(storage)?.propertyName : undefined;
	};
	const flaggedAt = (kind: string, seat: Seat): boolean => {
		const sites = flagSites.get(storageName(kind));
		return sites === 'any' || sites?.has(`${storageName(seat.holder.kind)} ${seat.slot.name}`) === true;
	};
	const contentsOf = (seat: Seat): Readonly<Record<number, string>> | undefined => {
		const entries = [...seat.kinds].flatMap((kind) => {
			const key = flaggedAt(kind, seat) ? flagContent(kind) : undefined;
			const id = typeOf(kind);
			return key === undefined || id === undefined ? [] : [[id, key] as const];
		});
		return entries.length === 0 ? undefined : Object.fromEntries(entries.sort(([a], [b]) => a - b));
	};
	const literals = valueTokensOf(routes, fixedText);
	const declaredValues = new Map<string, boolean | number>();
	for (const [kind, entries] of routes.readEntries) for (const { claim } of entries) if (claim.value !== undefined) declaredValues.set(kind, claim.value);
	const declaredParts = partsOf(routes);
	for (const [kind, part] of declaredParts)
		if (!declares(part, VALUE)) throw emitShapeFailure({ code: 'portable-vocabulary-mismatch', ownerKind: kind, message: `${kind} reads as a part of ${part}, which holds no text $value` });
	const kindValueScalars = new Map<string, VocabularyScalar>();
	for (const [kind, entries] of routes.readEntries) {
		const scalars = entries.flatMap((entry) => valueScalarOf(entry.vocab) ?? []);
		if (scalars.length > 0) kindValueScalars.set(kind, scalars.includes('bigint') ? 'bigint' : 'number');
	}
	const register = (key: string, shape: PortableCallShape): string => {
		const known = builders.get(key);
		if (known !== undefined && known !== shape) throw emitShapeFailure({ code: 'portable-vocabulary-mismatch', message: `${key} takes both ${known} and ${shape} input` });
		builders.set(key, shape);
		return key;
	};
	const builtNodeOf = (kind: string): AssembledNode | undefined => surfaceNodeOf(nodeOf(kind));
	const shapeOf = (kind: string): PortableCallShape => factoryShapeOf(builtNodeOf(kind)?.kind ?? kind) ?? 'constant';
	const plainBuilderOf = (kind: string): string | undefined => {
		const node = builtNodeOf(kind);
		const path = node === undefined ? undefined : node.builderPath;
		if (node === undefined || path === undefined || fixedText.has(node.kind)) return undefined;
		const shape = node.factoryShape;
		if (shape === undefined) throw new Error(`portable build: ${kind} has a builder path but no call shape`);
		const key = register(path.join('.'), shape);
		const storage = storageNodeOf(node);
		const preference = storage instanceof AbstractAssembledCompound ? storage.delimiterPreference?.facet.propertyName : undefined;
		const options = [...registeredSlots(storage).map((slot) => slot.propertyName), ...(preference === undefined ? [] : [preference])];
		if (options.length > 0) optionKeys.set(key, options);
		const branch = coOptionalBranchOfNode(node);
		if (branch !== undefined) branches.set(key, { keys: branch.keys, needed: branch.needed, options: branch.options });
		return key;
	};
	const holderOf = (kind: string): MountHolder | undefined => {
		const at = mountHoldersOf(model, storageName(kind));
		if (at.length > 1) throw emitShapeFailure({ code: 'portable-vocabulary-mismatch', ownerKind: kind, message: `${kind} is mounted at ${at.map(({ holder, slot }) => `${holder}.${slot}`).join(' and ')}, so no one mount builds it` });
		return at[0];
	};
	const builderOf = (kind: string): string | undefined => {
		const up = holderOf(kind);
		return up === undefined ? plainBuilderOf(kind) : mountAt(up.holder, up.slot, kind)?.builder;
	};
	const modelSlot = (owner: string, slot: string): ModelSlot | undefined => modelNode(model, owner)?.slots.find((s) => s.name === slot);
	const mountOf = (owner: string, slot: string, kind: string): ModelMount | undefined => {
		const mounts = modelSlot(owner, slot)?.mounts;
		return mounts?.[kind] ?? mounts?.[storageName(kind)];
	};
	const seatedAs = (shape: 'flattens' | 'tuples', owner: string, slot: string, kind: string): boolean => {
		const kinds = modelSlot(owner, slot)?.[shape] ?? [];
		return kinds.includes(kind) || kinds.includes(storageName(kind));
	};
	const flattens = (owner: string, slot: string, kind: string): boolean => seatedAs('flattens', owner, slot, kind);
	const callShape = (call: PortableMountCall, holder: string, seated: PortableCallShape): PortableCallShape =>
		call === 'none' ? 'constant' : call === 'holder' ? shapeOf(holder) : call === 'child' ? seated : 'config';
	const keyAt = (owner: string, slot: string): string => {
		const key = slotOf(owner, slot)?.propertyName;
		if (key === undefined) throw emitShapeFailure({ code: 'portable-vocabulary-mismatch', message: `${owner} mounts a kind at ${slot}, which it has no slot for` });
		return key;
	};
	interface MountBuilder {
		readonly builder: string;
		readonly shape: PortableCallShape;
		readonly outer?: PortableKeyedMount;
	}
	const mountBuilderOf = (owner: string, name: string, call: PortableMountCall, seated: PortableCallShape): MountBuilder | undefined => {
		const own = callShape(call, owner, seated);
		const up = holderOf(owner);
		if (up === undefined) {
			const holder = plainBuilderOf(owner);
			return holder === undefined ? undefined : { builder: `${holder}.${name.replaceAll('$', '.')}`, shape: own };
		}
		const host = mountOf(up.holder, up.slot, owner);
		const nested = name.replaceAll('.', '$');
		const upCall = host?.nested?.[nested];
		if (host === undefined || upCall === undefined) throw emitShapeFailure({ code: 'portable-vocabulary-mismatch', message: `${up.holder} mounts ${owner} with no nested mount ${nested}` });
		const above = mountBuilderOf(up.holder, `${host.mount}$${nested}`, upCall, own);
		if (above === undefined || (upCall !== 'keyed' && upCall !== 'keyedArgs')) return above;
		return { ...above, outer: { call: upCall, key: keyAt(up.holder, up.slot), seats: own, ...(above.outer === undefined ? {} : { outer: above.outer }) } };
	};
	const mountAt = (owner: string, slot: string, kind: string): { readonly builder: string; readonly mounted: PortableMount } | undefined => {
		const mount = mountOf(owner, slot, kind);
		if (mount === undefined) return undefined;
		const seats = shapeOf(kind);
		const fn = mountBuilderOf(owner, mount.mount, mount.call, seats);
		if (fn === undefined) return undefined;
		const builder = register(fn.builder, fn.shape);
		const outer = fn.outer === undefined ? {} : { outer: fn.outer };
		const { call } = mount;
		const key = keyAt(owner, slot);
		return { builder, mounted: call === 'keyed' || call === 'keyedArgs' ? { call, key, seats, ...outer } : { call, key, ...outer } };
	};
	const admitted = (slot: AssembledNonterminal): readonly string[] => membershipKindsOf(valueParseKindsOf(slot), nodeMap);
	const textLeaf = (kind: string): boolean => {
		const node = nodeOf(kind);
		const storage = node === undefined ? undefined : storageNodeOf(node);
		return storage instanceof AssembledPattern || storage instanceof AssembledLexedPattern || (node !== undefined && node.textLeavesThrough.length > 0);
	};
	const requiredSlot = (owner: string, slot: string): boolean => modelSlot(owner, slot)?.required === true;
	const optional = (owner: string, slot: AssembledNonterminal): { readonly optional?: true } => (requiredSlot(owner, slot.name) ? {} : { optional: true });
	interface Seat {
		readonly holder: AssembledNode;
		readonly key: string;
		readonly slot: AssembledNonterminal;
		readonly kinds: ReadonlySet<string>;
		readonly refined: ReadonlySet<string>;
		readonly within: readonly PortableContainer[];
		readonly many: boolean;
		readonly entered: readonly string[];
		readonly final: boolean;
	}
	const seatsOf = (
		holder: AssembledNode,
		key: string,
		owner: string,
		slot: AssembledNonterminal,
		within: readonly PortableContainer[],
		entered: readonly string[],
		many = isMultiple(slot),
		final = false,
		only?: ReadonlySet<string>
	): Seat[] => {
		const split = final ? undefined : finalSeatOf(slot);
		if (split !== undefined) return [...seatsOf(holder, key, owner, split.rest, within, entered, many, false, only), ...seatsOf(holder, key, owner, split.last, within, entered, many, true, only)];
		const admitted = (kind: string): boolean => only === undefined || only.has(kind);
		const kinds = new Set<string>();
		const refined = new Set<string>();
		const nested: Seat[] = [];
		const visited = new Set<string>();
		const visit = (refs: readonly NodeRef[]): void => {
			for (const ref of refs) {
				const kind = ref.node === undefined ? ref.parseKind?.name : storageKindOfValue(ref);
				const node = kind === undefined ? undefined : nodeMap.nodes.get(kind);
				if (kind === undefined || node === undefined || visited.has(kind)) continue;
				visited.add(kind);
				const nodeStorage = storageNodeOf(node);
				const contained = routes.containers.get(kind);
				const unwrap = (routes.readEntries.has(kind) && contained?.refined !== true) || entered.includes(kind) || !admitted(kind) ? undefined : contained;
				const element = unwrap === undefined ? undefined : slotOf(kind, unwrap.slot);
				if (element !== undefined) {
					const visible = node.kindId !== undefined;
					if (visible && unwrap?.refined === true) {
						kinds.add(kind);
						refined.add(kind);
					}
					const mount = mountAt(owner, slot.name, kind);
					const builder = mount?.builder ?? builderOf(kind);
					const outer = mount !== undefined && within.length > 0 ? within.at(-1) : undefined;
					const mounted = mount === undefined ? undefined : within.length === 0 ? mount.mounted : outer?.mounted !== undefined ? mount.mounted : undefined;
					const slots = (unwrap?.slots ?? []).flatMap(({ name, slot, list }) => portableSlotOf({ route: 'slot', name, slot, path: [{ owner: kind, slot: slot.name }], ...(list === undefined ? {} : { list }) })?.slot ?? []);
					const container: PortableContainer = {
						...(builder === undefined ? {} : { builder }),
						...(writesAfter(nodeStorage, element) ? { terminated: true as const } : {}),
						key: element.propertyName,
						...optional(kind, element),
						...(mounted === undefined ? {} : { mounted }),
						...(builder === undefined && flattens(owner, slot.name, kind) ? { flatten: true as const } : {}),
						...(outer === undefined ? {} : { through: [...(outer.through ?? []), outer.key], ...(typeOf(owner) === undefined ? {} : { holder: typeOf(owner)! }) }),
						...(slots.length === 0 ? {} : { slots }),
						...(node.kindId === undefined || (unwrap?.modifiers ?? []).length === 0
							? {}
							: {
									sets: {
										kind: node.kindId,
										modifiers: unwrap!.modifiers!,
										...(unwrap!.modified === undefined
											? {}
											: { elements: [...new Set(concreteKinds(model, unwrap!.modified).flatMap((flagged) => nodeMap.nodes.get(flagged)?.kindId ?? []))].sort((a, b) => a - b) })
									}
								})
					};
					if (mount !== undefined && mounted === undefined && mount.mounted.call !== 'child')
						throw emitShapeFailure({ code: 'portable-vocabulary-mismatch', message: `${kind} in ${owner}'s ${slot.name} builds through ${mount.builder}, which takes ${mount.mounted.call} input inside another container` });
					const next = outer === undefined ? [...within, container] : [...within.slice(0, -1), container];
					const named = unwrap!.named === true ? new Set([...unwrap!.kinds, ...concreteKinds(model, unwrap!.kinds)].map(storageName)) : undefined;
					nested.push(...seatsOf(visible ? node : holder, visible ? element.propertyName : key, kind, element, next, [...entered, kind], unwrap!.list, final, named));
				} else if (nodeStorage instanceof AssembledSupertype) {
					if (node.kindId !== undefined && admitted(kind) && findKindEntry(kindEntries, kind)?.nameless !== true) kinds.add(kind);
					visit(nodeStorage.subtypes);
				} else if (node.kindId !== undefined && admitted(kind)) for (const member of [kind, ...membershipKindsOf([kind], nodeMap)]) kinds.add(member);
			}
		};
		visit(slot.values);
		return [{ holder, key, slot, kinds, refined, within, many, entered, final }, ...nested.filter((seat) => seat.kinds.size > 0 || seat.many)];
	};
	const counted = (slot: Parameters<typeof resolveFieldStorageInfo>[0]): boolean => resolveFieldStorageInfo(slot, nodeMap).kind === 'count';
	const presenceSlot = (slot: AssembledNonterminal): boolean => nodeSlotShapeOf(slot, nodeMap).tag === 'presence';
	const seatsOfRoute = (path: readonly SlotStep[], only?: readonly string[]): Seat[] | undefined => {
		const slot = lastSlot(path);
		const at = [...path].reverse().find((step) => nodeOf(step.owner)?.kindId !== undefined);
		const holder = at === undefined ? undefined : nodeOf(at.owner);
		const key = at === undefined ? undefined : slotOf(at.owner, at.slot)?.propertyName;
		const owner = path.at(-1)?.owner;
		if (slot === undefined || holder === undefined || key === undefined || owner === undefined) return undefined;
		const named = only === undefined ? undefined : new Set([...only, ...concreteKinds(model, only)].map(storageName));
		const [seat, ...nested] = seatsOf(holder, key, owner, slot, [], [], isMultiple(slot) && !counted(slot), false, named);
		return seat === undefined || path.at(-1)?.anchor === undefined ? [...(seat === undefined ? [] : [seat]), ...nested] : [{ ...seat, many: false }, ...nested];
	};
	const tokenDiagnostics = new Map<string, PickDiagnostic>();
	const tokensOf = (seat: Seat): Readonly<Record<string, number>> | undefined => {
		const byText = new Map<string, string[]>();
		for (const kind of seat.kinds) {
			const text = fixedText.get(kind);
			if (text !== undefined && !literals.has(kind) && typeOf(kind) !== undefined) (byText.get(text) ?? byText.set(text, []).get(text)!).push(kind);
		}
		for (const [text, kinds] of byText)
			if (kinds.length > 1)
				tokenDiagnostics.set(`${seat.holder.kind} ${seat.slot.name} ${text}`, { code: 'portable-token-ambiguous', path: seat.holder.kind, kinds: kinds.sort(), holder: seat.holder.kind, slot: seat.slot.name, text });
		const tokens = [...byText].filter(([, kinds]) => kinds.length === 1).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
		return tokens.length === 0 ? undefined : Object.fromEntries(tokens.map(([text, [kind]]) => [text, typeOf(kind!)!]));
	};
	const holes = new Map<string, HoledSeat>();
	const presenceDiagnostics = new Map<string, PickDiagnostic>();
	const textChoices: Record<string, readonly string[]> = {};
	const slotWords: Readonly<Record<string, string | number>>[] = [];
	const wordSites: { readonly site: string; readonly words: number }[] = [];
	const listIndex = new Map<string, number>();
	const siteIndex = new Map<string, number>();
	const wordKinds = new Set(wordLeafKinds(nodeMap));
	const kindIdOfExpr = new Map(kindEntries.map((entry) => [kindDiscriminantExprForId(entry.id, kindEntries), entry.id] as const));
	const interned = <T>(index: Map<string, number>, list: T[], key: string, value: () => T): number => {
		const at = index.get(key) ?? list.push(value()) - 1;
		index.set(key, at);
		return at;
	};
	const wordSiteAt = (seat: Seat, leafKind: string): number | undefined => {
		const refused = wordKinds.has(leafKind) ? wordSiteOf(seat.slot, nodeMap, kindEntries) : undefined;
		if (refused === undefined) return undefined;
		const words: Record<string, string | number> = Object.fromEntries(refused);
		for (const { text, discriminant } of takenKeywordEntries(seat.slot, nodeMap, kindEntries)) {
			const id = kindIdOfExpr.get(discriminant);
			if (id !== undefined) words[text] = id;
		}
		const list = interned(listIndex, slotWords, asciiJson(words), () => words);
		let named = seat.holder;
		while (named.splitFrom !== undefined && isParserHiddenName(named.kind)) named = nodeMap.nodes.get(named.splitFrom)!;
		const site = `${surfaceNodeOf(named).typeName}.${seat.slot.propertyName}`;
		return interned(siteIndex, wordSites, `${site} ${list}`, () => ({ site, words: list }));
	};
	const outerKinded = (seat: Seat): readonly PortableContainer[] => {
		const [outer, ...rest] = seat.within;
		const [entered] = seat.entered;
		const kind = outer === undefined || outer.through !== undefined || entered === undefined ? undefined : typeOf(entered);
		return outer === undefined || kind === undefined ? seat.within : [{ ...outer, kind }, ...rest];
	};
	const seatRecord = (seat: Seat, { name, list, reads }: Pick<PortableSlotRoute, 'name' | 'list' | 'reads'>): PortableSeat => {
		const [valued, read] = [name === VALUE, reads !== undefined];
		if (counted(seat.slot)) return { at: [seat.holder.kindId!, seat.key], kinds: [], count: true };
		if (hasOptionalElements(seat.slot)) holes.set(`${seat.holder.kindId!} ${seat.key}`, [seat.holder.kindId!, seat.key]);
		const presence = presenceSlot(seat.slot);
		if (presence && list !== true) presenceDiagnostics.set(`${seat.holder.kind} ${seat.slot.name}`, { code: 'portable-presence-unflagged', path: seat.holder.kind, kinds: [], holder: seat.holder.kind, slot: seat.slot.name });
		const leaf = defaultLeaf(seat.slot, seat.kinds, valued);
		const tokens = tokensOf(seat);
		const guards = interiorSlotGuards(seat.holder.kind, seat.holder);
		const interior = guards.find(({ slot }) => slot === seat.slot.name);
		const part = interior === undefined ? undefined : declaredParts.get(seat.holder.kind);
		if (part !== undefined && guards.length !== 1)
			throw emitShapeFailure({ code: 'portable-vocabulary-mismatch', ownerKind: seat.holder.kind, message: `${seat.holder.kind} reads as a part of ${part}, but its interior holds ${guards.length} text slots, not one` });
		const guard = leaf === undefined ? interior?.regex : leaf.pattern;
		if (interior?.values !== undefined) textChoices[`${seat.holder.kindId!} ${seat.key}`] = interior.values;
		const contents = contentsOf(seat);
		const wordSite = leaf === undefined ? undefined : wordSiteAt(seat, leaf.kind);
		return {
		at: [seat.holder.kindId!, seat.key],
		kinds: sortedIds([...seat.kinds].flatMap((kind) => typeOf(kind) ?? [])),
		...(seat.refined.size === 0 ? {} : { refined: sortedIds([...seat.refined].flatMap((kind) => typeOf(kind) ?? [])) }),
		...(leaf === undefined ? {} : { leaf: leaf.leaf, texts: leaf.texts }),
		...(wordSite === undefined ? {} : { wordSite }),
		...(interior === undefined ? {} : { text: true as const }),
		...(part === undefined ? {} : { part }),
		...(tokens === undefined ? {} : { tokens }),
		...(guard === undefined ? {} : { pattern: { source: guard.source, flags: guard.flags } }),
		...(seat.within.length === 0 ? {} : { within: read ? outerKinded(seat) : seat.within }),
		...(seat.many ? { many: true as const } : {}),
		...(seat.final ? { final: true as const } : {}),
		...(presence && list === true ? { presence: true as const } : {}),
		...(contents === undefined ? {} : { contents })
		};
	};
	const valueIds = (seats: readonly Seat[]): ReadonlySet<number> => {
		const kinds = [...new Set(seats.flatMap((seat) => [...seat.kinds]))];
		return new Set(kinds.every(textLeaf) ? [] : kinds.flatMap((kind) => typeOf(kind) ?? []));
	};
	const leafDfa = (kind: string): PatternDfa | undefined => {
		const node = nodeOf(kind);
		const storage = node === undefined ? undefined : storageNodeOf(node);
		const pattern = storage instanceof AssembledPattern ? storage.textPattern : undefined;
		return pattern === undefined ? undefined : patternDfa(pattern);
	};
	const covering = (kinds: readonly string[]): readonly string[] =>
		kinds.filter((kind) => {
			const outer = leafDfa(kind);
			return (
				outer !== undefined &&
				kinds.every((other) => {
					const inner = other === kind ? outer : leafDfa(other);
					return inner !== undefined && includesNonEmpty(inner, outer);
				})
			);
		});
	const defaultLeaf = (slot: AssembledNonterminal, admitted: ReadonlySet<string>, valued = false): { readonly leaf: string; readonly kind: string; readonly texts: readonly number[]; readonly pattern?: RegExp } | undefined => {
		const { leafKinds, branchKinds } = slotResolverKinds(slot, nodeMap);
		const textLeavesOf = (kind: string): readonly string[] => {
			const node = nodeOf(kind);
			const storage = node === undefined ? undefined : storageNodeOf(node);
			return node === undefined || storage instanceof AssembledPattern ? [kind] : node.textLeavesThrough;
		};
		const reached = [...leafKinds, ...branchKinds].filter((kind) => nodeOf(kind)?.kindId === undefined || admitted.has(kind));
		const leaves = [...new Set(reached.flatMap(textLeavesOf))].filter((kind) => {
			const node = nodeOf(kind);
			const storage = node === undefined ? undefined : storageNodeOf(node);
			return storage instanceof AssembledPattern && kindNumberShape(kind, storage) === undefined && !fixedText.has(kind);
		});
		const formAlone = (kind: string): boolean => {
			const parent = nodeOf(kind)?.variantOf;
			return parent === undefined || !reached.some((other) => other !== kind && nodeOf(other)?.variantOf === parent);
		};
		const declaredDefault = (kind: string): boolean => slot.values.some((ref) => isNodeRef(ref) && ref.default === true && storageKindOfRef(ref.node) === kind);
		const unvariedOf = (kinds: readonly string[]): readonly string[] => {
			const own = kinds.filter((kind) => nodeOf(kind)?.variantOf === undefined);
			return own.length > 0 ? own : kinds.filter(declaredDefault);
		};
		const unvaried = leaves.length > 1 ? unvariedOf(leaves) : leaves.filter(formAlone);
		const plain = valued && unvaried.length > 1 ? covering(unvaried) : unvaried;
		const leaf = plain.length === 1 ? builderOf(plain[0]!) : undefined;
		if (leaf === undefined) return undefined;
		const texts = sortedIds([...new Set([plain[0]!, ...reached.filter((kind) => textLeavesOf(kind).includes(plain[0]!))])].flatMap((kind) => typeOf(kind) ?? []));
		const node = nodeOf(plain[0]!);
		const pattern = node === undefined ? undefined : leafReDeclaration(plain[0]!, node)?.regex;
		return { leaf, kind: plain[0]!, texts, ...(pattern === undefined ? {} : { pattern }) };
	};
	const holdsOnlyForms = (kinds: readonly string[], forms: readonly string[]): boolean => {
		const entered = new Set(concreteKinds(model, [...forms]).map(storageName));
		return kinds.every((kind) => entered.has(storageName(kind)) || nodeOf(kind)?.foldedKinds?.some((member) => entered.has(member.kind)) === true);
	};
	const formKinds = (slot: AssembledNonterminal, form: string): readonly number[] | undefined => {
		const entered = new Set(concreteKinds(model, [form]).map(storageName));
		if (holdsOnlyForms(admitted(slot), [form])) return undefined;
		const ids = sortedIds([...entered].flatMap((kind) => typeOf(kind) ?? []));
		return ids.length === 0 ? undefined : ids;
	};
	const isEmptyForm = (kind: string): boolean => {
		const entries = routes.readEntries.get(kind) ?? [];
		return entries.length > 0 && entries.every((entry) => entry.empty === true);
	};
	const emptyForm = (slot: AssembledNonterminal, form: string): string | undefined => {
		const entered = new Set(concreteKinds(model, [form]).map(storageName));
		const builders = [...new Set(admitted(slot).flatMap((kind) => (entered.has(storageName(kind)) || !isEmptyForm(kind) ? [] : (builderOf(kind) ?? []))))];
		return builders.length === 1 ? builders[0] : undefined;
	};
	const forwardsConfig = (step: SlotStep, group: string): boolean => flattens(step.owner, step.slot, group) && shapeOf(step.owner) === 'forwarded' && shapeOf(group) === 'config';
	const stepsOf = (path: readonly SlotStep[], guaranteed?: Guaranteed): PortableSlotStep[] | undefined => {
		const steps: PortableSlotStep[] = [];
		for (const [i, step] of path.entries()) {
			const slot = slotOf(step.owner, step.slot);
			if (slot === undefined) return undefined;
			const next = path[i + 1];
			const mount = next === undefined ? undefined : mountAt(step.owner, step.slot, next.owner);
			const builder = mount?.builder ?? (next === undefined ? undefined : builderOf(next.owner));
			const stored = wrapperChainFor(nodeMap, sourceName(step.owner), step.slot)?.storage.some((wrapper) => (next === undefined ? claimed(wrapper, isMultiple(slot)) : wrapper === sourceName(next.owner))) === true;
			const kinds = next === undefined ? undefined : formKinds(slot, next.owner);
			const empty = kinds === undefined ? undefined : emptyForm(slot, next!.owner);
			steps.push({
				key: slot.propertyName,
				...(stored ? { stored: storageKeyOf(slot.storageName) } : {}),
				...(builder === undefined ? {} : { builder }),
				...(guaranteed?.present(path.slice(0, i + 1)) === undefined ? optional(step.owner, slot) : {}),
				...(mount === undefined ? {} : { mounted: mount.mounted }),
				...(builder === undefined && next !== undefined && flattens(step.owner, step.slot, next.owner) ? { flatten: true as const } : {}),
				...(builder === undefined && next !== undefined && (seatedAs('tuples', step.owner, step.slot, next.owner) || forwardsConfig(step, next.owner)) ? { seated: shapeOf(next.owner) } : {}),
				...(next !== undefined && isMultiple(slot) ? { many: true as const } : {}),
				...(kinds === undefined ? {} : { kinds }),
				...(empty === undefined ? {} : { empty }),
				...(isMultiple(slot) && step.anchor !== undefined && (next !== undefined || step.anchor === 'rest') ? { anchor: step.anchor } : {})
			});
		}
		return steps;
	};
	const lastSlot = (path: readonly SlotStep[]): AssembledNonterminal | undefined => {
		const last = path.at(-1);
		return last === undefined ? undefined : slotOf(last.owner, last.slot);
	};
	const tokenKind = (path: readonly SlotStep[], text: string): string | undefined => {
		const slot = lastSlot(path);
		const kinds = slot === undefined ? [] : admitted(slot).filter((kind) => fixedText.get(kind) === text);
		return kinds.length === 1 ? kinds[0] : undefined;
	};
	const endingIn = (steps: readonly PortableSlotStep[], more: Partial<PortableSlotStep>): readonly PortableSlotStep[] => [...steps.slice(0, -1), { ...steps.at(-1)!, ...more }];
	const orderIn = (slot: AssembledNonterminal | undefined, kinds: readonly number[]): Pick<PortableSlotStep, 'order'> => {
		if (slot === undefined || !isMultiple(slot)) return {};
		const held = admitted(slot).map(typeOf);
		const places = kinds.map((kind) => held.indexOf(kind)).filter((place) => place >= 0);
		return places.length === 0 ? {} : { order: Math.min(...places) };
	};
	const presetStepsOf = (path: readonly SlotStep[]): readonly PortableSlotStep[] | undefined => {
		const steps = stepsOf(path);
		const slot = lastSlot(path);
		return steps === undefined || slot === undefined || !isMultiple(slot) ? steps : endingIn(steps, { many: true });
	};
	const presenceOf = (slot: AssembledNonterminal | undefined): Pick<PortablePreset, 'presence'> => (slot !== undefined && presenceSlot(slot) ? { presence: true } : {});
	const valuePreset = (path: readonly SlotStep[], kind: string): PortablePreset | undefined => {
		const steps = presetStepsOf(path);
		if (steps === undefined) return undefined;
		const last = path.at(-1)!;
		const mount = mountAt(last.owner, last.slot, kind);
		if (mount !== undefined) return { steps: endingIn(steps, mount) };
		const id = typeOf(kind);
		const slot = lastSlot(path);
		if (slot !== undefined && !admitted(slot).includes(kind)) return undefined;
		if (fixedText.has(kind) && id !== undefined) return { steps: endingIn(steps, orderIn(slot, [id])), kind: id, ...presenceOf(slot) };
		const builder = builderOf(kind);
		return builder === undefined ? undefined : { steps, builder };
	};

	const readsOf = (route: SlotRoute, slot: AssembledNonterminal): readonly number[] | undefined => {
		const all = admitted(slot);
		const captured = route.route === 'kind' ? [route.kind] : route.route === 'nested' ? capturedKinds(route) : null;
		const excepted = new Set(membershipKindsOf(exceptOf(route).map(storageName), nodeMap));
		const holds = (kind: string): boolean => {
			const stored = slot.values.flatMap((value) => (value.parseKind?.name === kind ? (storageKindOfValue(value) ?? []) : []));
			return !excepted.has(kind) && (stored.length === 0 || stored.some((held) => !excepted.has(held)));
		};
		const kinds = captured !== null ? membershipKindsOf(captured.map(storageName), nodeMap) : all.filter(holds);
		const ids = sortedIds(kinds.flatMap((kind) => typeOf(kind) ?? []));
		return all.flatMap((kind) => typeOf(kind) ?? []).every((id) => ids.includes(id)) ? undefined : ids;
	};
	const seatedBy = (route: SlotRoute, slot: AssembledNonterminal): ((kind: string) => boolean) | undefined => {
		const seated = seatedKindsOf(route, admitted(slot), storageName);
		if (seated === undefined) return undefined;
		const only = 'only' in seated ? new Set([...seated.only, ...membershipKindsOf(seated.only, nodeMap)]) : undefined;
		const apart = 'apart' in seated ? new Set(membershipKindsOf(seated.apart, nodeMap)) : undefined;
		return (kind) => only?.has(kind) ?? !apart!.has(kind);
	};
	const otherFormHoldsNoRoute = (path: readonly SlotStep[], same: readonly SlotRoute[], guaranteed?: Guaranteed): boolean =>
		path.slice(0, -1).some((step, i) => {
			const slot = slotOf(step.owner, step.slot);
			if (slot === undefined) return false;
			const prefix = path.slice(0, i + 1);
			const sharing = same.flatMap(({ path: other }) => (other !== undefined && other.length > i && prefix.every((at, j) => sameStep(at, other[j]!)) ? [other] : []));
			return !sharing.some((other) => other.length === i + 1) && !holdsOnlyForms(guaranteed?.present(prefix) ?? admitted(slot), sharing.map((other) => other[i + 1]!.owner));
		});
	const storageKinds = (refs: readonly NodeRef[], seen = new Set<string>()): string[] =>
		refs.flatMap((ref) => {
			const kind = ref.node === undefined ? ref.parseKind?.name : storageKindOfValue(ref);
			const node = kind === undefined ? undefined : nodeMap.nodes.get(kind);
			if (kind === undefined || node === undefined || seen.has(kind)) return [];
			seen.add(kind);
			const nodeStorage = storageNodeOf(node);
			if (nodeStorage instanceof AssembledSupertype) return [kind, ...storageKinds(nodeStorage.subtypes, seen)];
			if (node.kindId === undefined) return [kind, ...nodeStorage.slots.flatMap((slot) => storageKinds(slot.values, seen))];
			return [kind];
		});
	const holderSlots = [...nodeMap.nodes.values()].flatMap((holder) =>
		holder.kindId === undefined || holder.standsBesideSource === true || isMergeDisplay(holder)
			? []
			: storageNodeOf(holder).slots.flatMap((slot) => {
					const seat = finalSeatOf(slot);
					return (seat === undefined ? [slot] : [seat.rest, seat.last]).map((held) => ({ holder, slot, kinds: new Set(storageKinds(held.values)), last: held === seat?.last }));
				})
	);
	const foldTakesOne = ({ holder, slot, kinds }: Seat): boolean =>
		storageNodeOf(holder).slots.includes(slot) &&
		(holder.foldedInto?.foldedKinds ?? []).some((form) => {
			if (holderSlots.some(({ kinds: held }) => held.has(storageName(form.kind)) && !held.has(storageName(holder.kind)))) return false;
			const shown = storageNodeOf(form).slots.find(({ name }) => name === slot.name);
			if (shown === undefined || slotMinimum(shown) === 2) return false;
			const [alone] = seatsOf(form, shown.propertyName, form.kind, shown, [], []);
			return [...kinds].every((kind) => alone!.kinds.has(kind));
		});
	const emptyByItself = (path: readonly SlotStep[], guaranteed: Guaranteed | undefined): boolean => {
		const leftOut = path.flatMap((step, i) => {
			const slot = slotOf(step.owner, step.slot);
			return slot === undefined || isRequired(slot) || guaranteed?.present(path.slice(0, i + 1)) !== undefined ? [] : [step.owner];
		});
		return leftOut.length > 1 && routes.readEntries.has(leftOut.at(-1)!);
	};
	const emptinessOf = (
		path: readonly SlotStep[],
		seats: readonly Seat[],
		same: readonly SlotRoute[],
		guaranteed: Guaranteed | undefined,
		onlyItem: boolean
	): Pick<PortableSlotRoute, 'minimum' | 'emptyContainer'> => {
		const required = (step: SlotStep): boolean => {
			const slot = slotOf(step.owner, step.slot);
			return slot !== undefined && isRequired(slot);
		};
		const filled = (held: readonly Seat[]): boolean => held.every((seat) => seat.within.every((container) => container.optional !== true)) && path.every(required);
		const lists = seats.filter((seat) => seat.many);
		if (lists.length === 0) return onlyItem && filled(seats) ? { minimum: 1 } : {};
		const neverOne = path.length > 0 && guaranteed?.many([...path.slice(0, -1), { ...path.at(-1)!, anchor: 'only' }]) === true;
		if (lists.every((seat) => isNonEmpty(seat.slot))) return filled(lists) ? { minimum: neverOne || lists.every((seat) => slotMinimum(seat.slot) === 2 && !foldTakesOne(seat)) ? 2 : 1 } : emptyByItself(path, guaranteed) ? { emptyContainer: true } : {};
		if (lists.some((seat) => isNonEmpty(seat.slot))) return {};
		if (lists.some((seat) => seat.final && isRequired(seat.slot))) return emptyByItself(path, guaranteed) ? { emptyContainer: true } : {};
		const leftOut = (seat: Seat): boolean => seat.within.slice(0, -1).some((container) => container.optional === true) || path.some((step) => slotOf(step.owner, step.slot) !== seat.slot && !required(step));
		return otherFormHoldsNoRoute(path, same, guaranteed) || lists.every(leftOut) ? { emptyContainer: true } : {};
	};
	const heldInOptionalMember = (seats: readonly Seat[]): boolean => {
		const placed = seats.filter((seat) => [...seat.kinds].some((kind) => typeOf(kind) !== undefined));
		return !seats.some((seat) => seat.many) && placed.length > 0 && placed.every((seat) => ![...seat.kinds].every(textLeaf) && seat.within.some((container) => container.optional === true));
	};
	const portableSlotOf = (route: SlotRoute, guaranteed?: Guaranteed, siblings: readonly SlotRoute[] = [route]): { readonly slot: PortableSlotRoute; readonly seats: readonly Seat[] } | undefined => {
		if (route.modifier === true || route.spelled === true || route.path === undefined) return undefined;
		const reached = stepsOf(route.path, guaranteed);
		const slot = lastSlot(route.path);
		const routed = seatsOfRoute(route.path, namedKindsOf(route));
		if (reached === undefined || slot === undefined || routed === undefined) return undefined;
		const seatedIn = seatedBy(route, slot);
		const narrowed = seatedIn !== undefined && routed.some((seat) => [...seat.kinds].some((kind) => !seatedIn(kind)));
		const seats = seatedIn === undefined || !narrowed ? routed : routed.flatMap((seat, i) => {
			const kinds = new Set([...seat.kinds].filter(seatedIn));
			return i > 0 && kinds.size === 0 && !seat.many ? [] : [{ ...seat, kinds }];
		});
		const reads = !narrowed ? readsOf(route, slot) : sortedIds(seats.flatMap((seat) => [...seat.kinds].flatMap((kind) => typeOf(kind) ?? [])));
		const multiple = route.route === 'nested' ? route.multiple : isMultiple(slot) && !counted(slot);
		const isRead = (kind: string): boolean => reads?.includes(typeOf(kind)!) === true;
		const takesSome = reads !== undefined && isMultiple(slot) && !multiple && guaranteed?.holdsOneOf(route.path, isRead) !== true;
		const listed = route.list === undefined ? {} : { list: route.list };
		const records = seats.map((seat) => seatRecord(seat, { name: route.name, ...listed, reads }));
		const emptiness = emptinessOf(route.path, seats, siblings.filter((other) => other.name === route.name), guaranteed, buildsOnlyItem({ name: route.name, steps: reached, multiple, ...listed, seats: records }));
		const leftOut = takesSome && emptiness.minimum === undefined;
		const descent = seats.slice(0, Math.max(0, seats.findIndex((seat) => seat.many)));
		const passed = [
			...route.path.map((step, i) => [step.owner, i === 0 ? undefined : slotOf(route.path![i - 1]!.owner, route.path![i - 1]!.slot)] as const),
			...descent.flatMap((seat) => admitted(seat.slot).map((kind) => [kind, seat.slot] as const))
		];
		const emptiable = (route.list === true || route.readsAsList === true) && passed.some(([kind, holder]) => {
			const node = nodeOf(kind);
			return node !== undefined && standsEmpty(node, { nodeMap }, holder);
		});
		const steps = reads === undefined ? reached : endingIn(reached, { ...orderIn(slot, reads), ...(leftOut ? { optional: true as const } : {}) });
		return {
			slot: {
				name: route.name,
				steps,
				multiple,
				...emptiness,
				...(emptiable ? { emptiable: true as const } : {}),
				...listed,
				...(route.readsAsList === true ? { readsAsList: true as const } : {}),
				seats: records,
				...(reads === undefined ? {} : { reads })
			},
			seats
		};
	};
	interface Site {
		readonly path: readonly SlotStep[];
		readonly enters?: string;
	}
	interface Placed extends Site {
		readonly preset: PortablePreset;
		readonly kind?: string;
	}
	interface Frame {
		readonly prefix: readonly SlotStep[];
		readonly owner: string;
		readonly continues?: string;
	}
	interface Filler {
		readonly name: string;
		readonly site: Site;
		readonly slot?: PortableSlotRoute;
	}
	const placedValue = (path: readonly SlotStep[], kind: string): Placed | undefined => {
		const preset = valuePreset(path, kind);
		return preset === undefined ? undefined : { preset, path, kind, ...(preset.kind === undefined ? { enters: kind } : {}) };
	};
	const placedText = (path: readonly SlotStep[], text: string): Placed | undefined => {
		const kind = tokenKind(path, text);
		if (kind !== undefined) return placedValue(path, kind);
		const steps = presetStepsOf(path);
		if (steps === undefined) return undefined;
		const leaf = (seatsOfRoute(path) ?? []).flatMap((seat) => defaultLeaf(seat.slot, seat.kinds)?.leaf ?? [])[0];
		return { preset: { steps, text, ...(leaf === undefined ? presenceOf(lastSlot(path)) : { builder: leaf }) }, path };
	};
	const placedFlag = (route: SlotRoute): Placed | undefined => {
		if (route.modifier !== true || route.path === undefined) return undefined;
		switch (route.route) {
			case 'presence':
				return placedText(route.path, route.token);
			case 'kind':
				return placedValue(route.path, route.kind);
			case 'slot': {
				const slot = lastSlot(route.path);
				const [only, ...more] = slot === undefined ? [] : admitted(slot);
				if (only !== undefined) return more.length > 0 ? undefined : placedValue(route.path, only);
				const spelling = slot?.values.every(isTerminalValue) === true ? slot.values.find(isTerminalValue) : undefined;
				return spelling === undefined ? undefined : placedText(route.path, spelling.value);
			}
			case 'nested':
				return undefined;
		}
	};
	const unsetOf = (flag: Placed): PortablePreset | undefined => {
		const slot = lastSlot(flag.path);
		if (slot === undefined || flag.kind === undefined || !isRequired(slot) || slotFilledWhenOmitted(slot, nodeMap)) return undefined;
		const values = admitted(slot);
		const others = values.filter((kind) => kind !== flag.kind);
		return others.length === 1 && values.length === 2 && values.every((kind) => fixedText.has(kind)) ? placedValue(flag.path, others[0]!)?.preset : undefined;
	};
	const unfilledOf = (kind: string): readonly string[] => {
		const node = nodeOf(kind);
		const nodeStorage = node === undefined ? undefined : storageNodeOf(node);
		if (!(nodeStorage instanceof AbstractAssembledCompound) || textLeaf(kind)) return [];
		return nodeStorage.slots.flatMap((slot) => (slot.registeredOption !== undefined || slotFilledWhenOmitted(slot, nodeMap) ? [] : [slot.name]));
	};
	const samePath = (a: readonly SlotStep[], b: readonly SlotStep[]): boolean => a.length === b.length && a.every((step, i) => sameStep(step, b[i]!));
	const fillsWhole = (filler: Filler, frame: Frame): boolean =>
		filler.slot !== undefined &&
		!filler.slot.multiple &&
		filler.slot.seats.every((seat) => seat.many !== true) &&
		samePath(filler.site.path, frame.prefix) &&
		(filler.slot.reads === undefined || filler.slot.reads.includes(typeOf(frame.owner) ?? -1));
	const throughDefaultForm = (path: readonly SlotStep[], other: readonly SlotStep[]): boolean => {
		const at = path.findIndex((step, i) => other[i] === undefined || !sameStep(step, other[i]!));
		if (at <= 0 || other[at] === undefined || storageName(path[at]!.owner) === storageName(other[at]!.owner)) return false;
		const held = modelSlot(path[at - 1]!.owner, path[at - 1]!.slot)?.kinds ?? [];
		const defaults = held.flatMap((kind) => {
			const form = modelNode(model, kind)?.defaultSubtype;
			return form === undefined || form === null ? [] : concreteKinds(model, [form]).map(storageName);
		});
		return defaults.includes(storageName(path[at]!.owner));
	};
	const unbuiltFills = <F extends { readonly slot: PortableSlotRoute; readonly site: { readonly path: readonly SlotStep[] } }>(fills: readonly F[], required: ReadonlySet<string>): ReadonlySet<F> => {
		const slots = fills.map((fill) => fill.slot);
		const owners = formsOf(fills, required);
		const covers = (i: number, j: number): boolean =>
			slots[i]!.name === slots[j]!.name &&
			JSON.stringify(slots[i]!.requires ?? []) === JSON.stringify(slots[j]!.requires ?? []) &&
			[...shapesOf(slots[j]!)].every((shape) => shapesOf(slots[i]!).has(shape)) &&
			throughDefaultForm(fills[i]!.site.path, fills[j]!.site.path);
		const beaten = (owner: readonly number[]): boolean =>
			owners.some((other) => other !== owner && owner.every((j) => other.includes(j) || other.some((i) => !owner.includes(i) && covers(i, j))));
		const kept = owners.filter((owner) => !beaten(owner));
		return new Set(fills.filter((_, j) => !kept.some((owner) => owner.includes(j))));
	};
	const through =(site: Site, prefix: readonly SlotStep[], at: SlotStep): boolean =>
		site.path.length > prefix.length && prefix.every((step, i) => sameStep(step, site.path[i]!)) && sameStep(at, site.path[prefix.length]!);
	const framesOf = (site: Site): Frame[] => [
		...site.path.slice(1).map((step, i): Frame => ({ prefix: site.path.slice(0, i + 1), owner: step.owner, continues: step.slot })),
		...(site.enters === undefined ? [] : [{ prefix: site.path, owner: site.enters }])
	];
	const distinguishingOf = (frame: Frame): readonly string[] => {
		const at = frame.prefix.at(-1);
		const held = at === undefined ? undefined : modelSlot(at.owner, at.slot);
		const siblings = concreteKinds(model, held?.kinds ?? []).filter((kind) => storageName(kind) !== storageName(frame.owner));
		if (siblings.length === 0) return [];
		const named = new Set(siblings.flatMap((kind) => shownSlots(model, kind).map((slot) => slot.name)));
		return shownSlots(model, frame.owner).flatMap((slot) => (slot.required && slot.registered !== true && !named.has(slot.name) ? [slot.name] : []));
	};
	const frameKey = (frame: Frame): string => [...frame.prefix.map((step) => `${storageName(step.owner)}.${step.slot}`), storageName(frame.owner)].join('/');
	const slotFillersOf = (
		frame: Frame,
		fillers: readonly Filler[],
		presets: readonly Site[]
	): { readonly groups: readonly (readonly string[])[]; readonly gaps: readonly string[] } => {
		const groups: string[][] = [];
		const gaps: string[] = [];
		for (const slot of new Set([...unfilledOf(frame.owner), ...distinguishingOf(frame)])) {
			if (slot === frame.continues) continue;
			const at = { owner: frame.owner, slot };
			if (presets.some((preset) => through(preset, frame.prefix, at))) continue;
			const names = [...new Set(fillers.flatMap((filler) => (through(filler.site, frame.prefix, at) ? [filler.name] : [])))].sort();
			if (names.length === 0) gaps.push(slot);
			else groups.push(names);
		}
		const whole = gaps.length === 0 ? [] : [...new Set(fillers.flatMap((filler) => (fillsWhole(filler, frame) ? [filler.name] : [])))].sort();
		return whole.length === 0 ? { groups, gaps } : { groups: [...groups, whole], gaps: [] };
	};
	const fillersOf = (frame: Frame, fillers: readonly Filler[], presets: readonly Site[]): readonly (readonly string[])[] | undefined => {
		const { groups, gaps } = slotFillersOf(frame, fillers, presets);
		return gaps.length === 0 ? groups : undefined;
	};
	const formAt = (site: Site, kind: string, slot: string, forms: readonly string[]): string | null | undefined => {
		const first = site.path[0];
		if (first === undefined || !sameStep(first, { owner: kind, slot })) return undefined;
		const next = site.path[1]?.owner ?? site.enters;
		return next !== undefined && forms.includes(storageName(next)) ? storageName(next) : null;
	};
	const bareFormSlotsOf = (kind: string, claimed: readonly Site[], routed: readonly { readonly site: Site; readonly seats: readonly Seat[] }[]): { readonly slot: string; readonly forms: readonly string[]; readonly bare: readonly string[] }[] => {
		const unfilled = unfilledOf(kind);
		return (modelNode(model, kind)?.slots ?? []).flatMap((slot) => {
			if (slot.mounts === undefined || !unfilled.includes(slot.name)) return [];
			const forms = Object.keys(slot.mounts).map(storageName);
			if (claimed.some((site) => formAt(site, kind, slot.name, forms) !== undefined)) return [];
			const at = [{ owner: kind, slot: slot.name }];
			const requiredThrough = (form: string, steps: readonly { readonly owner: string; readonly slot: string | undefined }[]): boolean =>
				steps.length > 0 && storageName(steps[0]!.owner) === form && steps.every(({ owner, slot }) => slot !== undefined && requiredSlot(owner, slot));
			const givenBy = (form: string): boolean =>
				routed.some(({ site, seats }) => {
					if (!samePath(site.path.slice(0, 1), at)) return false;
					const below = site.path.slice(1);
					if (below.length > 0) return requiredThrough(form, below);
					return seats.some(({ entered }) => requiredThrough(form, stepsThrough(entered)));
				});
			const bare = forms.filter((form) => !givenBy(form) && fillersOf({ prefix: at, owner: form }, [], claimed) !== undefined);
			return bare.length === 0 ? [] : [{ slot: slot.name, forms, bare }];
		});
	};
	const product = <T,>(lists: readonly (readonly T[])[]): T[][] => lists.reduce<T[][]>((acc, list) => acc.flatMap((head) => list.map((item) => [...head, item])), [[]]);
	const formDiagnostics: PickDiagnostic[] = [];
	const totalIntegerReads = new Set<number>();
	const partialIntegerReads = new Set<number>();
	const unfilledBy = new Map<string, Set<string>>();

	interface RefinedForm extends TestedForm {
		readonly own: boolean;
	}
	const refinedFormsOf = (kind: string, entry: ReadEntry): readonly RefinedForm[] => {
		const entries = routes.readEntries.get(kind) ?? [];
		const own = entries.filter((other) => other.vocab === entry.vocab).map((other) => formOf(kind, other));
		const isForm = (form: TestedForm | undefined): form is TestedForm => form !== undefined;
		return [...(own.every(isForm) ? own.map((form) => ({ ...form, own: true })) : []), ...formsReadBefore(kind, entry, entries).map((form) => ({ ...form, own: false }))];
	};
	const reaches = (path: readonly SlotStep[], pin: RefinedForm): boolean => path.length >= pin.path.length && pin.path.every((step, i) => sameStep(step, path[i]!));
	const endsAt = (path: readonly SlotStep[], pin: RefinedForm): boolean => reaches(path, pin) && path.length === pin.path.length;
	const entersPinned = (path: readonly SlotStep[], pin: RefinedForm): boolean => {
		const next = path[pin.path.length];
		return reaches(path, pin) && next !== undefined && holdsKind(pin.kinds, next.owner) !== pin.own;
	};
	const outOfForms = (path: readonly SlotStep[], pins: readonly RefinedForm[]): boolean => {
		const own = pins.filter((pin) => pin.own);
		return pins.some((pin) => !pin.own && entersPinned(path, pin)) || (own.length > 0 && own.every((pin) => entersPinned(path, pin)));
	};
	const narrowedBy = (path: readonly SlotStep[], at: Seat, pin: RefinedForm): Seat | undefined => {
		if (!endsAt(path, pin)) return at;
		const [first] = at.entered;
		if (first !== undefined) return holdsKind(pin.kinds, first) === pin.own ? at : undefined;
		if (at.kinds.size === 0) return at;
		const kinds = new Set([...at.kinds].filter((held) => holdsKind(pin.kinds, held) === pin.own));
		return kinds.size === 0 ? undefined : { ...at, kinds, refined: new Set([...at.refined].filter((held) => kinds.has(held))) };
	};
	const pinnedSeat = (path: readonly SlotStep[], seat: Seat, pins: readonly RefinedForm[]): Seat | undefined => {
		const at = pins.filter((pin) => !pin.own).reduce<Seat | undefined>((kept, pin) => (kept === undefined ? kept : narrowedBy(path, kept, pin)), seat);
		const own = pins.filter((pin) => pin.own && endsAt(path, pin));
		if (at === undefined || own.length === 0) return at;
		const forms = own.flatMap((pin) => narrowedBy(path, at, pin) ?? []);
		if (forms.includes(at)) return at;
		if (forms.length <= 1) return forms[0];
		return { ...at, kinds: new Set(forms.flatMap((form) => [...form.kinds])), refined: new Set(forms.flatMap((form) => [...form.refined])) };
	};
	const formRoutes = (routed: readonly RoutedFill[], path: readonly SlotStep[], tested: readonly string[]): readonly RoutedFill[] =>
		routed.filter(({ site, seats }) => {
			if (site.path.length < path.length || !path.every((step, i) => sameStep(step, site.path[i]!))) return false;
			const next = site.path[path.length];
			return next === undefined ? seats.some((seat) => seat.kinds.size === 0 || [...seat.kinds].some((held) => tested.includes(held))) : tested.includes(next.owner);
		});
	const builtThrough = (guaranteed: Guaranteed, routed: readonly RoutedFill[], path: readonly SlotStep[]): boolean => {
		const tested = guaranteed.present(path);
		const reaching = tested === undefined ? [] : formRoutes(routed, path, tested);
		return reaching.length > 0 && reaching.every(({ site }) => site.path.length > path.length);
	};
	const fillingSlot = (guaranteed: Guaranteed, routed: readonly RoutedFill[], path: readonly SlotStep[]): string | undefined => {
		const tested = guaranteed.present(path);
		if (tested === undefined) return undefined;
		const reaching = formRoutes(routed, path, tested).filter(({ site, slot }) => site.path.length === path.length || slot.steps[path.length - 1]?.mounted?.call !== 'merge');
		const [only] = reaching;
		if (only === undefined || reaching.some(({ name }) => name !== only.name)) return undefined;
		const fills = ({ site, seats }: RoutedFill): boolean =>
			site.path.length === path.length && seats.length > 0 && seats.every((seat) => seat.kinds.size > 0 && [...seat.kinds].every((held) => tested.includes(held)));
		return reaching.every(fills) ? only.name : undefined;
	};
	const tokenText = (token: AbstractAssembledCompound, input: string | null, preferred: string | null): string => {
		const part = (layout: unknown): string => {
			const node = layout as { readonly slot?: string } & Readonly<Record<string, unknown>>;
			if (node.slot !== undefined) {
				const role = token.slots.find((candidate) => candidate.fieldName === node.slot)?.delimiterRole;
				return role === 'input' ? (input ?? '') : role === 'preferred' ? (preferred ?? '') : '';
			}
			const [type, held] = Object.entries(node).find(([key]) => key !== 'multiplicity' && key !== 'separator')!;
			if (type === SEQ) return (held as readonly unknown[]).map(part).join('');
			if (type === STRING) return held as string;
			return type !== CHOICE && Array.isArray(held) && held.length === 1 ? part(held[0]) : '';
		};
		return part(token.templateLayout);
	};
	const spelledReadsOf = (kind: string) => {
		const node = nodeOf(kind);
		if (node === undefined) return undefined;
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AbstractAssembledCompound) || nodeStorage.delimiterFacets === undefined) return undefined;
		const open = nodeStorage.delimiterFacets.open;
		const opener = nodeStorage.slots.find((slot) => slot.name === open)?.values.find(isNodeRef);
		const token = opener === undefined ? undefined : nodeMap.nodes.get(storageKindOfRef(opener.node));
		if (!isDelimiterToken(token)) return undefined;
		const input = token.slots.find((slot) => slot.delimiterRole === 'input');
		const preferred = token.slots.find((slot) => slot.delimiterRole === 'preferred');
		const openerSlots = JSON.stringify(subjectOf(node.kind, open)?.slots);
		const readsOpener = (plan: QueryPlan<QuerySubject>): boolean => {
			switch (plan.op) {
				case 'eq':
				case 'match':
				case 'present':
				case 'absent':
					return 'slots' in plan && JSON.stringify(plan.slots) === openerSlots;
				case 'not':
					return readsOpener(plan.of);
				case 'and':
				case 'or':
					return plan.of.every(readsOpener);
				default:
					return false;
			}
		};
		const id = typeOf(kind);
		const entries = readableEntries((id === undefined ? [] : (tableEntries.get(id) ?? [])).map((entry) => ({ path: entry.vocab, refines: entry.refines, within: entry.claim.within, test: readTest(entry), entry })));
		const spelled = entries.filter(({ test }) => test.every((condition) => condition.via.length === 0 && readsOpener(condition.plan)));
		const readAs = (member: string | null, preference: string | null): string | undefined => {
			const text = tokenText(token, member, preference);
			const holding = spelled.filter(({ test }) => test.every((condition) => holds(condition.plan, { texts: () => [text], empty: () => false })));
			return holding.find((at) => !holding.some((other) => other.refines.includes(at.path)))?.path;
		};
		return { node, open, token, input, preferred, entries, decided: spelled.length === entries.length, readAs };
	};
	const freeTextClosedBy = new Map<ReadEntry, readonly string[]>();
	for (const kind of routes.readEntries.keys()) {
		const reads = spelledReadsOf(kind);
		const readsStorage = storageNodeOf(reads?.node);
		const freeText = readsStorage instanceof AbstractAssembledCompound ? readsStorage.freeText : undefined;
		const gate = freeText?.gate;
		if (reads === undefined || gate === undefined || gate.token !== reads.token.kind || !reads.decided) continue;
		const quotes = reads.preferred === undefined ? [null] : reads.preferred.values.flatMap((value) => (isTerminalValue(value) ? [value.value] : []));
		const opened = new Set(gate.spellings.flatMap((spelling) => quotes.flatMap((quote) => reads.readAs(spelling, quote) ?? [])));
		for (const { entry } of reads.entries) if (!opened.has(entry.vocab)) freeTextClosedBy.set(entry, freeText!.opened);
	}
	const delimiterPresets = (kind: string, entry: ReadEntry): readonly Placed[] => {
		const reads = spelledReadsOf(kind);
		if (reads === undefined) return [];
		const { open, token, input, preferred, readAs } = reads;
		const inputs = input === undefined ? [null] : [...(isRequired(input) ? [] : [null]), ...(buildableMembersOf(input) ?? [])];
		const preferences = preferred === undefined ? [null] : (buildableMembersOf(preferred) ?? []);
		const won = inputs.flatMap((member) => preferences.flatMap((preference) => (readAs(member, preference) === entry.vocab ? [[member, preference] as const] : [])));
		const wonInputs = [...new Set(won.map(([member]) => member))];
		const wonPreferences = [...new Set(won.map(([, preference]) => preference))];
		if (won.length !== wonInputs.length * wonPreferences.length)
			throw emitShapeFailure({ code: 'portable-vocabulary-mismatch', message: `${entry.vocab} claims ${token.kind} by spellings that are no product of its facets' texts` });
		const presetAt = (facet: AssembledNonterminal | undefined, members: readonly (string | null)[], satisfied: boolean): readonly Placed[] => {
			const among = members.flatMap((member) => (member === null ? [] : [member]));
			const [first] = among;
			if (facet === undefined || first === undefined || among.length < members.length || satisfied) return [];
			const placed = placedText([{ owner: kind, slot: open }, { owner: token.kind, slot: facet.name }], first);
			return placed === undefined ? [] : [among.length === 1 ? placed : { ...placed, preset: { ...placed.preset, among } }];
		};
		return [...presetAt(input, wonInputs, false), ...presetAt(preferred, wonPreferences, preferred?.optionDefaultArm !== undefined && wonPreferences.includes(preferred.optionDefaultArm))];
	};
	const stepsThrough = (entered: readonly string[]): readonly SlotStep[] => entered.map((owner) => ({ owner, slot: routes.containers.get(owner)?.slot ?? '' }));
	interface TextTest {
		readonly path: readonly SlotStep[];
		readonly test: { readonly text: string } | { readonly pattern: string };
		readonly slot?: PortableSlotText;
	}
	const textTestsOf = (kind: string, entry: ReadEntry, routed: readonly RoutedFill[]): readonly TextTest[] =>
		guardedOf(entry).claim.predicates.flatMap((predicate): readonly TextTest[] => {
			const [compared, ...more] = predicate.arguments;
			if ((predicate.operator !== 'match' && predicate.operator !== 'eq') || compared === undefined || more.length > 0 || !('text' in compared)) return [];
			const site = predicate.subject ?? { up: 0, down: [] };
			const path = held(kind, site);
			if (path === undefined || path.length === 0) return [];
			const anchors = site.down.map((selector) => selector.anchor);
			const anchor = anchors.at(-1) ?? null;
			const test = predicate.operator === 'eq' ? { text: compared.text } : { pattern: compared.text };
			const expressible = anchors.slice(0, -1).every((at) => at === null) && (anchor === null || anchor === 'first');
			const name = expressible ? routed.find(({ site: at, seats }) => [[], ...seats.map(({ entered }) => stepsThrough(entered))].some((steps) => samePath([...at.path, ...steps], path)))?.name : undefined;
			return [{ path: [...path.slice(0, -1), { ...path.at(-1)!, ...(anchor === null ? {} : { anchor }) }], test, ...(name === undefined ? {} : { slot: { slot: name, ...(anchor === null ? {} : { first: true as const }), ...test } }) }];
		});
	const reads = (test: TextTest['test'], text: string): boolean => ('text' in test ? test.text === text : new RegExp(test.pattern, 'u').test(text));
	const holderTestsOf = (entry: ReadEntry): readonly string[] => {
		const { claim, children, stated } = guardedOf(entry);
		return [...[...claim.predicates, ...children].filter((test) => (test.subject?.up ?? 0) > 0), ...(stated === undefined ? [] : [stated])].map((test) => JSON.stringify(test));
	};
	const sameHolder = (other: ReadEntry, entry: ReadEntry): boolean =>
		(other.claim.within.length === 0 && other.stated === undefined) || (other.claim.within.join('/') === entry.claim.within.join('/') && holderTestsOf(other).every((test) => holderTestsOf(entry).includes(test)));
	const readTextsOf = (kind: string, entry: ReadEntry, routed: readonly RoutedFill[], guaranteed: Guaranteed): PortableReadTexts | undefined => {
		const entries = routes.readEntries.get(kind) ?? [];
		const before = formsReadBefore(kind, entry, entries);
		const made = textTestsOf(kind, entry, routed);
		const others = entries.flatMap((other): readonly (readonly PortableSlotText[])[] => {
			const precedes = other.refines.includes(entry.vocab) || entries.indexOf(other) < entries.indexOf(entry);
			const samePart = portablePathHasFacts(entry.vocab, other.vocab) && (other.vocab === entry.vocab || other.template === undefined);
			if (!precedes || !sameHolder(other, entry) || samePart || entry.refines.includes(other.vocab)) return [];
			const texts = textTestsOf(kind, other, routed);
			const compared = texts.filter(({ path, test }) => !made.some((own) => samePath(own.path, path) && JSON.stringify(own.test) === JSON.stringify(test)));
			const stated = (compared.length > 0 ? compared : texts).flatMap(({ slot }) => slot ?? []);
			if (stated.length === 0) return [];
			const verdicts = [
				...texts.map(({ path, test, slot }) => {
					const text = slot === undefined ? guaranteed.pinned(path) : undefined;
					return slot !== undefined || (text === undefined ? undefined : reads(test, text));
				}),
				...guardedOf(other).children.filter((child) => child.subject.up === 0).map((child) => {
					const path = 'kinds' in child ? held(kind, child.subject) : undefined;
					if (path === undefined || !('kinds' in child)) return undefined;
					if (texts.some(({ slot, path: tested }) => slot !== undefined && tested.length >= path.length && path.every((step, i) => sameStep(step, tested[i]!)))) return true;
					const given = guaranteed.present(path);
					const asked = concreteKinds(model, child.kinds);
					if (given === undefined) return before.some((form) => samePath(form.path, path) && asked.every((named) => holdsKind(form.kinds, named))) ? false : undefined;
					return given.every((named) => asked.includes(named)) ? true : given.some((named) => asked.includes(named)) ? undefined : false;
				}),
				...other.absent.map((slot) => (entry.absent.includes(slot) ? true : entry.present.includes(slot) ? false : undefined)),
				...(other.pins.length > 0 || other.separated === true ? [undefined] : [])
			];
			if (verdicts.includes(false)) return [];
			if (verdicts.includes(undefined))
				throw emitShapeFailure({ code: 'portable-vocabulary-mismatch', message: `${kind} as ${other.vocab} compares ${stated.map(({ slot }) => slot).join(' and ')} with texts beside a test a build of ${entry.vocab} cannot make` });
			return [stated];
		});
		const own = entry.template === undefined && entry.claim.modifier === undefined ? made.flatMap(({ slot }) => (slot !== undefined && 'pattern' in slot ? [slot] : [])) : [];
		const holdsAll = (tests: readonly PortableSlotText[], within: readonly PortableSlotText[]): boolean => tests.every((test) => within.some((one) => JSON.stringify(one) === JSON.stringify(test)));
		const least = others.filter((tests, i) => !others.some((fewer, j) => i !== j && holdsAll(fewer, tests) && (fewer.length < tests.length || j < i)));
		return own.length === 0 && least.length === 0 ? undefined : { own, others: least };
	};
	const armsOf = (kind: string, entry: ReadEntry): Arm[] => {
		const node = nodeOf(kind);
		const id = typeOf(kind);
		if (node === undefined || id === undefined) throw new Error(`portable build: ${kind} reads as ${entry.vocab} but has no kind id`);
		const refined = refinedFormsOf(kind, entry);
		const forms = refined.filter((pin) => pin.own).length;
		const guaranteed = guaranteedBy(model, entry);
		const claimsOfPath = (routes.readEntries.get(kind) ?? []).filter((other) => other.vocab === entry.vocab).map((other) => guaranteedBy(model, other));
		const pinnedOut = new Set<readonly SlotStep[]>();
		const routedAll = entryRoutes(entry).flatMap((route) => {
			const path = route.path;
			if (path === undefined) return [];
			if (outOfForms(path, refined) || claimsOfPath.every((claim) => entersOtherKind(path, claim)) || path.some((_, i) => guaranteed.absent(path.slice(0, i + 1)))) return (pinnedOut.add(path), []);
			const built = portableSlotOf(route, guaranteed, entryRoutes(entry));
			if (built === undefined) return [];
			const seats = built.seats.flatMap((seat) => pinnedSeat(path, seat, refined) ?? []);
			if (seats.length === 0 && built.seats.length > 0) return (pinnedOut.add(path), []);
			return [{ seats, slot: { ...built.slot, seats: seats.map((seat) => seatRecord(seat, built.slot)) }, name: route.name, site: { path }, ...(route.readOnly === true ? { readOnly: true as const } : {}) }];
		});
		const stepped = new Set(routedAll.flatMap(({ name, slot, seats }) => (seats.some((seat) => seat.within.length === 0) ? [`${name} ${landingOf(slot.steps, [])}`] : [])));
		const routed = routedAll.flatMap((route) => {
			const seats = route.seats.filter((seat) => seat.within.length === 0 || !stepped.has(`${route.name} ${landingOf(route.slot.steps, seat.within)}`));
			return seats.length === 0 ? [] : [{ ...route, seats, slot: { ...route.slot, seats: seats.map((seat) => seatRecord(seat, route.slot)) } }];
		});
		const twice = landsTwice(routed.map(({ slot }) => slot));
		if (twice !== undefined) throw emitShapeFailure({ code: 'portable-vocabulary-mismatch', message: `${entry.vocab}: ${kind}'s slot ${twice.route.name} lands on ${twice.landing} by two routes` });
		const flagged = entry.slots.flatMap((route) => {
			const placed = placedFlag(route);
			return placed === undefined ? [] : [{ ...placed, name: route.name }];
		});
		const spelledMembers = entryRoutes(entry).flatMap((route) => {
			const text = spelledMemberText(model, route);
			return text === undefined ? [] : [{ spelled: route.name, value: text, ...(route.list === true ? { list: true as const } : {}) }];
		});
		const readTexts = readTextsOf(kind, entry, routed, guaranteed);
		const tested = new Set<string>();
		const guarded = guardedOf(entry);
		const spelledPaths = guarded.claim.predicates.flatMap((predicate) => {
			const [value, ...more] = predicate.arguments;
			if (predicate.operator !== 'eq' || value === undefined || more.length > 0 || !('text' in value)) return [];
			const path = held(kind, predicate.subject ?? { up: 0, down: [] });
			return path === undefined ? [] : [JSON.stringify(path)];
		});
		const routedTexts = guarded.claim.predicates.flatMap((predicate) => {
			const [value, ...more] = predicate.arguments;
			if (predicate.operator !== 'eq' || value === undefined || more.length > 0 || !('text' in value)) return [];
			const route = entryRoutes(entry).find((candidate) => candidate.modifier !== true && candidate.name === predicate.capture);
			return route === undefined ? [] : [{ predicate, pick: { slot: route.name, texts: [value.text] } }];
		});
		if (routedTexts.length > 1)
			throw emitShapeFailure({ code: 'portable-vocabulary-mismatch', message: `${kind} as ${entry.vocab} compares ${routedTexts.map(({ pick }) => pick.slot).join(' and ')} with texts, and an arm is picked by one slot` });
		const picking = new Set(routedTexts.map(({ predicate }) => predicate));
		const claimed = [
			...delimiterPresets(kind, entry),
			...entry.pins.flatMap((pin) => {
				const path = held(kind, { up: 0, down: [{ field: pin.slot, kind: null, after: null, anchor: null }] });
				const placed = path === undefined ? undefined : placedText(path, pin.text);
				return placed === undefined ? [] : [placed];
			}),
			...guarded.children.flatMap((child) => {
				const path = held(kind, child.subject);
				if (path === undefined) return [];
				if ('text' in child) return placedText(path, child.text) ?? [];
				if ('kinds' in child) {
					if (spelledPaths.includes(JSON.stringify(path))) return [];
					const filler = fillingSlot(guaranteed, routed, path);
					if (filler !== undefined) return (tested.add(filler), []);
					if (forms > 1 && builtThrough(guaranteed, routed, path)) return [];
					return child.kinds.length === 1 ? (placedValue(path, child.kinds[0]!) ?? []) : [];
				}
				return [];
			}),
			...guarded.claim.predicates.flatMap((predicate) => {
				const [value, ...more] = predicate.arguments;
				if (picking.has(predicate) || predicate.operator !== 'eq' || value === undefined || more.length > 0 || !('text' in value)) return [];
				const site = predicate.subject ?? { up: 0, down: [] };
				if (site.down.length === 0 && fixedText.get(node.kind) === value.text) return [];
				const path = held(kind, site);
				return path === undefined ? [] : (placedText(path, value.text) ?? []);
			})
		];
		const keys = (preset: PortablePreset): string => preset.steps.map((step) => step.key).join('.');
		const mounts = mountHoldersOf(model, storageName(kind)).flatMap(({ holder, slot }) => {
			const mount = mountAt(holder, slot, kind);
			if (mount === undefined) return [];
			if (mount.mounted.outer !== undefined) throw emitShapeFailure({ code: 'portable-vocabulary-mismatch', message: `${kind} builds through ${mount.builder}, which seats its holder in another holder's key` });
			if (holderOf(holder) !== undefined) throw emitShapeFailure({ code: 'portable-vocabulary-mismatch', message: `${kind} builds through ${mount.builder}, whose holder ${holder} is itself mounted` });
			const holderId = typeOf(holder);
			if (holderId === undefined) throw new Error(`portable build: ${kind} builds through ${mount.builder}, whose holder ${holder} has no kind id`);
			return [{ builder: mount.builder, mounted: { ...mount.mounted, holder: holderId }, site: [holderId, mount.mounted.key] as const }];
		});
		const [mount] = mounts;
		const builder = mount?.builder ?? builderOf(kind);
		const builds = storageName(kind);
		const builtId = id;
		const seated = builder === undefined && !fixedText.has(node.kind) ? nodeOf(sourceName(node.kind))?.factoryShape : undefined;
		const shape = spelledNumberShape(node.kind, node);
		const combos = product(bareFormSlotsOf(kind, claimed, routed).map(({ slot, forms, bare }) => [...bare, null].map((choice) => ({ slot, forms, bare, choice }))));
		if (combos.length > FORM_PRODUCT_LIMIT) formDiagnostics.push({ code: 'portable-form-product', path: entry.vocab, kinds: [kind], arms: combos.length });
		const spelledHere = [...(routes.readEntries.get(kind) ?? [])]
			.sort((a, b) => a.index - b.index)
			.flatMap((other) => {
				const fact = factOf(other);
				return fact === undefined ? [] : [{ fact, entry: other }];
			});
		const spelledFact = (name: string): PortableSpelledFact => {
			const group = spelledHere.filter(({ fact }) => fact.name === name);
			return portableSpelledFactOf(group[0]!.fact, group.map(({ entry }) => entry), model, routes, (spelled) => renderBodyOf(bodies, nodeMap, spelled));
		};
		const spelledFacts = [
			...new Set(spelledHere.flatMap(({ fact }) => (fact.path === entry.vocab || (fact.modifier !== undefined && flagsOf(entry.vocab).includes(fact.modifier)) ? [fact.name] : [])))
		].map(spelledFact);
		const arms = combos.flatMap((combo): Arm[] => {
			const keeps = (site: Site): boolean =>
				combo.every(({ slot, forms, bare, choice }) => {
					const form = formAt(site, kind, slot, forms);
					return form === undefined || (choice === null ? form === null || !bare.includes(form) : form === choice);
				});
			const placed = [...claimed, ...combo.flatMap(({ slot, choice }) => (choice === null ? [] : (placedValue([{ owner: kind, slot }], choice) ?? [])))];
			const fills = inGrammarOrder(routed.filter(({ site }) => keeps(site)));
			const replaced = (site: Site): boolean =>
				fills.some((fill) => samePath(fill.site.path, site.path));
			const flags = flagged.filter(keeps);
			const flagFillers = flags.map(({ name, path, enters }): Filler => ({ name, site: { path, ...(enters === undefined ? {} : { enters }) } }));
			const groupsOf = (frames: readonly Frame[], fillers: readonly Filler[]): readonly (readonly string[])[] | undefined =>
				frames.reduce<(readonly string[])[] | undefined>((groups, frame) => {
					const found = groups === undefined ? undefined : fillersOf(frame, fillers, placed);
					return groups === undefined || found === undefined ? undefined : [...groups, ...found];
				}, []);
			const armFrames = [{ prefix: [], owner: kind }, ...placed.flatMap((site) => framesOf(replaced(site) ? { path: site.path } : site))];
			const armKeys = new Set(armFrames.map(frameKey));
			const requiresOf = (fill: (typeof fills)[number], fillers: readonly Filler[]): readonly (readonly string[])[] | undefined =>
				groupsOf(
					framesOf(fill.site).filter((frame) => !armKeys.has(frameKey(frame))),
					fillers
				);
			const completable = (open: typeof fills): typeof fills => {
				const next = open.filter((fill) => requiresOf(fill, [...open, ...flagFillers]) !== undefined);
				return next.length === open.length ? open : completable(next);
			};
			const survivors = completable(fills);
			const fillers = [...survivors, ...flagFillers];
			if (groupsOf(armFrames, fillers) === undefined) {
				const gaps = unfilledBy.get(kind) ?? unfilledBy.set(kind, new Set()).get(kind)!;
				for (const frame of armFrames) for (const slot of slotFillersOf(frame, fillers, placed).gaps) gaps.add(`${frame.owner}.${slot}`);
				return [];
			}
			const completed = survivors.map((fill) => {
				const requires = [...new Map(requiresOf(fill, fillers)!.map((group) => [group.join(','), group])).values()];
				return { ...fill, slot: { ...fill.slot, ...(requires.length === 0 ? {} : { requires }) } };
			});
			const presets = placed.map(({ preset }) => preset);
			const claimedPresets = new Set(claimed.map(({ preset }) => preset));
			const deepest = presets.filter((preset) => !presets.some((other) => other !== preset && keys(other).startsWith(`${keys(preset)}.`)));
			const claimedText = readsText(entry.vocab) && !fixedText.has(kind) ? claimedTextOf(kind, entry.vocab, claimed, deepest) : undefined;
			const flagSteps: Record<string, PortableModifierStep> = {};
			for (const flag of flags) {
				const other = unsetOf(flag);
				const unset = [...(flagSteps[flag.name]?.unset ?? []), ...(other === undefined ? [] : [other])];
				flagSteps[flag.name] = { presets: [...(flagSteps[flag.name]?.presets ?? []), flag.preset], ...(unset.length === 0 ? {} : { unset }) };
			}
			for (const spelled of (routes.readEntries.get(kind) ?? []).filter((other) => other.vocab === entry.vocab && other.claim.modifier !== undefined && other.template !== undefined))
				flagSteps[spelled.claim.modifier!] = { ...(flagSteps[spelled.claim.modifier!] ?? { presets: [] }), template: portableTemplate(spelled.template!) };
			for (const route of entry.slots) {
				if (route.route !== 'delimiter') continue;
				const list = route.path === undefined ? undefined : (stepsOf(route.path) ?? refuseList(route.name, entry.vocab));
				flagSteps[route.name] = { ...(flagSteps[route.name] ?? { presets: [] }), delimiter: route.delimiter, ...(list === undefined ? {} : { list }) };
			}
			for (const flag of CARRIES_NODE_FLAGS[entry.vocab] ?? []) {
				const step = flagSteps[flag];
				if (step !== undefined) flagSteps[flag] = { ...step, carriesNode: true };
			}
			const sharingAt = (path: readonly SlotStep[], i: number): readonly { readonly name: string; readonly path: readonly SlotStep[] }[] =>
				survivors.flatMap(({ name, site: { path: other } }) => (other.length < i || !path.slice(0, i).every((step, j) => sameStep(step, other[j]!)) ? [] : [{ name, path: other }]));
			const holdsOnly = (step: SlotStep, kind: string): boolean => {
				const slot = slotOf(step.owner, step.slot);
				const kinds = slot === undefined ? [] : [...new Set(admitted(slot).map(storageName))];
				return kinds.length === 1 && kinds[0] === storageName(kind);
			};
			const covered = (name: string, path: readonly SlotStep[], i: number): boolean => {
				const sharing = sharingAt(path, i);
				if (sharing.some((other) => other.path.length === i)) return false;
				const forms = new Set(sharing.map((other) => storageName(other.path[i]!.owner)));
				return [...forms].every((form) => sharing.some((other) => other.name === name && storageName(other.path[i]!.owner) === form && requiredPath(name, other.path, i)));
			};
			const requiredPath = (name: string, path: readonly SlotStep[], from = 0, emptied = false): boolean =>
				path.slice(from).every((step, k) => {
					const i = from + k;
					return (
						((emptied && i > 0) || requiredSlot(step.owner, step.slot) || guaranteed.present(path.slice(0, i + 1)) !== undefined) &&
						(i === 0 ||
							(k === 0 && from > 0) ||
							holdsOnly(path[i - 1]!, step.owner) ||
							armKeys.has(frameKey({ prefix: path.slice(0, i), owner: step.owner })) ||
							covered(name, path, i))
					);
				});
			const dropped = new Set(fills.flatMap(({ site }) => (survivors.some((fill) => fill.site === site) ? [] : [site.path])));
			const sharedSlot = (name: string, path: readonly SlotStep[]): boolean =>
				completed.some(
					({ name: other, site, slot }) =>
						other !== name &&
						site.path.length >= path.length &&
						path.every((step, i) => sameStep(step, site.path[i]!)) &&
						!(slot.requires ?? []).some((group) => group.every((needed) => needed === name))
				);
			const alwaysReached = (emptied: boolean): readonly string[] =>
				entryRoutes(entry).flatMap((route) =>
					route.modifier !== true &&
					route.spelled !== true &&
					route.path !== undefined &&
					keeps({ path: route.path }) &&
					!dropped.has(route.path) &&
					!pinnedOut.has(route.path) &&
					!sharedSlot(route.name, route.path) &&
					!completed.some(({ site, seats }) => site.path === route.path && heldInOptionalMember(seats)) &&
					requiredPath(route.name, route.path, 0, emptied)
						? [route.name]
						: []
				);
			const required = new Set([...[...tested].filter((name) => survivors.some((fill) => fill.name === name)), ...alwaysReached(false)]);
			const containersStand = (path: readonly SlotStep[]): boolean => path.slice(0, -1).every((step, i) => requiredSlot(step.owner, step.slot) || guaranteed.present(path.slice(0, i + 1)) !== undefined);
			const readAsEmpty = (name: string): boolean => {
				const own = completed.filter(({ slot }) => slot.name === name);
				return own.length > 0 && own.every(({ slot, site }) => slot.list === true && (slot.emptyContainer !== true || containersStand(site.path)) && slot.minimum === undefined && site.path.length > 1);
			};
			const standing = new Set(alwaysReached(true).filter((name) => !required.has(name) && readAsEmpty(name)));
			const valueScalar = valueScalarOf(entry.vocab);
			if (valueScalar !== undefined && shape === undefined) formDiagnostics.push({ code: 'portable-value-unshaped', path: entry.vocab, kinds: [kind] });
			const contentSlot = lexedContentSlot(node);
			const config = builder !== undefined && builders.get(builder) === 'config';
			const scalar = armScalar(shape, valueScalar === undefined ? undefined : (kindValueScalars.get(kind) ?? valueScalar));
			if (entry.claim.exact === true && scalar !== 'float') throw emitShapeFailure({ code: 'portable-vocabulary-mismatch', message: `${kind} as ${entry.vocab} states an exact value, which only a float can miss` });
			const spellsValue = numberSlotsSpellValue(node, config);
			const stamped = new Set((modelNode(model, node.kind)?.slots ?? []).flatMap((slot) => (slot.valueSource === true ? [slot.name] : [])));
			const numericSlots = scalar === undefined || builder === undefined || !spellsValue ? [] : storageNodeOf(node).slots.filter((slot) => stamped.has(slot.name));
			const numericKeys = numericSlots.map((slot) => slot.propertyName);
			const parts = config && numericKeys.length > 1 && numericKeys.every((key) => DECIMAL_PARTS.some((part) => part === key));
			const prefixed = config && numericKeys.length > 1 && !parts;
			const spelling = parts || numericKeys.length === 0 || config || contentSlot === undefined ? undefined : numberSpelling(node, contentSlot);
			const spelled =
				spelling === undefined || spelling.slots.every((slot) => numericSlots.includes(slot)) ? spelling : { shape: spelling.shape.base === 'float' ? spelling.shape : { ...spelling.shape, prefix: '' }, pattern: slotPattern(numericSlots[0]!) };
			const numeric: PortableBuildArm['numeric'] = scalar !== undefined && !spellsValue ? [] : numericKeys.length === 0 ? undefined : parts ? Object.fromEntries(numericKeys.map((key) => [key, key])) : numericKeys;
			const scientific = parts && numericSlots.some((slot) => slot.propertyName === 'exponent' && isRequired(slot));
			const read =
				numericKeys.length === 0 || prefixed
					? { shape: wholeTextShape(kind, node), pattern: wholeTextPattern(node) }
					: parts
						? undefined
						: (spelled ?? { shape: numericSlotShape(numericSlots[0]!), pattern: slotPattern(numericSlots[0]!) });
			const readShape = scalar === 'integer' || scalar === 'bigint' ? read?.shape : undefined;
			const digits = !spellsValue || readShape === undefined || readShape.base === 'float' ? undefined : { base: readShape.base, affix: readShape.prefix };
			if (spellsValue && (scalar === 'integer' || scalar === 'bigint')) {
				if (readShape !== undefined && readsEveryInteger(read?.pattern, readShape)) totalIntegerReads.add(builtId);
				else if (!partialIntegerReads.has(builtId)) {
					partialIntegerReads.add(builtId);
					formDiagnostics.push({ code: 'portable-integer-partial', path: entry.vocab, kinds: [kind] });
				}
			}
			const valued = completed.find(({ slot }) => slot.name === VALUE)?.slot;
			const building = completed.filter((fill) => fill.slot !== valued && fill.readOnly !== true);
			const unbuilt = unbuiltFills(building, required);
			const armFills = building.filter((fill) => !unbuilt.has(fill));
			const armSlots = armFills.map((fill) => fill.slot);
			const slotKinds = new Map<string, ReadonlySet<number>>();
			for (const { slot, seats } of [...armFills, ...completed.filter((fill) => fill.slot === valued)])
				slotKinds.set(slot.name, new Set([...(slotKinds.get(slot.name) ?? []), ...valueIds(seats)]));
			const readOnly = completed.flatMap((fill) => (fill.readOnly === true || unbuilt.has(fill) ? [fill.slot] : []));
			const lexed =
				valued === undefined && contentSlot !== undefined && storageNodeOf(node) instanceof AssembledLexedPattern && armSlots.length === 0 && shape === undefined && builder !== undefined && builders.get(builder) === 'direct'
					? { name: VALUE, steps: [{ key: contentSlot.propertyName }], multiple: false, list: false, seats: [{ at: [builtId, contentSlot.propertyName] as const, kinds: [], text: true as const }] }
					: undefined;
			const content: PortableSlotRoute | undefined = valued ?? lexed;
			const heldAt = (route: PortableSlotRoute, step: number): readonly number[] => {
				const at = completed.find((fill) => fill.slot === route)?.site.path[step];
				const slot = at === undefined ? undefined : slotOf(at.owner, at.slot);
				return slot === undefined ? [] : sortedIds(admitted(slot).flatMap((held) => typeOf(storageName(held)) ?? []));
			};
			const unread = unreadListItems(completed.map((fill) => fill.slot), heldAt);
			if (unread !== undefined)
				throw new Error(`portable build: ${kind}'s ${unread.route.name} reads only some of the items its step ${unread.route.steps[unread.step]!.key} holds, and no other route of ${entry.vocab} reads the rest; route the other items, or read their holder whole`);
			const owners = formsOf(armFills, required);
			const anchoring = anchoredIn([...armSlots, ...readOnly]);
			const anchoredSlots = armSlots.map(anchoring);
			const splitting = splitIn(anchoredSlots, owners, entry.vocab, declares);
			const unfilled = mount === undefined && directBuilderUnfilled(builder === undefined ? undefined : builders.get(builder), { slots: armSlots, presets: deepest, modifiers: flagSteps, scalar, content }, storageNodeOf(node).slots.some(isRequired));
			for (const [i, a] of owners.entries())
				for (const b of owners.slice(i + 1)) {
					const shape = undecidedShape(armSlots, a, b, flagSteps);
					if (shape !== undefined) formDiagnostics.push({ code: 'portable-owner-undecided', path: entry.vocab, kinds: [kind], slots: shape });
				}
			return [
				{
					kind,
					entry,
					slotKinds,
					required,
					standing,
					tested: new Set([...tested].filter((name) => survivors.some((fill) => fill.name === name))),
					spelled: spelledMembers,
					...(routedTexts[0] === undefined ? {} : { picked: routedTexts[0].pick }),
					builds,
					chosen: deepest.some((preset) => !claimedPresets.has(preset)),
					text: fixedText.get(kind) ?? claimedText,
					value: declaredValues.get(kind),
					scalar,
					complete: shape?.complete ?? true,
					arm: {
						kind: builtId,
						...(builder === undefined || unfilled ? {} : { builder }),
						...(mount === undefined ? {} : { mounted: mount.mounted }),
						...(unfilled ? { seated: node.factoryShape } : seated === undefined ? {} : { seated }),
						...(numeric === undefined ? {} : { numeric }),
						...(entry.claim.exact === undefined ? {} : { exact: entry.claim.exact }),
						...(scientific ? { scientific } : {}),
						...(scalar === undefined && content !== undefined && contentSlot !== undefined && numericSlotShape(contentSlot) !== undefined ? { numberTaken: true as const } : {}),
						...(digits === undefined ? {} : { digits }),
						...(literals.has(kind) ? { literal: declaredValues.has(kind) ? { value: declaredValues.get(kind)! } : {} } : {}),
						...(claimedText === undefined ? {} : { text: claimedText }),
						slots: anchoredSlots.map(splitting),
						...(readOnly.length === 0 ? {} : { readOnly: readOnly.map(anchoring) }),
						...(owners.length > 1 ? { owners } : {}),
						presets: [...deepest, ...(config && mount === undefined ? omittedPresets(node, [...anchoredSlots, ...deepest, ...Object.values(flagSteps).flatMap((step) => step.presets ?? [])]) : [])],
						modifiers: flagSteps,
						...(entry.template === undefined || entry.claim.modifier !== undefined ? {} : { template: portableTemplate(entry.template) }),
						...(readTexts === undefined ? {} : { readTexts }),
						...(spelledFacts.length === 0 ? {} : { facts: spelledFacts }),
						...soleOf(entry, armSlots),
						...(content === undefined ? {} : { content })
					}
				}
			];
		});
		if (mounts.length < 2) return arms;
		if (shape !== undefined) throw emitShapeFailure({ code: 'portable-vocabulary-mismatch', message: `${kind} is mounted at ${mounts.length} holders, so no one mount spells its number` });
		return mounts.flatMap(({ builder, mounted, site }) => arms.map((arm): Arm => ({ ...arm, site, arm: { ...arm.arm, builder, mounted } })));
	};

	const omittedPresets = (node: AssembledNode, filled: readonly { readonly steps: readonly PortableSlotStep[] }[]): readonly PortablePreset[] => {
		const storage = storageNodeOf(node);
		if (!(storage instanceof AbstractAssembledCompound) || storage.argumentOptional(nodeMap)) return [];
		const keys = new Set(filled.map(({ steps }) => steps[0]?.key));
		return storage.configSlots.flatMap((slot) => {
			if (keys.has(slot.propertyName) || !isRequired(slot) || holdsFixedText(slot) || !slotFilledWhenOmitted(slot, nodeMap)) return [];
			const builder = admitted(slot).map(builderOf)[0];
			return builder === undefined ? [] : [{ steps: [{ key: slot.propertyName }], builder }];
		});
	};
	const claimedTextOf = (kind: string, path: string, claimed: readonly { readonly preset: PortablePreset }[], presets: readonly PortablePreset[]): string => {
		const node = nodeMap.nodes.get(kind);
		const [only, ...others] = presets;
		const testsItself = others.length === 0 && only?.steps.length === 0;
		const whole = testsItself || (node !== undefined && others.length === 0 && only?.steps.length === 1 && claimed.some(({ preset }) => preset === only) && storageNodeOf(node).slots.length === 1 && addsNoText(kind, nodeMap));
		if (!whole || only?.text === undefined)
			throw emitShapeFailure({ code: 'portable-vocabulary-mismatch', message: `${kind} as ${path}: the path reads as text, and the claim doesn't say which text the node has` });
		return only.text;
	};
	const refuseList = (flag: string, path: string): never => {
		throw emitShapeFailure({ code: 'portable-vocabulary-mismatch', message: `${path}'s ${flag} is the trailing separator of a list no step reaches` });
	};
	const soleOf = (entry: ReadEntry, slots: readonly PortableSlotRoute[]): { readonly sole?: PortableBuildArm['sole'] } => {
		if (entry.separated !== true) return {};
		const listed = [...new Set(slots.filter((slot) => slot.list === true).map((slot) => slot.name))];
		if (listed.length !== 1) throw emitShapeFailure({ code: 'portable-vocabulary-mismatch', message: `${entry.kind} as ${entry.vocab} is read by its own separator, so it builds one list slot; it has ${listed.length}` });
		return { sole: { slot: listed[0]!, delimiter: Delimiter.Trailing } };
	};
	const byPath = new Map<string, Arm[]>();
	const builtSlotNames = (arm: Arm): string => [...new Set(builtSlots(arm.arm).map((slot) => slot.name))].sort().join(' ');
	const testsText = ({ entry }: Arm): boolean => entry.claim.predicates.some(({ operator }) => operator === 'eq');
	const joinedArm = (a: Arm, b: Arm): Arm => {
		const [built, other] = testsText(a) && !testsText(b) ? [b, a] : [a, b];
		const presets = built.arm.presets.map((preset): PortablePreset => {
			const among = preset.kind === undefined ? [] : [...(preset.amongKinds ?? []), ...other.arm.presets.flatMap((read) => kindsAt(read, preset.steps))].filter((kind) => kind !== preset.kind);
			return among.length === 0 ? preset : { ...preset, amongKinds: sortedIds(among) };
		});
		return { ...built, arm: { ...built.arm, presets }, picked: widenedPick(a.picked, b.picked) };
	};
	const buildsAlike = (a: Arm, b: Arm): boolean =>
		builtSlotNames(a) === builtSlotNames(b) &&
		((a.picked === undefined && b.picked === undefined) ||
			((a.picked === undefined || b.picked === undefined || a.picked.slot === b.picked.slot) && JSON.stringify(a.arm.presets) === JSON.stringify(b.arm.presets)));
	for (const [kind, entries] of routes.readEntries) {
		const node = modelNode(model, kind);
		if (node === undefined || node.modelType === 'supertype' || typeOf(kind) === undefined) continue;
		for (const entry of entries) {
			const arms = byPath.get(entry.vocab) ?? byPath.set(entry.vocab, []).get(entry.vocab)!;
			const held = arms.length;
			const noted = formDiagnostics.length;
			const fresh = armsOf(kind, entry).filter((arm) => {
				const alike = arms.slice(0, held).flatMap((other, at) => (other.kind === kind && buildsAlike(other, arm) ? [at] : []));
				for (const at of alike) arms[at] = joinedArm(arms[at]!, arm);
				return alike.length === 0;
			});
			if (fresh.length === 0) formDiagnostics.length = noted;
			arms.push(...fresh);
		}
	}
	for (const [path, arms] of byPath) {
		const built = new Set(arms.map((arm) => arm.kind));
		byPath.set(path, arms.filter(({ entry }) => entry.splitCopy === undefined || !built.has(entry.splitCopy)));
	}
	for (const [path, arms] of byPath) {
		const pickable = arms.filter((arm) => !flagOnly.has(storageName(arm.kind)));
		if (pickable.length > 0 && pickable.length < arms.length) byPath.set(path, pickable);
	}
	const inheriting = new Map<string, Set<string>>();
	for (const [kind, entries] of routes.readEntries) {
		if (modelNode(model, kind)?.modelType === 'supertype' || typeOf(kind) === undefined) continue;
		for (const entry of entries) if (entry.claimed !== kind) (inheriting.get(entry.vocab) ?? inheriting.set(entry.vocab, new Set()).get(entry.vocab)!).add(kind);
	}
	const refinedBy = (path: string, kind: string): boolean =>
		[...byPath].some(([other, arms]) => other !== path && portablePathHasFacts(path, other) && arms.some((arm) => arm.kind === kind));
	const ownRefinement = (path: string, kind: string): boolean =>
		(routes.readEntries.get(kind) ?? []).some((entry) => entry.claimed === kind && entry.refines.includes(path));
	for (const [path, arms] of byPath) {
		const built = new Set(arms.map((arm) => arm.kind));
		const left = [...(inheriting.get(path) ?? [])].filter((kind) => !built.has(kind) && refinedBy(path, kind));
		const slotKey = (names: readonly string[]): string => [...new Set(names)].sort().join(',');
		const armSlots = new Set(arms.map((arm) => slotKey(arm.arm.slots.map((slot) => slot.name))));
		const alike = (kind: string): boolean =>
			(routes.readEntries.get(kind) ?? []).some((entry) => entry.vocab === path && armSlots.has(slotKey(entryRoutes(entry).flatMap((route) => (route.modifier === true ? [] : [route.name])))));
		if (arms.length > 0 && arms.every((arm) => ownRefinement(path, arm.kind)) && left.some(alike)) byPath.set(path, []);
	}
	const seatedAt = (slot: PortableSlotRoute): string[] =>
		slot.seats.flatMap((seat) => [...seat.kinds.map((kind) => `${seat.at[0]} ${seat.at[1]} ${kind}`), ...(seat.within ?? []).flatMap((container) => (container.slots ?? []).flatMap(seatedAt))]);
	const seated = new Set([...byPath.values()].flatMap((arms) => arms.flatMap(({ arm }) => arm.slots.flatMap(seatedAt))));
	for (const [path, arms] of byPath) byPath.set(path, arms.filter(({ site, arm }) => site === undefined || seated.has(`${site[0]} ${site[1]} ${arm.kind}`)));
	for (const [path, arms] of byPath) {
		const routesOf = (arm: Arm, name: string): readonly PortableSlotRoute[] => builtSlots(arm.arm).filter((slot) => slot.name === name);
		const toldByRequired = (arm: Arm, other: Arm): boolean => [...other.required].some((name) => !arm.required.has(name) && !routesOf(arm, name).some((slot) => slot.list === true));
		const tells = (arm: Arm, name: string): boolean =>
			arms.some((other) => other.text === undefined && routesOf(other, name).length === 0 && !(routesOf(arm, name).some((slot) => slot.emptyContainer === true) && toldByRequired(arm, other)));
		byPath.set(path, arms.map((arm) => ({ ...arm, required: new Set([...arm.required, ...[...arm.standing].filter((name) => tells(arm, name))]) })));
	}
	const armed = new Set([...byPath.values()].flatMap((arms) => arms.map((arm) => arm.kind)));
	const armlessDiagnostics = [...routes.readEntries]
		.filter(([kind]) => {
			const node = modelNode(model, kind);
			return node !== undefined && node.modelType !== 'supertype' && typeOf(kind) !== undefined && !armed.has(kind) && flagContent(kind) === undefined;
		})
		.map(
			([kind, entries]): PickDiagnostic => ({
				code: 'portable-kind-armless',
				path: [...new Set(entries.map((entry) => entry.vocab))].sort((a, b) => a.length - b.length || compareOrdinal(a, b))[0]!,
				kinds: [kind],
				holder: kind,
				slots: [...(unfilledBy.get(kind) ?? [])].sort()
			})
		);

	const steplessDiagnostics = new Map<string, PickDiagnostic>();
	for (const [path, arms] of byPath)
		for (const { kind, arm } of arms)
			for (const preset of [...arm.presets, ...Object.values(arm.modifiers).flatMap((flag) => [...flag.presets, ...(flag.unset ?? [])])])
				if (preset.steps.length === 0)
					steplessDiagnostics.set(`${path} ${kind}`, { code: 'portable-preset-stepless', path, kinds: [kind], holder: kind, ...(preset.text === undefined ? {} : { text: preset.text }) });

	const diagnostics: PickDiagnostic[] = [...formDiagnostics, ...tokenDiagnostics.values(), ...presenceDiagnostics.values(), ...armlessDiagnostics, ...steplessDiagnostics.values()];
	const distinctSites = (sites: readonly (readonly [number, string])[]): readonly (readonly [number, string])[] => [...new Map(sites.map((site) => [site.join(' '), site])).values()];
	const storageOf = (arm: Arm): string => storageName(arm.kind);
	const variantOf = (arm: Arm): string => {
		const envelopes = arm.site !== undefined ? [] : [...new Set(holderSlots.filter(({ kinds }) => kinds.has(arm.builds)).map(({ holder }) => holder))];
		const [envelope] = envelopes;
		return envelopes.length === 1 && variantChain(envelope!.kind).length > 0 && forwardedTargetKind(envelope!, nodeMap) === arm.builds ? envelope!.kind : storageOf(arm);
	};
	const isLeaf = (arm: Arm): boolean => textLeaf(arm.kind);
	type Part = readonly [test: PortablePickTest | undefined, arms: readonly Arm[]];
	let holders = new Map<Arm, (readonly [number, string])[]>();
	const variantChain = (kind: string): string[] => {
		const parent = nodeOf(kind)?.variantOf;
		return parent === undefined || nodeMap.nodes.get(parent) === undefined ? [] : [parent, ...variantChain(parent)];
	};
	const defaultOf = (node: AssembledNode | undefined): string | undefined => {
		const storage = node === undefined ? undefined : storageNodeOf(node);
		const chosen = storage instanceof AssembledSupertype ? (storage.optionDefaultSubtype ?? storage.defaultVariantSubtype) : undefined;
		if (chosen === undefined) return undefined;
		const kind = storageKindOfValue(chosen);
		const next = nodeMap.nodes.get(kind);
		return next !== undefined && storageNodeOf(next) instanceof AssembledSupertype ? defaultOf(next) : kind;
	};
	const grammarDefault = (kinds: readonly string[]): { readonly supertype: AssembledNode; readonly kind: string } | undefined => {
		const chains = kinds.map(variantChain);
		const common = chains[0]?.find((kind) => chains.every((other) => other.includes(kind)));
		const supertype = common === undefined ? undefined : nodeMap.nodes.get(common);
		const kind = defaultOf(supertype);
		return supertype === undefined || kind === undefined || !kinds.includes(kind) ? undefined : { supertype, kind };
	};
	const literalSplit =
		(literal: (arm: Arm) => PortablePickTest | undefined) =>
		(group: readonly Arm[]): readonly Part[] | undefined => {
			const fixed = group.flatMap((arm) => {
				const test = literal(arm);
				return test === undefined ? [] : [[arm, test] as const];
			});
			if (fixed.length === 0 || new Set(fixed.map(([, test]) => JSON.stringify(test))).size < fixed.length) return undefined;
			const rest = group.filter((arm) => literal(arm) === undefined);
			return [...fixed.map(([arm, test]): Part => [test, [arm]]), ...(rest.length === 0 ? [] : [[undefined, rest] as Part])];
		};
	const placedAround = new Map<string, Set<string>>();
	for (const { kinds, slots = [] } of routes.containers.values())
		for (const kind of concreteKinds(model, kinds).map(storageName))
			for (const { name } of slots) (placedAround.get(kind) ?? placedAround.set(kind, new Set()).get(kind)!).add(name);
	const listSlotsOf = (arm: Arm): readonly string[] => arm.arm.slots.filter((slot) => slot.list ?? slot.multiple).map((slot) => slot.name);
	const splitters: readonly ((group: readonly Arm[]) => readonly Part[] | undefined)[] = [
		literalSplit((arm) => arm.picked),
		literalSplit((arm) => (arm.value === undefined ? undefined : { literal: arm.value })),
		literalSplit((arm) => (arm.text === undefined ? undefined : { text: arm.text })),
		(group) => {
			const scalars = [...new Set(group.flatMap((arm) => arm.scalar ?? []))];
			if (scalars.length === 0 || (scalars.length === 1 && group.every((arm) => arm.scalar !== undefined))) return undefined;
			const rest = group.filter((arm) => arm.scalar === undefined);
			return [...scalars.map((scalar): Part => [undefined, group.filter((arm) => arm.scalar === scalar)]), ...(rest.length === 0 ? [] : [[undefined, rest] as Part])];
		},
		(group) => {
			const implied = (arm: Arm, flag: string): boolean | undefined => {
				const plan = flagPlans.get(arm.kind)?.get(flag) ?? flagPlans.get(storageOf(arm))?.get(flag);
				return plan === undefined ? false : alwaysHolds(plan) ? true : undefined;
			};
			const flags = [...new Set(group.flatMap((arm) => [...(flagPlans.get(arm.kind) ?? flagPlans.get(storageOf(arm)) ?? new Map()).keys()]))].sort();
			const flag = flags.find((f) => group.every((arm) => implied(arm, f) !== undefined) && new Set(group.map((arm) => implied(arm, f))).size > 1);
			if (flag === undefined) return undefined;
			return [true, false].map((set): Part => [{ modifier: flag, set }, group.filter((arm) => implied(arm, flag) === set)]);
		},
		(group) => {
			const found = grammarDefault(group.map(variantOf));
			if (found === undefined) return undefined;
			const ordered = [...group].sort((a, b) => Number(variantOf(b) === found.kind) - Number(variantOf(a) === found.kind));
			return ordered.map((arm): Part => [{ variant: found.supertype.kind, value: arm.arm.kind, ...(variantOf(arm) === found.kind ? { default: true as const } : {}) }, [arm]]);
		},
		(group) => {
			const spelling = group.filter((arm) => arm.spelled.length > 0);
			if (spelling.length > 0 && spelling.length < group.length) return [[undefined, spelling], [undefined, group.filter((arm) => arm.spelled.length === 0)]];
			const textsOf = (name: string): readonly (string | undefined)[] => group.map((arm) => arm.spelled.find((test) => test.spelled === name)?.value);
			const texts = group[0]!.spelled.map((test) => textsOf(test.spelled)).find((each) => !each.includes(undefined) && new Set(each).size > 1);
			return texts === undefined ? undefined : [...new Set(texts)].map((text): Part => [undefined, group.filter((_, i) => texts[i] === text)]);
		},
		(group) => {
			const names = (arm: Arm): string[] => builtSlots(arm.arm).map((m) => m.name).sort();
			const parts = new Map<string, Arm[]>();
			for (const arm of group) (parts.get(names(arm).join(',')) ?? parts.set(names(arm).join(','), []).get(names(arm).join(','))!).push(arm);
			if (parts.size < 2) return undefined;
			const required = (arms: readonly Arm[]): string[] => [...arms[0]!.required].filter((name) => arms.every((arm) => arm.required.has(name))).sort();
			const sets = [...parts.values()].map((arms) => ({ own: names(arms[0]!), needs: required(arms), arms }));
			const passesBoth = (x: (typeof sets)[number], y: (typeof sets)[number]): boolean => {
				const shared = x.own.filter((name) => y.own.includes(name));
				return shared.length > 0 && x.needs.every((name) => shared.includes(name)) && y.needs.every((name) => shared.includes(name));
			};
			const components: (typeof sets)[] = [];
			for (const set of sets) {
				const joined = components.filter((component) => component.some((other) => passesBoth(set, other)));
				const merged = [...joined.flat(), set];
				for (const component of joined) components.splice(components.indexOf(component), 1);
				components.push(merged);
			}
			if (components.length < 2) return undefined;
			const ownOf = (component: (typeof sets)[number][]): string[] => [...new Set(component.flatMap((set) => set.own))].sort();
			return components
				.sort((x, y) => ownOf(x).length - ownOf(y).length)
				.map((component): Part => {
					const needs = component.map((set) => set.needs).reduce((x, y) => x.filter((name) => y.includes(name)));
					return [{ absent: [], required: needs }, component.flatMap((set) => set.arms)];
				});
		},
		(group) => {
			const subset = (a: ReadonlySet<number>, b: ReadonlySet<number>): boolean => [...a].every((id) => b.has(id));
			const has = (arm: Arm, name: string): boolean => builtSlots(arm.arm).some((m) => m.name === name);
			const partsBy = (name: string): Arm[][] | undefined => {
				const holding = group.filter((arm) => has(arm, name));
				if (holding.some((arm) => (arm.slotKinds.get(name)?.size ?? 0) === 0)) return undefined;
				const parts = new Map<string, Arm[]>();
				for (const arm of holding) {
					const key = sortedIds(arm.slotKinds.get(name)!).join(',');
					(parts.get(key) ?? parts.set(key, []).get(key)!).push(arm);
				}
				if (parts.size < 2) return undefined;
				const sets = [...parts.values()].map((arms) => arms[0]!.slotKinds.get(name)!);
				const nested = sets.every((x, i) => sets.every((y, j) => i === j || disjoint([x, y]) || subset(x, y) || subset(y, x)));
				return nested ? [...parts.values()].sort((x, y) => x[0]!.slotKinds.get(name)!.size - y[0]!.slotKinds.get(name)!.size) : undefined;
			};
			const slot = [...new Set(group.flatMap((arm) => builtSlots(arm.arm).map((m) => m.name)))].find((name) => partsBy(name) !== undefined);
			if (slot === undefined) return undefined;
			const without = group.filter((arm) => !has(arm, slot));
			return [...partsBy(slot)!.map((arms): Part => [{ slot, kinds: sortedIds(arms[0]!.slotKinds.get(slot)!) }, arms]), ...(without.length === 0 ? [] : [[undefined, without] as Part])];
		},
		(group) => {
			if (!group.every((arm) => arm.scalar !== undefined)) return undefined;
			const complete = group.filter((arm) => arm.complete);
			if (complete.length !== 1 || complete.length === group.length) return undefined;
			return [complete[0]!, ...group.filter((arm) => !arm.complete)].map((arm): Part => [undefined, [arm]]);
		},
		(group) => {
			const names = (arm: Arm): readonly string[] => builtSlots(arm.arm).map((m) => m.name);
			const own = group.map((arm) => names(arm).filter((name) => !group.every((other) => names(other).includes(name))));
			const alone = (name: string, i: number): boolean => own.every((other, j) => i === j || !other.includes(name));
			if (!own.every((extra, i) => extra.length === 1 && listSlotsOf(group[i]!).includes(extra[0]!) && alone(extra[0]!, i))) return undefined;
			return group.map((arm, i): Part => [{ absent: [], required: own[i]! }, [arm]]);
		}
	];
	const narrowestFirst = (group: readonly Arm[]): readonly Part[] | undefined => {
		const names = (arm: Arm): ReadonlySet<string> => new Set(builtSlots(arm.arm).map((slot) => slot.name));
		const narrower = (arm: Arm, other: Arm): boolean => arm.required.size > other.required.size && [...other.required].every((name) => arm.required.has(name)) && [...names(arm)].every((name) => names(other).has(name));
		const narrowest = group.find((arm) => group.every((other) => other === arm || narrower(arm, other)));
		if (narrowest === undefined) return undefined;
		return [
			[{ absent: [], required: [...narrowest.required].sort() }, [narrowest]],
			[undefined, group.filter((arm) => arm !== narrowest)]
		];
	};
	const foldOf = (arm: Arm): string | undefined => nodeOf(arm.kind)?.foldedInto?.kind;
	const oneFoldAlike = (group: readonly Arm[]): boolean => group.every((arm) => foldOf(arm) !== undefined && foldOf(arm) === foldOf(group[0]!) && builtSlotNames(arm) === builtSlotNames(group[0]!));
	const comparable = (arm: Arm, value: unknown): string =>
		JSON.stringify(value ?? null, (key, held: unknown) =>
			key === 'at' && Array.isArray(held) && held[0] === arm.arm.kind ? ['self', held[1]] : key === 'wordSite' && typeof held === 'number' ? wordSites[held]!.words : held
		);
	const within = (inner: readonly number[] | undefined, outer: readonly number[] | undefined): boolean => (inner ?? []).every((id) => (outer ?? []).includes(id));
	const seatTakes = (kept: Arm, held: PortableSeat, arm: Arm, seat: PortableSeat): boolean => {
		const { kinds, refined, ...rest } = seat;
		const { kinds: keptKinds, refined: keptRefined, ...keptRest } = held;
		return comparable(arm, rest) === comparable(kept, keptRest) && within(kinds, keptKinds) && within(refined, keptRefined);
	};
	const routeTakes = (kept: Arm, held: PortableSlotRoute, arm: Arm, route: PortableSlotRoute): boolean => {
		const { seats, ...rest } = route;
		const { seats: keptSeats, ...keptRest } = held;
		return comparable(arm, rest) === comparable(kept, keptRest) && seats.every((seat) => keptSeats.some((each) => seatTakes(kept, each, arm, seat)));
	};
	const takesEvery = (kept: Arm, arm: Arm): boolean => {
		const { presets, modifiers, template, readTexts, content, sole } = arm.arm;
		const same = comparable(arm, { presets, modifiers, template, readTexts, content, sole }) === comparable(kept, { presets: kept.arm.presets, modifiers: kept.arm.modifiers, template: kept.arm.template, readTexts: kept.arm.readTexts, content: kept.arm.content, sole: kept.arm.sole });
		return same && [...kept.required].every((name) => arm.required.has(name)) && arm.arm.slots.every((route) => kept.arm.slots.some((held) => routeTakes(kept, held, arm, route)));
	};
	const paths: Record<string, PortableBuildPath> = {};
	const optionsOf = (kind: string): { readonly options?: readonly string[] } => {
		const options = (modelNode(model, kind)?.slots ?? []).flatMap((slot) => (slot.registered === true ? [slot.propertyName] : []));
		return options.length === 0 ? {} : { options };
	};
	const presetCarried = new Set<ReadEntry>();
	const decided = new Map<string, Record<ScalarKey, string | undefined>>();
	const builderShapes = { builders: Object.fromEntries(builders) };
	for (const [path, arms] of [...byPath].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
		const tests = new Map<Arm, PortablePickTest[]>(arms.map((arm) => [arm, []]));
		holders = new Map();
		const sites = new Set(arms.flatMap(({ site }) => (site === undefined ? [] : [`${site[0]} ${site[1]}`])));
		const unmountedSeats = (arm: Arm, holderId: number): readonly (readonly [number, string])[] => {
			const holderKind = holderSlots.find(({ holder }) => holder.kindId === holderId)?.holder.kind;
			return holderSlots.flatMap(({ holder, slot, kinds }) => {
				const at = `${holder.kindId} ${slot.propertyName}`;
				return holderKind !== undefined && nodeMap.irSurface.splicedEnvelopes.get(slot) === holderKind && kinds.has(arm.builds) && !sites.has(at) && seated.has(`${at} ${arm.arm.kind}`) ? [[holder.kindId!, slot.propertyName] as const] : [];
			});
		};
		const admittedAt = (arm: Arm): readonly (readonly [number, string])[] =>
			arm.site === undefined
				? distinctSites(holderSlots.flatMap(({ holder, slot, kinds }) => (kinds.has(arm.builds) ? [[holder.kindId!, slot.propertyName] as const] : [])))
				: arm.arm.mounted?.call === 'child'
					? [arm.site, ...unmountedSeats(arm, arm.arm.mounted.holder)]
					: [arm.site];
		const admits = (arm: Arm, holder: number, key: string): boolean => admittedAt(arm).some(([h, k]) => h === holder && k === key);
		const meet = (group: readonly Arm[]): boolean => group.every((arm) => admittedAt(arm).length === 0) || admittedAt(group[0]!).some(([holder, key]) => group.every((arm) => admits(arm, holder, key)));
		const union = new Set(arms.flatMap((arm) => admittedAt(arm).map(([holder, key]) => `${holder} ${key}`)));
		for (const arm of arms) {
			const own = admittedAt(arm);
			if (own.length > 0 && own.length < union.size) holders.set(arm, [...own]);
		}
		const unpicked = new Set<Arm>();
		const dropped = new Set<Arm>();
		const testWith = (arm: Arm, test: PortablePickTest): void => {
			const own = tests.get(arm)!;
			if (!own.some((held) => JSON.stringify(held) === JSON.stringify(test))) own.push(test);
		};
		const orderedAs = (order: readonly Arm[], decided: readonly Arm[]): readonly Arm[] => {
			const next = decided.values();
			return order.map((arm) => (decided.includes(arm) ? next.next().value! : arm));
		};
		const decide = (group: readonly Arm[]): readonly Arm[] => {
			if (group.length < 2) return group;
			for (const split of meet(group) ? [...splitters, narrowestFirst] : splitters) {
				const parts = split(group);
				if (parts === undefined) continue;
				return parts.flatMap(([test, part]) => {
					if (test !== undefined) for (const arm of part) testWith(arm, test);
					return decide(part);
				});
			}
			const unadmitted = group.filter((arm) => admittedAt(arm).length === 0 && group.some((kept) => admittedAt(kept).length > 0 && !holders.has(kept) && takesEvery(kept, arm)));
			if (unadmitted.length > 0 && oneFoldAlike(group)) {
				for (const arm of unadmitted) dropped.add(arm);
				return decide(group.filter((arm) => !dropped.has(arm)));
			}
			for (const arm of group) unpicked.add(arm);
			let order = group;
			const leaves = group.every(isLeaf);
			for (const { holder, slot, kinds } of holderSlots) {
				const hit = group.filter((arm) => (arm.site === undefined ? kinds.has(arm.builds) : admits(arm, holder.kindId!, slot.propertyName)));
				if (hit.length === 1 && !holders.has(hit[0]!)) holders.set(hit[0]!, []);
				if (hit.length === 1 && !holders.get(hit[0]!)!.some(([h, k]) => h === holder.kindId && k === slot.propertyName)) holders.get(hit[0]!)!.push([holder.kindId!, slot.propertyName]);
				else if (hit.length > 1 && hit.length < group.length) order = orderedAs(order, decide(hit));
				else if (hit.length > 1 && !leaves) diagnostics.push({ code: 'portable-pick-undecided', path, kinds: hit.map((arm) => arm.kind), holder: holder.kind, slot: slot.name });
			}
			if (!leaves && group.every((arm) => admittedAt(arm).length === 0)) diagnostics.push({ code: 'portable-pick-undecided', path, kinds: group.map((arm) => arm.kind) });
			return order;
		};
		const takesValue = (arm: Arm): boolean => textBuilt(builderShapes, arm.arm) || arm.scalar !== undefined || arm.value !== undefined;
		const slotNames = (arm: Arm): readonly string[] => [...builtSlots(arm.arm).map((slot) => slot.name), ...arm.spelled.map((test) => test.spelled), ...(takesValue(arm) ? [VALUE] : [])];
		const stated = new Set(arms.flatMap(slotNames));
		const listed = new Set(arms.flatMap(listSlotsOf));
		const missingOf = (arm: Arm): string[] => [...stated].filter((name) => !slotNames(arm).includes(name)).sort();
		const shows = (copy: Arm, arm: Arm): boolean => copy !== arm && modelNode(model, copy.kind)?.shownAs.includes(arm.kind) === true;
		const emptyLayout = (arm: Arm): string[] => (arm.text === undefined && (arm.entry.empty === true || arms.some((other) => shows(arm, other))) ? missingOf(arm).filter((name) => listed.has(name)) : []);
		const emptyOf = (arm: Arm): string[] => [...new Set([...emptyLayout(arm), ...(arm.entry.emptySlots ?? [])])].sort();
		const decidedOrder = decide(arms);
		for (const arm of decidedOrder) {
			const chosen = tests.get(arm)!.find((test) => 'variant' in test && test.default === true);
			if (chosen === undefined || !('variant' in chosen)) continue;
			const beside = decidedOrder.filter((other) => other !== arm && meet([arm, other]) && tests.get(other)!.some((test) => 'variant' in test && test.variant === chosen.variant));
			for (const [slot, routes] of Map.groupBy(arm.arm.slots, ({ name }) => name)) {
				const kinds = new Set(routes.flatMap(({ seats }) => seats.flatMap((seat) => seat.kinds)));
				if (beside.some((other) => [...(other.slotKinds.get(slot) ?? [])].some((id) => !kinds.has(id)))) testWith(arm, { slot, kinds: sortedIds(kinds) });
			}
		}
		const live = arms.filter((arm) => !dropped.has(arm));
		const ownKinds = new Set(live.map((arm) => arm.arm.kind));
		const standsAlone = (arm: Arm): boolean => admittedAt(arm).some(([holder]) => !ownKinds.has(holder));
		const shared = live.filter((arm) => arm.site === undefined && arm.spelled.length === 0 && admittedAt(arm).length > 1 && standsAlone(arm));
		const covers = shared.filter((arm) => shared.every((other) => slotNames(other).every((name) => slotNames(arm).includes(name))));
		const covering = covers.length === 1 ? covers : covers.filter((arm) => !covers.some((other) => modelNode(model, arm.kind)?.aliasStorage === other.kind));
		const onlyWordsBeside = live.every((arm) => arm === covering[0] || arm.text !== undefined);
		const shown = live.find((arm) => live.some((other) => shows(other, arm)) && live.every((other) => other === arm || other.text !== undefined || shows(other, arm)));
		const byDefault = live.find((arm) => isDefault(arm.entry.claim) && arm.kind === arm.entry.claim.kind);
		const rooted = byDefault ?? (covering.length === 1 && (unpicked.has(covering[0]!) || onlyWordsBeside) ? covering[0] : shown);
		if (rooted !== undefined && live.every((arm) => holders.has(arm))) {
			holders.delete(rooted);
			unpicked.clear();
		}
		const beforeLast = [...unpicked].filter((arm) => holderSlots.some(({ kinds, last }) => !last && kinds.has(arm.builds)));
		if (beforeLast.length === 1 && unpicked.size > 1) {
			holders.delete(beforeLast[0]!);
			unpicked.clear();
		}
		const flagTestsOf = (arm: Arm): ReadonlyMap<string, boolean> => new Map(tests.get(arm)!.flatMap((test) => ('modifier' in test ? [[test.modifier, test.set] as const] : [])));
		const kindTestsOf = (arm: Arm): ReadonlyMap<string, ReadonlySet<number>> => new Map(tests.get(arm)!.flatMap((test) => ('kinds' in test && arm.required.has(test.slot) ? [[test.slot, new Set(test.kinds)] as const] : [])));
		const statedApart = (arm: Arm, other: Arm): boolean =>
			[...flagTestsOf(arm)].some(([flag, set]) => flagTestsOf(other).get(flag) === !set) || [...kindTestsOf(arm)].some(([slot, kinds]) => disjoint([kinds, kindTestsOf(other).get(slot) ?? kinds]));
		const toldByContent = live.every((arm, i) => live.slice(i + 1).every((other) => statedApart(arm, other)));
		if (unpicked.size === 0 && toldByContent && live.every((arm) => arm.site === undefined)) holders.clear();
		const structured = live.filter((arm) => arm.site === undefined && arm.text === undefined);
		const lacksRequired = (arm: Arm, other: Arm): boolean => missingOf(arm).some((name) => other.required.has(name));
		const toldBySlots = structured.every((arm, i) => structured.slice(i + 1).every((other) => lacksRequired(arm, other) || lacksRequired(other, arm)));
		if (unpicked.size === 0 && toldBySlots && structured.some((arm) => admittedAt(arm).length === union.size)) for (const arm of structured) holders.delete(arm);
		const ordered = [...decidedOrder.filter((arm) => emptyOf(arm).length > 0), ...decidedOrder.filter((arm) => emptyOf(arm).length === 0)].sort((a, b) => Number(textBuilt(builderShapes, a.arm)) - Number(textBuilt(builderShapes, b.arm)));
		const setsModifier = (arm: Arm): boolean => [...flagTestsOf(arm).values()].includes(true);
		const scalarArms = new Map<Arm, ArmScalar>();
		for (const scalar of ARM_SCALARS) {
			const pool = ordered.filter((arm) => arm.scalar === scalar && arm.required.size === 0 && !setsModifier(arm) && !(Array.isArray(arm.arm.numeric) && arm.arm.numeric.length === 0));
			if (pool.length === 0) continue;
			const complete = pool.filter((arm) => arm.complete);
			const able = complete.length === 0 ? pool : complete;
			const fallback = able.length === 1 ? undefined : grammarDefault(able.map(storageOf))?.kind;
			const chosen = able.length === 1 ? able[0] : able.find((arm) => storageOf(arm) === fallback);
			if (chosen === undefined) diagnostics.push({ code: 'portable-pick-undecided', path, kinds: pool.map((arm) => arm.kind) });
			else scalarArms.set(chosen, scalar);
		}
		const kindOf = (arm: Arm | undefined): string | undefined => (arm === undefined ? undefined : storageOf(arm));
		const takes = (scalar: ArmScalar): string | undefined => kindOf([...scalarArms].find(([, taken]) => taken === scalar)?.[0]);
		decided.set(path, {
			integer: takes('integer') ?? takes('bigint'),
			float: takes('float'),
			true: kindOf(live.find((arm) => arm.value === true)),
			false: kindOf(live.find((arm) => arm.value === false))
		});
		for (const arm of live) {
			if (arm.text !== undefined) continue;
			const empty = emptyOf(arm);
			const lacking = missingOf(arm).filter((name) => !empty.includes(name) && placedAround.get(storageOf(arm))?.has(name) !== true);
			const own = tests.get(arm)!;
			const presence = own.find((test): test is Extract<PortablePickTest, { readonly absent: readonly string[] }> => 'absent' in test);
			const required = [...new Set([...(presence === undefined ? [] : presence.required), ...arm.required, ...(textBuilt(builderShapes, arm.arm) || arm.scalar !== undefined ? [VALUE] : [])])].sort();
			const kept = [...own.filter((test) => test !== presence), ...arm.spelled];
			const emptied = empty.length === 0 ? kept : [...kept, { empty }];
			tests.set(arm, lacking.length === 0 && required.length === 0 ? emptied : [...emptied, { absent: lacking, required }]);
		}
		for (const arm of ordered) if (arm.chosen) presetCarried.add(arm.entry);
		const textFormOf = (arm: Arm): RoutedTextForm | undefined => {
			const routes = [...builtSlots(arm.arm), ...(arm.arm.content === undefined ? [] : [arm.arm.content])];
			const node = nodeOf(arm.kind);
			if (routes.length !== 1 || routes[0]!.steps.length !== 1 || node === undefined) return undefined;
			const slot = storageNodeOf(node).slots.find((held) => held.propertyName === routes[0]!.steps[0]!.key);
			const form = slot === undefined ? undefined : interiorTextForm(node, slot.name);
			const part = declaredParts.get(arm.kind);
			return form === undefined ? undefined : { name: routes[0]!.name, form, ...(part === undefined ? {} : { part }) };
		};
		const textForms = ordered.map((arm) => textFormOf(arm));
		const alwaysSet = (arm: Arm): PortableBuildArm['modifiers'] =>
			arm.text !== undefined || arm.value !== undefined
				? {}
				: Object.fromEntries([...(flagPlans.get(arm.kind) ?? [])].flatMap(([flag, plan]) => (alwaysHolds(plan) && !builtModifiers({ ...arm.arm, when: tests.get(arm)! }).includes(flag) ? [[flag, { presets: [] }] as const] : [])));
		paths[path] = {
			root: ordered.some((arm) => !holders.has(arm)) && [...unpicked].every((arm) => holders.has(arm)),
			arms: ordered.map(
				(arm, i): PortableBuildArm => ({
					...arm.arm,
					...(collidesWithEarlier(textForms, i) ? { carriesNode: true as const } : {}),
					...(arm.scalar === undefined ? {} : { scalar: arm.scalar }),
					modifiers: { ...arm.arm.modifiers, ...alwaysSet(arm) },
					when: tests.get(arm)!,
					...(holders.has(arm) ? { holders: holders.get(arm)! } : {}),
					...optionsOf(arm.kind)
				})
			),
			...(scalarArms.size === 0 ? {} : { builds: Object.fromEntries([...scalarArms].map(([arm, scalar]) => [scalar, arm.arm.kind])) }),
			...(ordered.some((arm) => arm.scalar !== undefined) ? { scalar: true as const } : {}),
			...(flagsOf(path).length === 0 ? {} : { modifiers: flagsOf(path) })
		};
	}
	const values = valueBuilds(paths, decided, (kinds) => grammarDefault(kinds)?.kind, headOf, namePartsOf(paths, nodeMap, typeOf), diagnostics);
	const renderOnly = (kind: string): boolean => {
		const token = storageNodeOf(nodeOf(kind));
		return token instanceof AssembledLexedPattern && token.renderOnly;
	};
	const tokens = new Map<number, readonly string[]>();
	for (const kind of nodeMap.nodes.keys()) {
		const id = typeOf(kind);
		if (id !== undefined && renderOnly(kind)) tokens.set(id, []);
	}
	for (const holder of model.values()) {
		const id = typeOf(holder.kind);
		const accessors = holder.slots.filter((slot) => concreteKinds(model, slot.kinds).some((kind) => renderOnly(kind) && !routes.readEntries.has(kind))).map((slot) => slot.propertyName);
		if (id !== undefined && accessors.length > 0) tokens.set(id, accessors);
	}
	const spellsOnly = (node: AssembledNode): node is AssembledLexedPattern => node.modelType === 'lexedPattern' && node.slots.length > 0 && node.slots.every((slot) => slot.registeredOption !== undefined || !isRequired(slot)) && !routes.readEntries.has(node.kind);
	const { whitespace } = lineEndingsOf(nodeMap);
	const holdsOnlyWhitespace = (slot: AssembledNonterminal): boolean => slot.values.length > 0 && slot.values.every((value) => isPatternValue(value) && admitsOnlyWhitespace(value.pattern, whitespace));
	const delimiters = [...nodeMap.nodes.values()]
		.filter((node) => isDelimiterToken(node) || spellsOnly(node))
		.flatMap((token) => {
			const id = typeOf(token.kind);
			const telling = token.slots.filter((slot) => !holdsOnlyWhitespace(slot));
			const meaning = telling.filter((slot) => (isDelimiterToken(token) ? slot.delimiterRole === 'input' || slot.delimiterRole === 'content' : slot.registeredOption === undefined)).map((slot) => slot.propertyName);
			const facet = telling.find((slot) => slot.contentLeaf !== undefined);
			const reads = facet?.contentLeaf === undefined ? undefined : typeOf(facet.contentLeaf);
			if (facet !== undefined && reads === undefined) throw new Error(`portable build: '${token.kind}' holds content its leaf '${facet.contentLeaf}' reads, which has no kind id`);
			const spelledFacets = token.slots.filter((slot) => slot.delimiterRole === 'input' || slot.delimiterRole === 'preferred');
			const spellings = Object.fromEntries(
				spelledFacets.flatMap((slot) => {
					const pairs = slot.values.filter(isTerminalValue).flatMap((value) => {
						const member = canonicalMemberOf(value);
						return member !== undefined && member !== value.value ? [[value.value, member] as const] : [];
					});
					return pairs.length === 0 ? [] : [[slot.propertyName, Object.fromEntries(pairs)] as const];
				})
			);
			const readOnly = Object.fromEntries(
				spelledFacets.flatMap((slot) => {
					const members = [...new Set(slot.values.filter((value) => isTerminalValue(value) && value.readOnly === true).flatMap((value) => canonicalMemberOf(value) ?? []))].sort();
					return members.length === 0 ? [] : [[slot.propertyName, members] as const];
				})
			);
			const entry: PortableDelimiterToken = {
				meaning,
				...(facet === undefined || reads === undefined ? {} : { content: { facet: facet.propertyName, reads } }),
				...(Object.keys(spellings).length === 0 ? {} : { spellings }),
				...(Object.keys(readOnly).length === 0 ? {} : { readOnly })
			};
			return id === undefined ? [] : [[id, entry] as const];
		})
		.sort(([a], [b]) => a - b);
	const whitespaceKinds = sortedIds([...nodeMap.nodes.values()].flatMap((node) => (node.admitsOnlyWhitespace ? (typeOf(node.kind) ?? []) : [])));
	const folds = [...nodeMap.nodes.values()]
		.flatMap((node) => {
			const members = [...new Set((node.foldedKinds ?? []).flatMap((member) => (member.kindId === undefined || member.kindId === node.kindId ? [] : [member.kindId])))].sort((a, b) => a - b);
			return node.kindId === undefined || members.length === 0 ? [] : [[node.kindId, members] as const];
		})
		.sort(([a], [b]) => a - b);
	const slots: Record<number, Record<string, PortableHeldSlot>> = {};
	const storedIn = new Map<string, Set<number>>();
	const shownIn = (stored: ReadonlySet<number>, kinds: readonly number[]): PortableHeldSlot['shows'] => {
		const shows = folds.flatMap(([display, members]) => {
			const copies = stored.has(display) || !kinds.includes(display) ? [] : members.filter((member) => stored.has(member));
			return copies.length === 1 ? [[display, copies[0]!] as const] : [];
		});
		return shows.length === 0 ? undefined : Object.fromEntries(shows);
	};
	for (const node of nodeMap.nodes.values()) {
		if (node.kindId === undefined || node.standsBesideSource === true) continue;
		const at = (slots[node.kindId] ??= {});
		const numbers = nodeSlotNumbers(node, nodeMap);
		const modelled = modelNode(model, node.kind)?.slots ?? [];
		for (const slot of storageNodeOf(node).slots) {
			const named = [...valueParseKindsOf(slot), ...slot.values.flatMap((ref) => (isNodeRef(ref) ? (storageKindOfValue(ref) ?? []) : []))];
			const known = at[slot.propertyName];
			const kinds = sortedIds([...(known?.kinds ?? []), ...membershipKindsOf(named, nodeMap).flatMap((kind) => typeOf(kind) ?? [])]);
			const key = `${node.kindId} ${slot.propertyName}`;
			const stored = storedIn.get(key) ?? storedIn.set(key, new Set()).get(key)!;
			for (const kind of concreteKinds(model, modelled.find((other) => other.name === slot.name)?.kinds ?? named).flatMap((held) => typeOf(held) ?? [])) stored.add(kind);
			const shows = shownIn(stored, kinds);
			at[slot.propertyName] = { number: numbers.get(slot.storageName)!, kinds, ...(known?.many === true || isMultiple(slot) ? { many: true as const } : {}), ...(shows === undefined ? {} : { shows }) };
		}
	}
	const unstamped: PortableBuildTable = {
		builders: Object.fromEntries([...builders].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))),
		...(optionKeys.size === 0 ? {} : { options: Object.fromEntries([...optionKeys].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) }),
		...(branches.size === 0 ? {} : { branches: Object.fromEntries([...branches].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) }),
		paths: withTakers(paths, (kind) => kindEntries.find((entry) => entry.id === kind)?.kind ?? String(kind), diagnostics),
		...(Object.keys(values).length === 0 ? {} : { values }),
		...(tokens.size === 0 ? {} : { tokens: Object.fromEntries([...tokens].sort(([a], [b]) => a - b)) }),
		...(delimiters.length === 0 ? {} : { delimiters: Object.fromEntries(delimiters) }),
		...(whitespaceKinds.length === 0 ? {} : { admitsOnlyWhitespace: whitespaceKinds }),
		features,
		...(folds.length === 0 ? {} : { folds: Object.fromEntries(folds) }),
		slots,
		...(wordSites.length === 0 ? {} : { wordSites, slotWords })
	};
	const takesValue = (path: string, arm: PortableBuildArm): boolean =>
		takesTextValue(unstamped, arm) ||
		arm.scalar !== undefined ||
		arm.literal?.value !== undefined ||
		unstamped.values?.[path] !== undefined ||
		declares(path, VALUE) ||
		arm.when.some((test) => 'text' in test || 'literal' in test || ('spelled' in test && test.spelled === '$value'));
	const fixedTextOf = new Map([...fixedText].flatMap(([kind, text]) => (typeOf(kind) === undefined ? [] : [[typeOf(kind)!, text] as const])));
	const unreadAt = Map.groupBy(unreadTokens, ({ kind, path }) => `${typeOf(kind)} ${path}`);
	const withUnread = (path: string, arm: PortableBuildArm): PortableBuildArm => {
		const reads = armReadsSlots(arm);
		const unread = (unreadAt.get(`${arm.kind} ${path}`) ?? []).flatMap(({ kind, at, tokens, routed }) => {
			const keys = at.map((step) => slotOf(step.owner, step.slot)?.propertyName);
			const held = slots[typeOf(at.at(-1)!.owner)!]?.[keys.at(-1)!]?.kinds ?? [];
			const kinds = held.filter((id) => tokens.includes(fixedTextOf.get(id)!));
			if (keys.includes(undefined) || kinds.length === 0) throw emitShapeFailure({ code: 'portable-vocabulary-mismatch', message: `${kind} as ${path}: no slot of the tree holds the tokens ${tokens.join(', ')} the claims leave unread` });
			if (routed && reads.has(keys[0]!)) return [];
			return [{ steps: keys.map((key, i) => ({ key: key!, ...(at[i + 1] === undefined ? {} : { kinds: [typeOf(at[i + 1]!.owner)!] }) })), kinds }];
		});
		return unread.length === 0 ? arm : { ...arm, unreadTokens: unread };
	};
	const valued = (path: string, arm: PortableBuildArm): PortableBuildArm => {
		if (!takesValue(path, arm)) return { ...arm, valueless: true as const };
		const text = arm.builder === undefined && arm.when.length === 0 && declares(path, VALUE) ? fixedText.get(kindEntries.find((entry) => entry.id === arm.kind)?.kind ?? '') : undefined;
		return text === undefined || arm.literal !== undefined ? arm : { ...arm, fixedText: text };
	};
	const table: PortableBuildTable = {
		...unstamped,
		paths: Object.fromEntries(
			Object.entries(unstamped.paths).map(([path, row]) => [path, { ...row, arms: row.arms.map((arm) => withUnread(path, valued(path, arm))) }])
		)
	};
	const structuralKinds = new Map<number, string>();
	for (const node of nodeMap.nodes.values()) {
		const storage = storageNodeOf(node);
		if (node.kindId !== undefined && !structuralKinds.has(node.kindId) && (storage instanceof AssembledBranch || storage instanceof AssembledEnvelope)) structuralKinds.set(node.kindId, node.kind);
	}
	return {
		table,
		diagnostics: [...diagnostics, ...unclaimedIn(table, (id) => structuralKinds.get(id)), ...wrapperSeatsDiffering(table, (id) => kindEntries.find((entry) => entry.id === id)?.kind ?? String(id))],
		claims: new Map([...tableEntries].map(([id, list]) => [id, slotClaimsOf(readableEntries(list.map((entry) => ({ path: entry.vocab, refines: entry.refines, within: entry.claim.within, test: readTest(entry) }))))])),
		presetCarried,
		totalIntegerReads,
		freeTextClosedBy,
		holes: [...holes.values()].sort(([a, x], [b, y]) => a - b || (x < y ? -1 : x > y ? 1 : 0)),
		textChoices
	};
}

const VALUE_KEYS = ['integer', 'float', 'true', 'false'] as const;

type ScalarKey = (typeof VALUE_KEYS)[number];

function namePartsOf(paths: Readonly<Record<string, PortableBuildPath>>, nodeMap: NodeMap, typeOf: (kind: string) => number | undefined): PortableNameParts | undefined {
	const parts = paths[QUALIFIED]?.root === true ? defaultNameParts(nodeMap) : undefined;
	if (parts === undefined) return undefined;
	return {
		path: QUALIFIED,
		...QUALIFIED_SLOTS,
		plain: SIMPLE,
		kinds: sortedIds(parts.plain.flatMap(({ kind }) => typeOf(kind) ?? [])),
		...(parts.most === undefined ? {} : { most: parts.most }),
		...(foldSlotsOf(parts.node, nodeMap).length === 0 ? {} : { fold: { qualifier: parts.qualifier.propertyName, name: parts.name.propertyName, ...(parts.alone === 'the name' ? { alone: true as const } : {}) } })
	};
}

function valueBuilds(
	paths: Readonly<Record<string, PortableBuildPath>>,
	decided: ReadonlyMap<string, Record<ScalarKey, string | undefined>>,
	defaultAmong: (kinds: readonly string[]) => string | undefined,
	headOf: (path: string) => string | undefined,
	names: PortableNameParts | undefined,
	diagnostics: PickDiagnostic[]
): Record<string, PortableValueBuild> {
	type Target = { readonly path: string; readonly kind: string };
	const armless = (path: string): boolean => (paths[path]?.arms.length ?? 0) === 0;
	const named = new Set(Object.keys(paths).flatMap((path) => path.split('.').map((_, i, parts) => parts.slice(0, i + 1).join('.'))));
	const childrenOf = (path: string): readonly string[] => [...named].filter((other) => other.startsWith(`${path}.`) && !other.slice(path.length + 1).includes('.'));
	const memo = new Map<string, Partial<Record<ScalarKey, Target>>>();
	const derive = (path: string): Partial<Record<ScalarKey, Target>> => {
		const known = memo.get(path);
		if (known !== undefined) return known;
		const found: Partial<Record<ScalarKey, Target>> = {};
		for (const key of VALUE_KEYS) {
			if (!armless(path)) {
				const kind = decided.get(path)?.[key];
				if (kind !== undefined) found[key] = { path, kind };
				continue;
			}
			const candidates = childrenOf(path)
				.flatMap((child) => derive(child)[key] ?? [])
				.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
			const fallback = candidates.length > 1 ? defaultAmong(candidates.map((candidate) => candidate.kind)) : undefined;
			const chosen = candidates.length === 1 ? candidates[0] : candidates.find((candidate) => candidate.kind === fallback);
			if (chosen !== undefined) found[key] = chosen;
			else if (candidates.length > 1) diagnostics.push({ code: 'portable-value-undecided', path, kinds: candidates.map((candidate) => candidate.kind), slot: key });
		}
		memo.set(path, found);
		return found;
	};
	const textOf = (path: string): string | undefined => childrenOf(path).find((child) => headOf(child) === path && paths[child]?.root === true);
	return Object.fromEntries(
		[...named].sort().flatMap((path) => {
			if (!armless(path)) return [];
			const text = textOf(path);
			const found = { ...Object.fromEntries(Object.entries(derive(path)).map(([key, target]) => [key, target.path])), ...(text === undefined ? {} : { text }), ...(text !== SIMPLE || names === undefined ? {} : { names }) };
			return Object.keys(found).length === 0 ? [] : [[path, found] as const];
		})
	);
}

function withTakers(paths: Readonly<Record<string, PortableBuildPath>>, kindName: (kind: number) => string, diagnostics: PickDiagnostic[]): Record<string, PortableBuildPath> {
	const takers = Object.entries(paths).flatMap(([path, built]) => [
		...Object.entries(built.builds ?? {}).flatMap(([scalar, kind]) => built.arms.filter((arm) => arm.kind === kind && arm.scalar === scalar).map((arm) => ({ path, scalar, arm }))),
		...built.arms.flatMap((arm) => {
			const value = arm.literal?.value;
			return typeof value !== 'boolean' || !built.arms.every((other) => other.literal?.value === value) ? [] : [{ path, scalar: String(value), arm }];
		})
	]);
	const kindsOf = new WeakMap<PortableSeat, ReadonlySet<number>>();
	const sits = (arm: PortableBuildArm, seat: PortableSeat): boolean =>
		(kindsOf.get(seat) ?? kindsOf.set(seat, new Set(seat.kinds)).get(seat)!).has(arm.kind) &&
		(arm.holders === undefined || arm.holders.some(([holder, key]) => holder === seat.at[0] && key === seat.at[1]));
	const stamped = (path: string, slot: PortableSlotRoute): PortableSlotRoute => {
		const found = [...ARM_SCALARS, 'true', 'false'].flatMap((scalar) => {
			const fitting = takers.filter((taker) => taker.scalar === scalar && slot.seats.some((seat) => sits(taker.arm, seat)));
			const outer = [...new Set(fitting.map((taker) => taker.path))].filter((at, _, all) => !all.some((other) => at.startsWith(`${other}.`)));
			if (outer.length > 1)
				diagnostics.push({ code: 'portable-value-undecided', path, kinds: [...new Set(fitting.filter((taker) => outer.includes(taker.path)).map((taker) => kindName(taker.arm.kind)))].sort(), slot: `${slot.name} ${scalar}` });
			return outer.length === 1 ? [[scalar, outer[0]!] as const] : [];
		});
		const seats = slot.seats.map((seat) =>
			seat.within === undefined
				? seat
				: { ...seat, within: seat.within.map((container) => (container.slots === undefined ? container : { ...container, slots: container.slots.map((owned) => stamped(path, owned)) })) }
		);
		return { ...slot, seats, ...(found.length === 0 ? {} : { takers: Object.fromEntries(found) }) };
	};
	return Object.fromEntries(
		Object.entries(paths).map(([path, built]) => [
			path,
			{ ...built, arms: built.arms.map((arm) => ({ ...arm, slots: arm.slots.map((slot) => stamped(path, slot)), ...(arm.readOnly === undefined ? {} : { readOnly: arm.readOnly.map((slot) => stamped(path, slot)) }), ...(arm.content === undefined ? {} : { content: stamped(path, arm.content) }) })) }
		])
	);
}
