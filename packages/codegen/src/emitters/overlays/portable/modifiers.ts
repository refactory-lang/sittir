import type { PortableCondition } from '@semmetree/model/portable-read-table';
import type { SlotCondition } from '@semmetree/model/portable-unread';
import type { QueryPlan, QuerySubject, SlotModifierRefusal, SlotModifierTest, SlotSubject } from '@semmetree/types';
import type { ItemPlace, PortableStep, StepAnchor } from '@semmetree/types/query-plan';
import { emitShapeFailure } from '../../../compiler/diagnostics/emit-diagnostics.ts';
import { WILDCARD } from '../../../bindings/facts.ts';
import { capturedKinds, type SlotRoute } from '../../../bindings/routes.ts';
import { type SlotStep } from '@semmetree/model/node-model-portable';
import { storageNodeOf, type AssembledNode, type AssembledNonterminal } from '../../../compiler/model/node-map.ts';
import { keywordTestOf, loweredPlan, type PresenceKeywordOf, type SlotSubjectOf } from './read-tests.ts';

export interface ClaimModifier {
	readonly modifier: string;
	readonly test: readonly PortableCondition[];
	readonly placed: boolean;
}

export interface ModifierPlansInput {
	readonly kind: string;
	readonly slots: readonly SlotRoute[];
	readonly claimModifiers: readonly ClaimModifier[];
	readonly subjectOf: SlotSubjectOf;
	readonly presenceOf: PresenceKeywordOf;
	readonly typesOf: (kind: string) => readonly number[];
}

const ALWAYS: QueryPlan = { op: 'and', of: [] };

export const isNative = (plan: QueryPlan<QuerySubject>): plan is QueryPlan => {
	switch (plan.op) {
		case 'eq':
		case 'match':
			return !('self' in plan);
		case 'is':
		case 'present':
		case 'absent':
		case 'count':
		case 'delimiter':
			return true;
		case 'child':
		case 'not':
			return isNative(plan.of);
		case 'and':
		case 'or':
			return plan.of.every(isNative);
	}
};

export type Refuse = (why: string) => never;

const PLACE_OF: Readonly<Record<Exclude<StepAnchor, 'rest'>, number>> = { first: 0, last: -1, only: 0 };

function placeOf({ anchor }: PortableStep, refuse: Refuse): ItemPlace {
	if (anchor === undefined) return {};
	return anchor === 'rest' ? refuse('its test steps to every item of a slot but the first, which no condition names') : { at: PLACE_OF[anchor] };
}

const heldAlone = <S extends QuerySubject>({ anchor, slots }: PortableStep, of: QueryPlan<S>): QueryPlan<S> => (anchor === 'only' ? { op: 'and', of: [{ op: 'count', min: 1, below: 2, slots }, of] } : of);

const throughStep = <S extends QuerySubject>(step: PortableStep, of: QueryPlan<S>, refuse: Refuse): QueryPlan<S> => heldAlone(step, { op: 'child', slots: step.slots, ...placeOf(step, refuse), of });

export const conditionPlanOf = ({ via, plan }: SlotCondition, refuse: Refuse): QueryPlan<QuerySubject> =>
	loweredPlan(via, plan, (steps, leaf) => {
		const through = (taken: readonly PortableStep[], of: QueryPlan<QuerySubject>): QueryPlan<QuerySubject> => taken.reduceRight((inner, step) => throughStep(step, inner, refuse), of);
		const last = steps.at(-1);
		if (last === undefined || (leaf.op !== 'eq' && leaf.op !== 'match') || !('self' in leaf)) return through(steps, leaf);
		const { self: _self, ...compared } = leaf;
		return through(steps.slice(0, -1), heldAlone(last, { ...compared, slots: last.slots, ...placeOf(last, refuse) }));
	});

