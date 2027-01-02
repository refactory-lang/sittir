import { asciiJson } from '../../../util/generated-source.ts';
import { patternRefusal } from '@semmetree/common/engine';
import type { PortableCondition } from '@semmetree/model/portable-read-table';
import type { PortableFact, PortableStep, QueryPlan, QuerySubject, SameText, SlotSubject } from '@semmetree/types/query-plan';
import { emitShapeFailure } from '../../../compiler/diagnostics/emit-diagnostics.ts';
import { WILDCARD, type CaptureSite, type ClaimFact, type PredicateFact, type SlotModel } from '../../../bindings/facts.ts';
import { openingOfPattern, plainDocStartsOf } from '../../../bindings/doc-openings.ts';
import { Delimiter } from '@semmetree/model/delimiter';
import { aliasContentSlot, guardedOf, heldSteps, heldStepsDown, listItems, slotAnchor, testedFactsOf, type ChildTest, type HeldStep, type ReadEntry, type StatedTests } from '../../../bindings/routes.ts';
import { camel } from '../../../bindings/names.ts';
import type { NodeMap } from '../../../compiler/types.ts';
import type { AssembledNode } from '../../../compiler/model/node-map.ts';
import { storageNodeOf, AbstractAssembledCompound } from '../../../compiler/model/node-map.ts';
import { nodeSlotNumbers } from '../../render-module.ts';

import { interiorTextForm } from '../../interior.ts';
import type { PortableOwnTextClaim } from '../../inputs/portable-build.ts';
import type { PortableCommentText } from '@semmetree/model/portable-table';
import { lineTerminated } from '../../../compiler/model/trivia.ts';
import { keywordPresenceValue } from '../../../compiler/model/field-storage.ts';

export type SlotSubjectOf = (kind: string, slot: string) => SlotSubject | undefined;

export type PresenceKeywordOf = (kind: string, slot: string) => string | undefined;

export type TypeOf = (kind: string) => number | undefined;

export function tableReadEntries<Id>(readEntries: ReadonlyMap<string, readonly ReadEntry[]>, factOf: (entry: ReadEntry) => unknown, idOf: (kind: string) => Id | undefined): ReadonlyMap<Id, readonly ReadEntry[]> {
	const byId = new Map<Id, ReadEntry[]>();
	const kindOf = new Map<Id, string>();
	for (const [kind, read] of [...readEntries].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
		const id = idOf(kind);
		if (id === undefined) continue;
		const rowed = read.filter((entry) => (entry.stated === undefined ? factOf(entry) === undefined : entry.claim.modifier === undefined));
		if (rowed.length === 0) continue;
		const other = kindOf.get(id);
		if (other !== undefined) throw new Error(`portable: ${other} and ${kind} read under one kind id; a read entry stamps only the paths it refines among its own kind's entries`);
		kindOf.set(id, kind);
		byId.set(id, rowed);
	}
	return byId;
}

export const slotSubjectOf =
	(nodeMap: NodeMap): SlotSubjectOf =>
	(kind, name) => {
		const node = nodeMap.nodes.get(kind);
		const slot = node === undefined ? undefined : storageNodeOf(node).slots.find((s) => s.name === name);
		const number = node === undefined || slot === undefined ? undefined : nodeSlotNumbers(node, nodeMap).get(slot.storageName);
		return node?.kindId === undefined || number === undefined ? undefined : { slots: { [node.kindId]: number } };
	};

export const presenceKeywordOf =
	(nodeMap: NodeMap): PresenceKeywordOf =>
	(kind, name) => {
		const node = nodeMap.nodes.get(kind);
		const slot = node === undefined ? undefined : storageNodeOf(node).slots.find((s) => s.name === name);
		return slot === undefined ? undefined : keywordPresenceValue(slot, nodeMap);
	};

interface Steps {
	readonly steps: PortableStep[];
	readonly kind: string | undefined;
}

