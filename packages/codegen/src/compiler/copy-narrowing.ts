import { isBlank, separatorFactsEqual } from '../dsl/rule-patterns.ts';
import { structuralKey } from '../dsl/rule-attrs.ts';
import { RuleWalker } from '../dsl/rule-walker.ts';
import { guaranteesOne, isRepeatedMultiplicity, isSingle } from '@semmetree/model/multiplicity';
import { CHOICE, SEQ } from '@semmetree/model/rule-types'; // @rule-type-consts
import type { RenderRule } from '@semmetree/model/rule';
import { concreteKindsOf, deriveValuesForRule, type DeriveCtx, type NodeOrTerminal, type NodesCtx } from './model/node-map.ts';

export type KindOf = (kind: string) => string;

export interface NarrowingCtx extends NodesCtx {
	readonly derive: DeriveCtx;
	readonly heldKindOf: (value: NodeOrTerminal) => string | undefined;
	readonly wholeOf: KindOf;
	readonly foldOf: KindOf;
	readonly heldWithin: (kind: string, held: ReadonlySet<string>) => boolean;
}

interface ComparedRules {
	readonly copy: RenderRule;
	readonly source: RenderRule;
	readonly slot: string;
}

interface ItemCount {
	readonly least: number;
	readonly most: number;
}

type HeldKinds = ReadonlyMap<string, ReadonlySet<string>>;

interface SlotArm {
	readonly rule: RenderRule;
	readonly slot: string;
	readonly count: ItemCount;
	readonly kinds?: HeldKinds;
}

const countOf = ({ multiplicity, minimum, maximum }: RenderRule): ItemCount => (isRepeatedMultiplicity(multiplicity) ? { least: minimum ?? 1, most: maximum ?? Infinity } : { least: 1, most: 1 });

const countWords = ({ least, most }: ItemCount): string => (most === 1 ? 'one' : `${least === 2 ? 'two' : 'one'} or more`);

const countWithin = (own: ItemCount, other: ItemCount): boolean => own.least >= other.least && own.most <= other.most;

const isOneItem = (rule: RenderRule): boolean => isSingle(rule.multiplicity) && !isBlank(rule) && holdsOneKind(rule);

const holdsOneKind = (rule: RenderRule): boolean => (rule.type === CHOICE ? rule.members.every(isOneItem) : rule.type !== SEQ);

function heldKindsOf(rule: RenderRule, ctx: NarrowingCtx): HeldKinds | undefined {
	if (!holdsOneKind(rule)) return undefined;
	const kinds = new Map<string, Set<string>>();
	for (const value of deriveValuesForRule(rule, ctx.derive, 'single')) {
		const held = ctx.heldKindOf(value);
		if (held === undefined) return undefined;
		const stored = ctx.wholeOf(held);
		const kind = ctx.foldOf(stored);
		const concrete = ctx.nodes.has(kind) ? concreteKindsOf(kind, ctx).map(ctx.wholeOf) : [];
		for (const each of concrete.length === 0 ? [kind] : concrete) kinds.set(each, (kinds.get(each) ?? new Set()).add(kind === stored ? each : stored));
	}
	return kinds;
}

function armsOf(rule: RenderRule, within: string, ctx: NarrowingCtx): readonly SlotArm[] {
	const slot = rule.fieldName ?? within;
	if (isBlank(rule)) return [];
	if (rule.type === CHOICE && countOf(rule).most === 1) return rule.members.flatMap((arm) => armsOf(arm, slot, ctx));
	return [{ rule, slot, count: countOf(rule), kinds: heldKindsOf(rule, ctx) }];
}

function unionOf(arms: readonly SlotArm[]): HeldKinds {
	const union = new Map<string, Set<string>>();
	for (const { kinds } of arms) for (const [kind, held] of kinds ?? []) union.set(kind, new Set([...(union.get(kind) ?? []), ...held]));
	return union;
}

function outsideOf(held: ReadonlySet<string>, kind: string, other: ReadonlySet<string>, ctx: NarrowingCtx): string | undefined {
	return other.has(kind) ? undefined : [...held].find((each) => each === kind || !ctx.heldWithin(each, other));
}

const kindsWithin = (own: HeldKinds, other: HeldKinds, ctx: NarrowingCtx): boolean =>
	[...own].every(([kind, held]) => other.has(kind) && outsideOf(held, kind, other.get(kind)!, ctx) === undefined);

const withoutFinalKinds = ({ separator }: RenderRule): RenderRule['separator'] => (separator === undefined ? undefined : { ...separator, finalKinds: undefined });

const separatedAlike = (own: RenderRule, other: RenderRule): boolean => separatorFactsEqual(withoutFinalKinds(own), withoutFinalKinds(other)) && (own.optionalElement !== true || other.optionalElement === true);

function kindTakenBeforeLast({ rule, kinds }: SlotArm, other: SlotArm): string | undefined {
	const lastOnly = rule.separator?.finalKinds ?? [];
	return other.rule.separator?.finalKinds?.find((kind) => kinds?.has(kind) === true && !lastOnly.includes(kind));
}