export function modifierPlansOf(input: ModifierPlansInput): Map<string, QueryPlan | null> {
	const { kind, subjectOf, presenceOf, typesOf } = input;
	const refuse = (flag: string, why: string): never => {
		throw emitShapeFailure({ code: 'portable-modifier-untestable', ownerKind: kind, message: `cannot test ${kind}'s modifier ${flag}: ${why}`, details: { modifier: flag, why } });
	};
	const subjectAt = (flag: string, step: SlotStep): SlotSubject => subjectOf(step.owner, step.slot) ?? refuse(flag, `no number for ${step.owner}'s slot ${step.slot}`);
	const leafOf = (route: SlotRoute, last: SlotStep): QueryPlan => {
		switch (route.route) {
			case 'slot':
				return { op: 'present', ...subjectAt(route.name, last) };
			case 'presence': {
				const plan = keywordTestOf(last.owner, last.slot, route.token, subjectOf, presenceOf);
				return typeof plan === 'string' ? refuse(route.name, plan) : plan;
			}
			case 'kind':
				return { op: 'is', types: typesOf(route.kind), ...subjectAt(route.name, last) };
			case 'nested': {
				const captured = capturedKinds(route);
				return captured === null || captured.includes(WILDCARD) ? { op: 'present', ...subjectAt(route.name, last) } : { op: 'is', types: captured.flatMap(typesOf), ...subjectAt(route.name, last) };
			}
			case 'delimiter':
				return refuse(route.name, 'a list\'s delimiter is no slot a route ends in');
		}
	};
	const planOf = (route: SlotRoute): QueryPlan => {
		if (route.spelled === true) return ALWAYS;
		const into = (steps: readonly SlotStep[], of: QueryPlan): QueryPlan =>
			steps.reduceRight<QueryPlan>((inner, step) => throughStep({ ...subjectAt(route.name, step), ...(step.anchor === undefined ? {} : { anchor: step.anchor }) }, inner, (why) => refuse(route.name, why)), of);
		if (route.route === 'delimiter') {
			const stamped: QueryPlan = { op: 'delimiter', delimiter: route.delimiter };
			if (route.items === undefined) return into(route.path ?? [], stamped);
			const items = subjectAt(route.name, route.items);
			const two: QueryPlan = { op: 'count', min: 2, ...items };
			const lone = route.singleElementNoTrailingKinds;
			return into(route.path ?? [], { op: 'and', of: [stamped, lone === undefined ? two : { op: 'or', of: [two, { op: 'is', types: lone.flatMap(typesOf), ...items }] }] });
		}
		if (route.path === undefined) return refuse(route.name, 'its route reaches no slot');
		const last = route.path.at(-1) ?? refuse(route.name, 'its route has no step');
		return into(route.path.slice(0, -1), leafOf(route, last));
	};
	const alternatives = new Map<string, QueryPlan[]>();
	const add = (flag: string, plan: QueryPlan): void => {
		const known = alternatives.get(flag) ?? alternatives.set(flag, []).get(flag)!;
		if (!known.some((other) => JSON.stringify(other) === JSON.stringify(plan))) known.push(plan);
	};
	for (const route of input.slots) if (route.modifier === true) add(route.name, planOf(route));
	const contextual = new Set<string>();
	for (const { modifier: flag, test, placed } of input.claimModifiers) {
		const lowered = test.map((condition) => conditionPlanOf(condition, (why) => refuse(flag, why)));
		if (placed || test.some((condition) => condition.up > 0)) contextual.add(flag);
		else if (!lowered.every(isNative)) refuse(flag, 'its claim compares the node\'s own text, which only a kind with fixed text decides');
		else add(flag, lowered.length === 1 ? lowered[0]! : { op: 'and', of: lowered });
	}
	const plans = new Map<string, QueryPlan | null>();
	for (const [flag, known] of alternatives) {
		if (contextual.has(flag)) refuse(flag, 'it is declared both on the node and by a claim that depends on its context');
		plans.set(flag, known.length === 1 ? known[0]! : { op: 'or', of: known });
	}
	for (const flag of contextual) plans.set(flag, null);
	return plans;
}

export type SlotModifier = SlotModifierTest | SlotModifierRefusal;

export interface SlotModifiersInput {
	readonly nodes: Iterable<AssembledNode>;
	readonly kindsOf: (holder: AssembledNode, slot: AssembledNonterminal) => readonly string[];
	readonly plans: ReadonlyMap<string, ReadonlyMap<string, QueryPlan | null>>;
	readonly typeOf: (kind: string) => number | undefined;
	readonly typesOf: (kind: string) => readonly number[];
}

const isAlways = (plan: QueryPlan): boolean => plan.op === 'and' && plan.of.length === 0;

export interface SlotModifiersRow {
	readonly node: AssembledNode;
	readonly slots: ReadonlyMap<string, ReadonlyMap<string, SlotModifier>>;
}

export function slotModifiersOf({ nodes, kindsOf, plans, typeOf, typesOf }: SlotModifiersInput): Map<number, SlotModifiersRow> {
	const rows = new Map<number, SlotModifiersRow>();
	for (const node of nodes) {
		const storage = storageNodeOf(node);
		if (node.kindId === undefined || storage.slots.length === 0) continue;
		const slots = new Map<string, Map<string, SlotModifier>>();
		for (const slot of storage.slots) {
			const flags = new Map<string, SlotModifierRefusal | { readonly types: Set<number>; readonly kinds: Set<number> }>();
			for (const kind of kindsOf(node, slot)) {
				for (const [flag, plan] of plans.get(kind) ?? []) {
					const held = flags.get(flag) ?? { types: new Set<number>(), kinds: new Set<number>() };
					if ('kind' in held) continue;
					const id = typeOf(kind);
					if (plan === null) {
						if (id !== undefined) flags.set(flag, { kind: id });
						continue;
					}
					if (isAlways(plan)) for (const type of typesOf(kind)) held.types.add(type);
					else if (id !== undefined) held.kinds.add(id);
					flags.set(flag, held);
				}
			}
			const sorted = (ids: Set<number>): readonly number[] => [...ids].sort((a, b) => a - b);
			const tests = [...flags].map(([flag, held]): [string, SlotModifier] => [flag, 'kind' in held ? held : { types: sorted(held.types), kinds: sorted(held.kinds) }]);
			if (tests.length > 0) slots.set(slot.propertyName, new Map(tests.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))));
		}
		if (slots.size === 0) continue;
		const claimed = rows.get(node.kindId);
		if (claimed !== undefined && JSON.stringify([...claimed.slots].map(([k, v]) => [k, [...v]])) !== JSON.stringify([...slots].map(([k, v]) => [k, [...v]])))
			throw new Error(`portable: kind id ${node.kindId} ('${node.kind}') has two slot modifier tables`);
		rows.set(node.kindId, { node, slots });
	}
	return new Map([...rows].sort(([a], [b]) => a - b));
}