function stepsOf(entry: ReadEntry, site: CaptureSite, model: SlotModel, subjectOf: SlotSubjectOf): Steps | string {
	const down = heldStepsDown(model, site.up === 0 ? entry.kind : entry.claim.within[site.up - 1], site.down);
	if (typeof down === 'string') return down;
	const steps: PortableStep[] = [];
	for (const [at, held] of down.held.entries()) {
		const selector = site.down[at]!;
		const subjects = held.map((step) => subjectOf(step.holder, step.slot.name));
		if (subjects.some((subject) => subject === undefined)) return `no slot of ${held[0]!.holder} holds ${asciiJson(selector)}`;
		const anchor = slotAnchor(model, held.at(-1)!.holder, selector);
		steps.push(...subjects.map((subject, i) => (anchor === null || i < subjects.length - 1 ? subject! : { ...subject!, anchor })));
	}
	return { steps, kind: down.kind };
}

function heldSubjects(held: readonly HeldStep[], subjectOf: SlotSubjectOf): SlotSubject[] | undefined {
	const subjects = held.map((step) => subjectOf(step.holder, step.slot.name));
	return subjects.every((subject) => subject !== undefined) ? (subjects as SlotSubject[]) : undefined;
}

function aliasContent(model: SlotModel, kind: string | undefined, subjectOf: SlotSubjectOf): { readonly subject: SlotSubject; readonly kind: string | undefined } | undefined {
	const content = kind === undefined ? undefined : aliasContentSlot(model.get(kind));
	if (content === undefined || kind === undefined) return undefined;
	const subject = subjectOf(kind, content.name);
	return subject === undefined ? undefined : { subject, kind: content.kinds.length === 1 ? content.kinds[0] : undefined };
}

type PlanOn = (subject: QuerySubject) => QueryPlan<QuerySubject>;

const comparesText = (predicate: PredicateFact): boolean => predicate.operator === 'eq' || predicate.operator === 'match';

export const slotsTestedPresent = (entry: ReadEntry): ReadonlySet<string> =>
	new Set(guardedOf(entry).claim.predicates.flatMap((predicate) => (predicate.capture !== null && (comparesText(predicate) || predicate.operator === 'kind-eq') ? [camel(predicate.capture)] : [])));

const readAs = (model: SlotModel, kind: string): readonly string[] => [kind, ...(model.get(kind)?.enumMembers ?? []).map((member) => member.kind)];

function comparisonOf(predicate: PredicateFact, model: SlotModel, typeOf: TypeOf): PlanOn | string {
	const { operator } = predicate;
	if (operator !== 'eq' && operator !== 'match' && operator !== 'kind-eq' && operator !== 'not-kind-eq') return `operator ${operator}`;
	const texts = predicate.arguments.flatMap((a) => ('text' in a ? [a.text] : []));
	const single = comparesText(predicate);
	if (predicate.subject === null || texts.length === 0 || texts.length < predicate.arguments.length || (single && texts.length > 1))
		return `${operator} does not compare one capture with ${single ? 'one text' : 'kind names'}`;
	const [text] = texts as [string];
	if (operator === 'eq') return (subject) => ({ op: 'eq', text, ...subject });
	if (operator === 'match') return patternRefusal(text) ?? ((subject) => ({ op: 'match', pattern: text, ...subject }));
	const kinds = [...new Set(texts.flatMap((kind) => readAs(model, kind)))];
	const untyped = kinds.filter((kind) => typeOf(kind) === undefined);
	if (untyped.length > 0) return `${operator} names ${untyped.join(', ')}, which has no type`;
	const types = kinds.flatMap((kind) => typeOf(kind) ?? []);
	const is: PlanOn = (subject) => ({ op: 'is', types, ...subject });
	return operator === 'kind-eq' ? is : (subject) => ({ op: 'not', of: is(subject) });
}

function conditionOf(entry: ReadEntry, predicate: PredicateFact, model: SlotModel, subjectOf: SlotSubjectOf, typeOf: TypeOf): PortableCondition | string {
	const planOn = comparisonOf(predicate, model, typeOf);
	if (typeof planOn === 'string' || predicate.subject === null) return planOn as string;
	const reached = stepsOf(entry, predicate.subject, model, subjectOf);
	if (typeof reached === 'string') return reached;
	const steps = [...reached.steps];
	let kind = reached.kind;
	let wrapped = false;
	for (let content = comparesText(predicate) ? aliasContent(model, kind, subjectOf) : undefined; content !== undefined; content = aliasContent(model, kind, subjectOf)) {
		steps.push(content.subject);
		kind = content.kind;
		wrapped = true;
	}
	const last = steps.at(-1);
	const subject: QuerySubject = wrapped || last === undefined || last.anchor !== undefined ? { self: true } : steps.pop()!;
	return { up: predicate.subject.up, via: steps, plan: planOn(subject) };
}

