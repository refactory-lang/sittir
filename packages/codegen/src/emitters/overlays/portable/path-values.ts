import type { ModifierPlans, PortableReadTable } from '@semmetree/model/portable-read-table';
import type { SlotClaim, SlotCondition } from '@semmetree/model/portable-unread';
import type { ItemPlace, PortableStep, QueryPlan, QuerySubject, SlotSubject } from '@semmetree/types/query-plan';
import { portablePathHasFacts } from '../../../bindings/read-entries.ts';
import { emitShapeFailure } from '../../../compiler/diagnostics/emit-diagnostics.ts';
import { conditionPlanOf, isNative, type Refuse } from './modifiers.ts';

export type HoldsOne = (subject: SlotSubject) => boolean;

type Conditions = ReadonlySet<SlotCondition>;

interface ClaimRow {
	readonly holds: Conditions;
	readonly kept: boolean;
}

interface TakenRow {
	readonly holds: Conditions;
	readonly unless: readonly Conditions[];
}

type Plan = QueryPlan<QuerySubject>;

const sameJson = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

const subjectOf = (plan: Plan): unknown => ['slots' in plan ? plan.slots : null, 'at' in plan ? plan.at : null];

const holdsOneAt = ({ anchor, at, slots }: PortableStep & ItemPlace, holdsOne: HoldsOne): boolean => at !== undefined || (anchor !== undefined && anchor !== 'rest') || holdsOne({ slots });

const denies = (a: SlotCondition, b: SlotCondition): boolean => a.plan.op === 'not' && sameJson(a.plan.of, b.plan);

function areApart(a: SlotCondition, b: SlotCondition, holdsOne: HoldsOne): boolean {
	if (!sameJson(a.via, b.via)) return false;
	if (denies(a, b) || denies(b, a)) return true;
	if (!a.via.every((step) => holdsOneAt(step, holdsOne)) || !sameJson(subjectOf(a.plan), subjectOf(b.plan))) return false;
	const ops = [a.plan.op, b.plan.op];
	if (ops.includes('absent')) return ops.some((op) => op === 'present' || op === 'eq' || op === 'match' || op === 'is');
	if ('slots' in a.plan && !('at' in a.plan && a.plan.at !== undefined) && !holdsOne(a.plan)) return false;
	if (a.plan.op === 'eq' && b.plan.op === 'eq') return a.plan.text !== b.plan.text;
	return a.plan.op === 'is' && b.plan.op === 'is' && new Set(a.plan.types).isDisjointFrom(new Set(b.plan.types));
}

function looksInto({ via, plan }: SlotCondition, held: SlotCondition): boolean {
	if (held.plan.op !== 'is' || !('slots' in held.plan) || plan.op === 'not' || plan.op === 'and' || plan.op === 'or' || via.length <= held.via.length || !sameJson(via.slice(0, held.via.length + 1), [...held.via, { slots: held.plan.slots }])) return false;
	const next = via[held.via.length + 1] ?? ('slots' in plan ? plan : undefined);
	const types = new Set(held.plan.types);
	return next !== undefined && Object.keys(next.slots).every((kind) => types.has(Number(kind)));
}

interface Reasoning {
	readonly apart: (a: Conditions, b: Conditions) => boolean;
	readonly implied: (conditions: Conditions, ...by: readonly Conditions[]) => boolean;
	readonly rest: (conditions: Conditions, known: Conditions) => Conditions;
}

function reasoningOver(conditions: readonly SlotCondition[], holdsOne: HoldsOne): Reasoning {
	const against = new Map(conditions.map((one) => [one, new Set(conditions.filter((other) => areApart(one, other, holdsOne)))]));
	const grounds = new Map(conditions.map((one) => [one, [one, ...conditions.filter((other) => looksInto(other, one))]]));
	const follows = (one: SlotCondition, by: readonly Conditions[]): boolean => grounds.get(one)!.some((ground) => by.some((known) => known.has(ground)));
	return {
		apart: (a, b) => [...a].some((one) => !against.get(one)!.isDisjointFrom(b)),
		implied: (held, ...by) => [...held].every((one) => follows(one, by)),
		rest: (held, known) => new Set([...held].filter((one) => !follows(one, [known]) && !grounds.get(one)!.slice(1).some((ground) => held.has(ground))))
	};
}

function refinersFirst(refinedBy: readonly (readonly number[])[]): readonly number[] {
	const placed = new Set<number>();
	const place = (at: number): void => {
		if (placed.has(at)) return;
		for (const by of refinedBy[at]!) place(by);
		placed.add(at);
	};
	for (const at of refinedBy.keys()) place(at);
	return [...placed];
}

const withoutCovered = <R>(rows: readonly R[], sizeOf: (row: R) => number, covers: (wider: R, row: R) => boolean): readonly R[] =>
	rows.toSorted((a, b) => sizeOf(a) - sizeOf(b)).reduce<readonly R[]>((kept, row) => (kept.some((wider) => covers(wider, row)) ? kept : [...kept, row]), []);