const mayBeLeftOut = (rule: RenderRule): boolean => !guaranteesOne(rule.multiplicity) || isBlank(rule) || (rule.type === CHOICE && rule.members.some(mayBeLeftOut));

const writtenOtherwise = (slot: string): string => `${slot} is not written as the source writes it`;

const membersOf = ({ rule }: SlotArm): readonly RenderRule[] | undefined => (rule.type === SEQ ? rule.members : undefined);

function memberWidening(own: SlotArm, other: SlotArm, ctx: NarrowingCtx): string | undefined {
	const [ours, theirs] = [membersOf(own), membersOf(other)];
	if (ours === undefined || theirs === undefined || ours.length !== theirs.length) return writtenOtherwise(own.slot);
	for (const [at, copy] of ours.entries()) {
		const widening = wideningOf({ copy, source: theirs[at]!, slot: own.slot }, ctx);
		if (widening !== undefined) return widening;
	}
	return undefined;
}

const holdsWithin = (own: SlotArm, other: SlotArm, ctx: NarrowingCtx): boolean =>
	own.kinds !== undefined && other.kinds !== undefined ? kindsWithin(own.kinds, other.kinds, ctx) : memberWidening(own, other, ctx) === undefined;

function fits(own: SlotArm, other: SlotArm, ctx: NarrowingCtx): boolean {
	if (structuralKey(own.rule) === structuralKey(other.rule)) return true;
	const listedAlike = own.count.most === 1 || (separatedAlike(own.rule, other.rule) && kindTakenBeforeLast(own, other) === undefined);
	return countWithin(own.count, other.count) && listedAlike && holdsWithin(own, other, ctx);
}

function armWidening(own: SlotArm, source: readonly SlotArm[], ctx: NarrowingCtx): string {
	const { slot, count, kinds } = own;
	if (kinds === undefined) {
		const unlike = writtenOtherwise(slot);
		return source.map((other) => memberWidening(own, other, ctx)).find((widening) => widening !== undefined && widening !== unlike) ?? unlike;
	}
	const admitted = unionOf(source);
	for (const [kind, held] of kinds) {
		const within = admitted.get(kind)!;
		const outside = outsideOf(held, kind, within, ctx);
		if (outside === undefined) continue;
		const only = [...within].sort().join(', ');
		return outside === kind ? `${slot} holds any ${kind}, where the source slot holds only ${only}` : `${slot} holds ${outside}, which is not within the ${only} the source slot holds`;
	}
	const holding = source.filter((other) => holdsWithin(own, other, ctx));
	const items = `${slot} holds ${countWords(count)} ${[...kinds.keys()].sort().join(', ')}`;
	if (holding.length === 0) return `${items}, which no one arm of the source slot does`;
	const otherCounts = holding.filter((other) => !countWithin(count, other.count));
	if (otherCounts.length > 0) return `${items}, where the source slot holds ${otherCounts.map((other) => countWords(other.count)).join(', or ')}`;
	const early = holding.map((other) => kindTakenBeforeLast(own, other)).find((kind) => kind !== undefined);
	return early === undefined ? `${slot} separates its items otherwise than the source slot` : `${slot} holds ${early} at every position, where the source slot holds it only at the last one`;
}

const namedSlotsWalker = new RuleWalker<RenderRule>();

const namedSlotsIn = (rule: RenderRule): readonly string[] =>
	namedSlotsWalker.fold<readonly string[]>(rule, [], (names, { fieldName }) => (fieldName === undefined ? names : [...names, fieldName]));

export function withoutLeftOut(source: RenderRule, held: ReadonlySet<string>): RenderRule {
	if (source.type !== SEQ) return source;
	const members = source.members.filter((member) => {
		const names = mayBeLeftOut(member) ? namedSlotsIn(member) : [];
		return names.length === 0 || names.some((name) => held.has(name));
	});
	if (members.length === source.members.length) return source;
	return members.length === 1 ? members[0]! : { ...source, members };
}

export function wideningOf({ copy, source, slot }: ComparedRules, ctx: NarrowingCtx): string | undefined {
	if (mayBeLeftOut(copy) && !mayBeLeftOut(source)) return `${copy.fieldName ?? slot} may be left out, where the source slot may not`;
	const [ours, theirs] = [armsOf(copy, slot, ctx), armsOf(source, slot, ctx)];
	for (const name of new Set(ours.map((arm) => arm.slot))) {
		const [own, other] = [ours.filter((arm) => arm.slot === name), theirs.filter((arm) => arm.slot === name)];
		const admitted = unionOf(other);
		const extra = [...unionOf(own).keys()].filter((kind) => !admitted.has(kind));
		if (extra.length > 0) return `${name} admits ${extra.sort().join(', ')}, which the source slot does not`;
		const unfit = own.find((arm) => !other.some((each) => fits(arm, each, ctx)));
		if (unfit !== undefined) return armWidening(unfit, other, ctx);
	}
	return undefined;
}