type CountedChild = Extract<ChildTest, { readonly exactly: number }>;

type AbsentChild = Extract<ChildTest, { readonly absent: true }>;

function absenceConditionOf(entry: ReadEntry, child: AbsentChild, model: SlotModel, subjectOf: SlotSubjectOf): PortableCondition | string {
	const reached = stepsOf(entry, child.subject, model, subjectOf);
	if (typeof reached === 'string') return reached;
	const via = [...reached.steps];
	const last = via.pop();
	return last === undefined ? 'a negated field reaches no slot' : { up: child.subject.up, via, plan: { op: 'absent', slots: last.slots } };
}

function countConditionOf(entry: ReadEntry, child: CountedChild, model: SlotModel, subjectOf: SlotSubjectOf): PortableCondition | string {
	const reached = stepsOf(entry, child.subject, model, subjectOf);
	if (typeof reached === 'string') return reached;
	const via = [...reached.steps];
	const last = via.pop();
	if (last === undefined) return 'a count reaches no slot';
	return { up: child.subject.up, via, plan: { op: 'count', min: child.exactly, below: child.exactly + 1, slots: last.slots } };
}

function childPredicate(child: Exclude<ChildTest, CountedChild | AbsentChild>): PredicateFact | string {
	if ('text' in child) return { operator: 'eq', capture: null, arguments: [{ text: child.text }], subject: child.subject };
	if ('excludes' in child) return { operator: 'not-kind-eq', capture: null, arguments: child.excludes.map((text) => ({ text })), subject: child.subject };
	if (child.kinds.length === 0) return 'a child test reaches a slot that holds no node kind';
	return { operator: 'kind-eq', capture: null, arguments: child.kinds.map((text) => ({ text })), subject: child.subject };
}

export function keywordTestOf(owner: string, slot: string, text: string, subjectOf: SlotSubjectOf, presenceOf: PresenceKeywordOf): QueryPlan | string {
	const subject = subjectOf(owner, slot);
	if (subject === undefined) return `no number for ${owner}'s slot ${slot}`;
	const keyword = presenceOf(owner, slot);
	if (keyword === undefined) return { op: 'eq', text, ...subject };
	if (text !== keyword) return `${asciiJson(text)} in ${owner}'s ${slot}, a boolean slot that holds only the keyword '${keyword}'`;
	return { op: 'present', ...subject };
}

function slotConditionOf(entry: ReadEntry, model: SlotModel, subjectOf: SlotSubjectOf, slot: string, planOf: (holder: string, slot: string) => QueryPlan | string): PortableCondition | string {
	const held = heldSteps(model, entry.kind, { field: slot, kind: null, after: null, anchor: null });
	const last = held?.at(-1);
	const via = held === undefined ? undefined : heldSubjects(held.slice(0, -1), subjectOf);
	if (last === undefined || via === undefined) return `no slot of ${entry.kind} holds the tested ${slot}`;
	const plan = planOf(last.holder, last.slot.name);
	return typeof plan === 'string' ? plan : { up: 0, via, plan };
}

function absenceTestOf(owner: string, slot: string, subjectOf: SlotSubjectOf): QueryPlan | string {
	const subject = subjectOf(owner, slot);
	return subject === undefined ? `no number for ${owner}'s slot ${slot}` : { op: 'absent', ...subject };
}

function separatedTestOf(entry: ReadEntry, model: SlotModel, subjectOf: SlotSubjectOf): PortableCondition | string {
	const items = listItems(model.get(entry.kind));
	const subject = items === undefined ? undefined : subjectOf(entry.kind, items.name);
	if (subject === undefined) return `${entry.kind}'s claim tests its separator, and no numbered slot holds its items`;
	return { up: 0, via: [], plan: { op: 'or', of: [{ op: 'count', min: 2, ...subject }, { op: 'delimiter', delimiter: Delimiter.Trailing }] } };
}

type Lowers = (via: readonly PortableStep[], plan: QueryPlan<QuerySubject>) => QueryPlan<QuerySubject>;

const byAnchors: Lowers = (via, plan) => via.reduceRight((of, step) => ({ op: 'child', slots: step.slots, ...(step.anchor === undefined ? {} : { anchor: step.anchor }), of }), plan);