type ChildPlan = Extract<Plan, { readonly op: 'child' }>;

function childOf(plan: Plan): ChildPlan | undefined {
	const child = plan.op === 'not' ? plan.of : plan;
	return child.op === 'child' && child.same === undefined ? child : undefined;
}

const stepOf = ({ slots, anchor, at }: ChildPlan): string => JSON.stringify([slots, anchor, at]);

function joined(op: 'and' | 'or', plans: readonly Plan[], holdsOne: HoldsOne): Plan {
	const parts = [...new Map(plans.flatMap((plan) => (plan.op === op ? plan.of : [plan])).map((plan) => [JSON.stringify(plan), plan])).values()];
	const entered = [...Map.groupBy(parts.filter((plan) => childOf(plan) !== undefined), (plan) => stepOf(childOf(plan)!)).values()].flatMap((group): readonly Plan[] => {
		const step = childOf(group[0]!)!;
		const within = (inner: 'and' | 'or', of: readonly Plan[]): Plan => ({ ...step, of: joined(inner, of, holdsOne) });
		const [held, denied] = [group.filter((plan) => plan.op === 'child'), group.filter((plan) => plan.op === 'not')];
		const insideOf = (from: readonly Plan[]): readonly Plan[] => from.map((plan) => childOf(plan)!.of);
		if (op === 'or') return [...(held.length === 0 ? [] : [within('or', insideOf(held))]), ...denied];
		if (held.length > 0 && holdsOneAt(step, holdsOne)) return [within('and', [...insideOf(held), ...insideOf(denied).map((of): Plan => ({ op: 'not', of }))])];
		return [...held, ...(denied.length === 0 ? [] : [{ op: 'not', of: within('or', insideOf(denied)) } as const])];
	});
	const of = [...parts.filter((plan) => childOf(plan) === undefined), ...entered];
	return of.length === 1 ? of[0]! : { op, of };
}

const isSame = (a: Conditions, b: Conditions): boolean => a.size === b.size && a.isSubsetOf(b);

const missingIn = (from: readonly Conditions[], other: readonly Conditions[]): readonly Conditions[] => from.filter((one) => !other.some((same) => isSame(one, same)));

interface FactoredRow {
	readonly either: readonly Conditions[];
	readonly unless: readonly Conditions[];
}

function factored(rows: readonly FactoredRow[]): readonly FactoredRow[] {
	for (const [at, row] of rows.entries())
		for (const other of rows.slice(at + 1)) {
			const [own, its] = [missingIn(row.either, other.either), missingIn(other.either, row.either)];
			if (own.length !== 1 || its.length !== 1 || row.unless.length !== other.unless.length || missingIn(row.unless, other.unless).length > 0) continue;
			const merged = { ...row, either: row.either.map((one) => (one === own[0] ? one.union(its[0]!) : one)) };
			return factored(rows.flatMap((one) => (one === other ? [] : [one === row ? merged : one])));
		}
	return rows;
}

function sharedIn(rows: readonly FactoredRow[]): Conditions | undefined {
	const all = rows.flatMap(({ unless }) => unless);
	const rowsOf = new Map(all.map((one) => [one, all.filter((other) => isSame(one, other)).length]));
	const [most] = [...rowsOf].toSorted(([, a], [, b]) => b - a);
	return most !== undefined && most[1] > 1 ? most[0] : undefined;
}

function planOfRows(given: readonly FactoredRow[], planOf: (condition: SlotCondition) => Plan, holdsOne: HoldsOne): Plan {
	const rows = factored(given);
	const any = (plans: readonly Plan[]): Plan => joined('or', plans, holdsOne);
	const all = (plans: readonly Plan[]): Plan => joined('and', plans, holdsOne);
	const denied = (conditions: Conditions): Plan => ({ op: 'not', of: all([...conditions].map(planOf)) });
	const shared = sharedIn(rows);
	if (shared === undefined) return any(rows.map(({ either, unless }) => all([...either.map((conditions) => any([...conditions].map(planOf))), ...unless.map(denied)])));
	const { behind = [], beside = [] } = Object.groupBy(rows, ({ unless }) => (unless.some((one) => isSame(one, shared)) ? 'behind' : 'beside'));
	const within = behind.map(({ either, unless }) => ({ either, unless: unless.filter((one) => !isSame(one, shared)) }));
	return any([planOfRows(beside, planOf, holdsOne), all([denied(shared), planOfRows(within, planOf, holdsOne)])]);
}

const NOTHING: Conditions = new Set();

export interface Asked {
	readonly holdsOne: HoldsOne;
	readonly refuse: Refuse;
}