export function loweredPlan(via: readonly PortableStep[], plan: QueryPlan<QuerySubject>, lowers: Lowers = byAnchors): QueryPlan<QuerySubject> {
	if (plan.op === 'not') return { op: 'not', of: loweredPlan(via, plan.of, lowers) };
	if (plan.op === 'and' || plan.op === 'or') return { op: plan.op, of: plan.of.map((part) => loweredPlan(via, part, lowers)) };
	return lowers(via, plan);
}

export function distinctReadEntries(entries: readonly ReadEntry[]): ReadEntry[] {
	const kept = new Map<string, ReadEntry>();
	for (const entry of entries) {
		const key = JSON.stringify([entry.vocab, entry.claim.within, testedFactsOf(entry)]);
		const first = kept.get(key);
		if (first === undefined) kept.set(key, entry);
		else if (entry.refines.some((path) => !first.refines.includes(path))) kept.set(key, { ...first, refines: [...new Set([...first.refines, ...entry.refines])] });
	}
	return [...kept.values()];
}

function conditionsOf(entry: ReadEntry, { predicates, children }: Pick<StatedTests, 'predicates' | 'children'>, model: SlotModel, subjectOf: SlotSubjectOf, typeOf: TypeOf): (PortableCondition | string)[] {
	const counts = children.flatMap((child) => ('exactly' in child ? [countConditionOf(entry, child, model, subjectOf)] : []));
	const absences = children.flatMap((child) => ('absent' in child ? [absenceConditionOf(entry, child, model, subjectOf)] : []));
	const compared = [...predicates, ...children.flatMap((child) => ('exactly' in child || 'absent' in child ? [] : [childPredicate(child)]))];
	return [...counts, ...absences, ...compared.map((p) => (typeof p === 'string' ? p : conditionOf(entry, p, model, subjectOf, typeOf)))];
}

function onItem(plan: QueryPlan<QuerySubject>): QueryPlan<QuerySubject> | string {
	if (plan.op === 'not') {
		const of = onItem(plan.of);
		return typeof of === 'string' ? of : { op: 'not', of };
	}
	if (plan.op !== 'eq' && plan.op !== 'match' && plan.op !== 'is') return `${plan.op} is no test of an item of a list`;
	if ('self' in plan) return plan;
	const { slots: _slots, ...tested } = plan;
	return { ...tested, self: true };
}

const comparesCapture = (predicate: PredicateFact): boolean => predicate.arguments.some((argument) => 'capture' in argument);

function sameTextOf(entry: ReadEntry, predicates: readonly PredicateFact[], model: SlotModel, subjectOf: SlotSubjectOf): SameText | string | undefined {
	const [compared, ...more] = predicates.filter(comparesCapture);
	if (compared === undefined) return undefined;
	if (more.length > 0) return 'it compares more than one pair of captures';
	const [argument, ...others] = compared.arguments;
	if (compared.operator !== 'eq' || compared.subject === null || others.length > 0 || argument === undefined || !('capture' in argument) || argument.site?.up !== 0) return 'it compares a capture with something other than one of the node\'s own';
	const [item, node] = [stepsOf(entry, compared.subject, model, subjectOf), stepsOf(entry, argument.site, model, subjectOf)];
	if (typeof item === 'string' || typeof node === 'string') return typeof item === 'string' ? item : (node as string);
	if (node.steps.length === 0 || item.steps.length < 2 || [...item.steps, ...node.steps].some((step) => step.anchor !== undefined)) return 'a capture it compares is no slot of its item beside one of the node, or is anchored';
	return { item: item.steps.slice(1), node: node.steps };
}

interface StatedPlan {
	readonly items: SlotSubject;
	readonly of: QueryPlan<QuerySubject>;
	readonly same?: SameText;
}

function statedPlanOf(entry: ReadEntry, { list, predicates, children }: StatedTests, model: SlotModel, subjectOf: SlotSubjectOf, typeOf: TypeOf): StatedPlan | string {
	const held = heldSteps(model, entry.kind, list)?.[0];
	const items = held === undefined ? undefined : subjectOf(held.holder, held.slot.name);
	if (items === undefined) return `no number for the list of ${entry.kind} that states it`;
	const parts = conditionsOf(entry, { predicates: predicates.filter((predicate) => !comparesCapture(predicate)), children }, model, subjectOf, typeOf).map((condition) => {
		if (typeof condition === 'string') return condition;
		const plan = condition.via.length === 0 ? onItem(condition.plan) : condition.plan;
		return typeof plan === 'string' ? plan : loweredPlan(condition.via.slice(1), plan);
	});
	const refused = parts.find((part) => typeof part === 'string');
	const same = sameTextOf(entry, predicates, model, subjectOf);
	if (typeof refused === 'string' || typeof same === 'string') return typeof refused === 'string' ? refused : (same as string);
	const of = [...new Map((parts as QueryPlan<QuerySubject>[]).map((part) => [JSON.stringify(part), part])).values()];
	return { items, of: of.length === 1 ? of[0]! : { op: 'and', of }, ...(same === undefined ? {} : { same }) };
}

function statedConditionOf(...given: Parameters<typeof statedPlanOf>): PortableCondition | string {
	const stated = statedPlanOf(...given);
	if (typeof stated === 'string') return stated;
	const { items, of, same } = stated;
	return { up: 0, via: [], plan: { op: 'child', ...items, of, ...(same === undefined ? {} : { same }) } };
}

export function readTestOf(entry: ReadEntry, model: SlotModel, subjectOf: SlotSubjectOf, presenceOf: PresenceKeywordOf, typeOf: TypeOf): PortableCondition[] {
	const facts = testedFactsOf(entry);
	const pins = facts.pins.map((pin) => slotConditionOf(entry, model, subjectOf, pin.slot, (holder, slot) => keywordTestOf(holder, slot, pin.text, subjectOf, presenceOf)));
	const negated = facts.absent.map((field) => slotConditionOf(entry, model, subjectOf, field, (holder, slot) => absenceTestOf(holder, slot, subjectOf)));
	const separated = facts.separated ? [separatedTestOf(entry, model, subjectOf)] : [];
	const stated = facts.stated === undefined ? [] : [statedConditionOf(entry, facts.stated, model, subjectOf, typeOf)];
	const conditions = [...pins, ...negated, ...separated, ...conditionsOf(entry, facts, model, subjectOf, typeOf), ...stated];
	const refused = conditions.filter((c) => typeof c === 'string');
	if (refused.length > 0) throw emitShapeFailure({ code: 'portable-read-untestable', ownerKind: entry.kind, message: `cannot test ${entry.kind} as ${entry.vocab}: ${refused.join('; ')}`, details: { vocab: entry.vocab } });
	const unique = new Map((conditions as PortableCondition[]).map((condition) => [JSON.stringify(condition), condition]));
	return [...unique.values()];
}

const plansOwnText = (plan: QueryPlan<QuerySubject>): boolean => {
	if (plan.op === 'eq' || plan.op === 'match') return 'self' in plan;
	return plan.op === 'not' ? plansOwnText(plan.of) : plan.op === 'and' || plan.op === 'or' ? plan.of.some(plansOwnText) : false;
};

export function ownTextClaimsOf(
	readEntries: ReadonlyMap<string, readonly ReadEntry[]>,
	readTest: (entry: ReadEntry) => readonly PortableCondition[],
	nodeMap: NodeMap
): Readonly<Record<string, Readonly<Record<number, PortableOwnTextClaim>>>> {
	const claims: Record<string, Record<number, PortableOwnTextClaim>> = {};
	for (const [kind, entries] of readEntries) {
		const node = nodeMap.nodes.get(kind);
		if (node?.kindId === undefined) continue;
		for (const path of new Set(entries.map((entry) => entry.vocab))) {
			const tests = entries.filter((entry) => entry.vocab === path).map(readTest);
			if (!tests.some((test) => test.some((condition) => condition.up === 0 && condition.via.length === 0 && plansOwnText(condition.plan)))) continue;
			const sole = tests.length === 1 && tests[0]!.length === 1 ? tests[0]![0]! : undefined;
			const form = storageNodeOf(node).slots.flatMap((slot) => interiorTextForm(node, slot.name) ?? [])[0];
			const enforced = sole?.plan.op === 'match' && sole.up === 0 && sole.via.length === 0 && 'self' in sole.plan && form !== undefined;
			(claims[path] ??= {})[node.kindId] = { kind, ...(enforced ? { fixed: form.fixed, pattern: sole.plan.pattern } : {}) };
		}
	}
	return claims;
}