export function pathValuePlan(claims: readonly SlotClaim[], keeps: (path: string) => boolean, { holdsOne, refuse }: Asked): Plan {
	const known = new Map(claims.flatMap(({ test }) => test.map((condition) => [JSON.stringify(condition), condition] as const)));
	const { apart, implied, rest } = reasoningOver([...known.values()], holdsOne);
	const rows = claims.map(({ path, test }): ClaimRow => ({ kept: keeps(path), holds: new Set(test.map((condition) => known.get(JSON.stringify(condition))!)) }));
	const order = refinersFirst(claims.map(({ refinedBy }, at) => refinedBy.filter((by) => !apart(rows[at]!.holds, rows[by]!.holds))));
	const placeIn = new Map(order.map((at, place) => [at, place]));
	const undecided = rows.some((row, at) =>
		rows.some((later, i) => {
			if (i <= at || placeIn.get(i)! > placeIn.get(at)! || row.kept === later.kept || apart(row.holds, later.holds)) return false;
			return ![...claims[at]!.refinedBy, ...claims[i]!.refinedBy].some((by) => implied(rows[by]!.holds, row.holds, later.holds));
		})
	);
	if (undecided) return refuse('two claims can hold of one node, and neither refines the other');
	const inOrder = order.map((at) => rows[at]!);
	const taken = inOrder.flatMap(({ kept, holds }, place): TakenRow[] => {
		if (!kept) return [];
		const ahead = inOrder.slice(0, place).filter((other, i) => !other.kept && !apart(other.holds, holds) && !inOrder.slice(0, i).some((earlier) => earlier.kept && implied(earlier.holds, other.holds, holds)));
		const unless = withoutCovered(ahead.map((other) => rest(other.holds, holds)), ({ size }) => size, (wider, other) => implied(wider, other));
		return unless.some(({ size }) => size === 0) ? [] : [{ holds: rest(holds, NOTHING), unless }];
	});
	const covers = (wider: TakenRow, row: TakenRow): boolean =>
		implied(wider.holds, row.holds) && wider.unless.every((other) => apart(other, row.holds) || row.unless.some((ruledOut) => implied(ruledOut, other, row.holds)));
	const kept = withoutCovered(taken, ({ holds, unless }) => holds.size + unless.reduce((sum, { size }) => sum + size, 0), covers);
	return planOfRows(kept.map(({ holds, unless }) => ({ either: [...holds].map((one) => new Set([one])), unless })), (condition) => conditionPlanOf(condition, refuse), holdsOne);
}

export interface PathValueInput {
	readonly claims: ReadonlyMap<number, readonly SlotClaim[]>;
	readonly placed: ReadonlyMap<number, readonly string[]>;
	readonly valuesOf: (path: string) => { readonly kind: string; readonly names: readonly string[] };
	readonly holdsOne: HoldsOne;
}

export function pathValuePlansOf({ claims, placed, valuesOf, holdsOne }: PathValueInput): Readonly<Record<number, ModifierPlans>> {
	const pathsOf = (id: number): readonly string[] => [...(claims.get(id) ?? []).map(({ path }) => path), ...(placed.get(id) ?? [])];
	const ids = [...new Set([...claims.keys(), ...placed.keys()])].sort((a, b) => a - b);
	const read = ids.flatMap(pathsOf).map(valuesOf);
	const namesAt = (path: string): readonly string[] => {
		const { kind } = valuesOf(path);
		return read.flatMap((values) => (kind === values.kind || kind.startsWith(`${values.kind}.`) ? values.names : []));
	};
	const planOf = (id: number, name: string): QueryPlan | null => {
		const keeps = (path: string): boolean => portablePathHasFacts(`${valuesOf(path).kind}.${name}`, path);
		if (placed.get(id)?.some(keeps) === true) return null;
		const refuse = (why: string): never => {
			throw emitShapeFailure({ code: 'portable-modifier-untestable', message: `cannot test ${name}, which the path of kind ${id} keeps: ${why}`, details: { modifier: name, why } });
		};
		const plan = pathValuePlan(claims.get(id) ?? [], keeps, { holdsOne, refuse });
		return isNative(plan) ? plan : refuse("a claim compares the node's own text");
	};
	return Object.fromEntries(
		ids.flatMap((id) => {
			const names = [...new Set(pathsOf(id).flatMap(namesAt))].sort();
			return names.length === 0 ? [] : [[id, Object.fromEntries(names.map((name) => [name, planOf(id, name)]))] as const];
		})
	);
}

function either(a: QueryPlan, b: QueryPlan): QueryPlan {
	const of = [a, b].flatMap((plan) => (plan.op === 'or' ? plan.of : [plan]));
	return of.length === 1 ? of[0]! : { op: 'or', of };
}

export const withPathValues = (listed: ModifierPlans = {}, kept: ModifierPlans = {}): ModifierPlans =>
	Object.fromEntries([
		...Object.entries(listed),
		...Object.entries(kept).map(([name, plan]): [string, QueryPlan | null] => {
			const own = listed[name];
			return [name, own === undefined || plan === null ? plan : own === null ? null : either(own, plan)];
		})
	]);

export const askedPlansOf = ({ modifiers, pathValues }: Pick<PortableReadTable, 'modifiers' | 'pathValues'>): PortableReadTable['modifiers'] =>
	Object.fromEntries([...new Set([...Object.keys(modifiers), ...Object.keys(pathValues)])].map((kind) => [kind, withPathValues(modifiers[Number(kind)], pathValues[Number(kind)])]));