export function commentTextsOf(
	readEntries: ReadonlyMap<string, readonly ReadEntry[]>,
	readTest: (entry: ReadEntry) => readonly PortableCondition[],
	nodeMap: NodeMap,
	claims: readonly ClaimFact[]
): Readonly<Record<string, Readonly<Record<number, PortableCommentText>>>> {
	const texts: Record<string, Record<number, PortableCommentText>> = {};
	for (const [kind, entries] of readEntries) {
		const node = nodeMap.nodes.get(kind);
		if (node?.kindId === undefined) continue;
		for (const path of new Set(entries.map((entry) => entry.vocab))) {
			if (path !== 'comment' && !path.startsWith('comment.')) continue;
			const lineEnd = lineTerminated(nodeMap, kind) === true;
			const mark = path.split('.').includes('doc') ? docMarkOf(kind, path, entries.filter((entry) => entry.vocab === path).flatMap(readTest), nodeMap) : undefined;
			const docStarts = path === 'comment.line' || path === 'comment.block' ? plainDocStartsOf(claims, nodeMap, kind) : [];
			const close = docStarts.length > 0 ? closeOf(kind, node) : '';
			if (lineEnd || mark !== undefined || docStarts.length > 0) (texts[path] ??= {})[node.kindId] = { ...(mark !== undefined && { mark }), ...(lineEnd && { lineEnd }), ...(docStarts.length > 0 && { docStarts }), ...(close !== '' && { close }) };
		}
	}
	return texts;
}

function closeOf(kind: string, node: AssembledNode): string {
	const storage = storageNodeOf(node);
	const [close = '', ...others] = storage instanceof AbstractAssembledCompound ? (storage.fullForm?.close.texts ?? []) : [];
	if (others.length > 0) throw emitShapeFailure({ code: 'trivia-doc-comment-untestable', message: `trivia: ${kind} closes with more than one mark, so a plain comment of it cannot be told from a doc comment` });
	return close;
}

function openOf(node: AssembledNode): string | undefined {
	const [form] = storageNodeOf(node).slots.flatMap((slot) => interiorTextForm(node, slot.name) ?? []);
	return form?.fixed.split('\0')[0];
}

function docMarkOf(kind: string, path: string, tests: readonly PortableCondition[], nodeMap: NodeMap): string | undefined {
	const patterns = tests.flatMap((condition) => (condition.up === 0 && condition.via.length === 0 && condition.plan.op === 'match' && 'self' in condition.plan ? [condition.plan.pattern] : []));
	if (patterns.length === 0) return undefined;
	const node = nodeMap.nodes.get(kind)!;
	const open = openOf(node);
	const opens = openingOfPattern(patterns[0]!)?.opens;
	if (open === undefined || opens === undefined || !opens.startsWith(open) || opens.length === open.length) {
		throw emitShapeFailure({ code: 'portable-read-untestable', ownerKind: kind, message: `${kind} as ${path}: its doc claim ${JSON.stringify(patterns[0])} states no mark after ${JSON.stringify(open)}, so the comment's text cannot be told from its mark`, details: { vocab: path } });
	}
	return opens.slice(open.length);
}

export type PortableFactRecord = Omit<PortableFact, 'container'> & { readonly container?: string };

const sameJson = (values: readonly unknown[]): boolean => values.every((value) => JSON.stringify(value) === JSON.stringify(values[0]));

function enteredSlot(condition: PortableCondition): SlotSubject | undefined {
	const step = condition.via[1];
	if (step !== undefined) return { slots: step.slots };
	return 'slots' in condition.plan && condition.via.length === 1 ? { slots: (condition.plan as SlotSubject).slots } : undefined;
}

function enteredBy(plan: QueryPlan<QuerySubject>): readonly (SlotSubject | undefined)[] {
	if (plan.op === 'not') return enteredBy(plan.of);
	if (plan.op === 'and' || plan.op === 'or') return plan.of.flatMap(enteredBy);
	return ['slots' in plan ? { slots: plan.slots } : undefined];
}

const spelledIn = (entered: readonly (SlotSubject | undefined)[]): Pick<PortableFact, 'spelled'> => (entered.every((spelled) => spelled !== undefined) && sameJson(entered) ? { spelled: entered[0]! } : {});

const statementOf = ({ claim, vocab }: ReadEntry, writtenPath: (path: string) => string): Pick<PortableFact, 'name' | 'path' | 'modifier'> => ({
	name: claim.modifier ?? writtenPath(vocab).replace(/^.*\./, ''),
	...(claim.modifier === undefined ? { path: vocab } : { modifier: claim.modifier })
});

export function ownFactOf(
	entry: ReadEntry,
	stated: StatedTests,
	model: SlotModel,
	subjectOf: SlotSubjectOf,
	typeOf: TypeOf,
	slotAt: (holder: string, slot: string) => string | undefined,
	writtenPath: (path: string) => string = (path) => path
): PortableFactRecord {
	const list = heldSteps(model, entry.kind, stated.list)?.[0]?.slot.name;
	const slot = list === undefined ? undefined : slotAt(entry.kind, list);
	const plan = slot === undefined ? `no slot of ${entry.vocab} holds its list ${list}` : statedPlanOf(entry, stated, model, subjectOf, typeOf);
	if (typeof plan === 'string' || slot === undefined)
		throw emitShapeFailure({ code: 'portable-read-untestable', ownerKind: entry.kind, message: `${entry.kind} as ${entry.vocab} is stated by an item of its own list, but ${plan as string}`, details: { vocab: entry.vocab } });
	return { ...statementOf(entry, writtenPath), slot, items: plan.items, test: plan.of, ...spelledIn(enteredBy(plan.of)), ...(plan.same === undefined ? {} : { same: plan.same }) };
}

export function portableFactOf(
	entry: ReadEntry,
	test: readonly PortableCondition[],
	model: SlotModel,
	subjectOf: SlotSubjectOf,
	slotAt: (container: string, slot: string) => string | undefined,
	writtenPath: (path: string) => string = (path) => path
): PortableFactRecord | undefined {
	const placed = test.filter((condition) => condition.up > 0);
	if (placed.length === 0) return undefined;
	const refuse = (why: string): never => {
		throw emitShapeFailure({ code: 'portable-read-untestable', ownerKind: entry.kind, message: `${entry.kind} as ${entry.vocab} is a fact its container spells, but ${why}`, details: { vocab: entry.vocab } });
	};
	const [container] = entry.claim.within;
	if (container === undefined || container === WILDCARD) return refuse('its claim names no container');
	if (placed.some((condition) => condition.up !== 1)) return refuse('its tests reach past its container');
	const own = test.filter((condition) => condition.up === 0).map((condition) => loweredPlan(condition.via, condition.plan));
	if (!sameJson(placed.map((condition) => condition.via[0]))) return refuse('its tests reach more than one slot of its container');
	const site = entry.claim.predicates.find((predicate) => predicate.subject?.up === 1)?.subject?.down[0];
	const held = site === undefined ? undefined : heldSteps(model, container, site);
	const slot = held === undefined ? undefined : slotAt(container, held[0]!.slot.name);
	if (slot === undefined) return refuse(`no slot of ${container} holds the items it tests`);
	const plans = placed.map((condition) => loweredPlan(condition.via.slice(1), condition.plan));
	const entered = placed.filter((condition) => condition.via.length > 1 || condition.plan.op !== 'absent').map(enteredSlot);
	const { compared } = testedFactsOf(entry);
	if (compared.length > 1) return refuse('it compares more than one pair of captures');
	const same = compared.map((predicate) => {
		const argument = predicate.arguments.find((a) => 'capture' in a);
		const item = predicate.subject === null ? undefined : stepsOf(entry, predicate.subject, model, subjectOf);
		const node = argument === undefined || !('capture' in argument) || argument.site == null ? undefined : stepsOf(entry, argument.site, model, subjectOf);
		if (predicate.operator !== 'eq' || item === undefined || typeof item === 'string' || node === undefined || typeof node === 'string' || predicate.subject?.up !== 1 || argument === undefined || !('capture' in argument) || argument.site?.up !== 0)
			return refuse('a capture it compares is not one of its container\'s items beside one of the node\'s own');
		return { item: item.steps.slice(1), node: node.steps };
	})[0];
	return {
		...statementOf(entry, writtenPath),
		container,
		slot,
		items: { slots: placed[0]!.via[0]!.slots },
		test: plans.length === 1 ? plans[0]! : { op: 'and', of: plans },
		...(own.length === 0 ? {} : { own: own.length === 1 ? own[0]! : { op: 'and', of: own } }),
		...spelledIn(entered),
		...(same === undefined ? {} : { same })
	};
}
