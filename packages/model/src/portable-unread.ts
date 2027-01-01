import type { PortableStep, QueryPlan, QuerySubject, StepAnchor } from '@semmetree/types/query-plan';
import { foldedKindsOf, type PortableBuildArm, type PortableBuildTable, type PortableContainer, type PortableSeat, type PortableSlotRoute, type PortableSlotStep } from './portable-table.ts';

export interface SlotCondition {
	readonly via: readonly PortableStep[];
	readonly plan: QueryPlan<QuerySubject>;
}

export interface SlotClaim {
	readonly path: string;
	readonly test: readonly SlotCondition[];
	readonly refinedBy: readonly number[];
}

export const slotClaimsOf = (entries: readonly (Omit<SlotClaim, 'refinedBy'> & { readonly refines?: readonly string[] })[]): readonly SlotClaim[] =>
	entries.map(({ path, test }) => ({
		path,
		test: test.map(({ via, plan }) => ({ via, plan })),
		refinedBy: entries.flatMap(({ refines }, by) => (refines?.includes(path) === true ? [by] : []))
	}));

export const onlyPathOf = (claims: readonly SlotClaim[]): string | undefined => (claims.length === 1 && claims[0]!.test.length === 0 ? claims[0]!.path : undefined);

export interface SeatFacts {
	readonly folds: Readonly<Record<number, readonly number[]>>;
	readonly arms: readonly PortableBuildArm[];
	readonly slotsOf: (kind: number) => readonly string[];
	readonly kindsIn: (kind: number, accessor: string) => readonly number[];
	readonly single: (kind: number, accessor: string) => boolean;
	readonly numberOf: (kind: number, accessor: string) => number | undefined;
	readonly shownIn: (kind: number, accessor: string, held: number) => number;
	readonly claimsOf: (kind: number) => readonly SlotClaim[];
	readonly tellsText: (kind: number) => boolean;
	readonly readWhole: (kind: number) => boolean;
}

export const slotFactsOf = (slots: PortableBuildTable['slots'] = {}): Pick<SeatFacts, 'slotsOf' | 'kindsIn' | 'numberOf' | 'shownIn' | 'single'> => ({
	slotsOf: (kind) => Object.keys(slots[kind] ?? {}),
	kindsIn: (kind, accessor) => slots[kind]?.[accessor]?.kinds ?? [],
	numberOf: (kind, accessor) => slots[kind]?.[accessor]?.number,
	shownIn: (kind, accessor, held) => slots[kind]?.[accessor]?.shows?.[held] ?? held,
	single: (kind, accessor) => slots[kind]?.[accessor] !== undefined && slots[kind][accessor].many !== true
});

export interface PendingSeat {
	readonly seat: PortableSeat;
	readonly containers: readonly PortableContainer[];
}

export type UnreadCheck = { readonly accessor: string } & (
	| { readonly lost: true }
	| { readonly tokens: readonly number[] }
	| { readonly several: readonly number[] | true; readonly slot: string }
	| { readonly within: readonly UnreadCase[]; readonly anchor?: StepAnchor }
);

export interface UnreadCase {
	readonly kind: number;
	readonly checks?: readonly UnreadCheck[];
	readonly unlessClaimed?: true;
}

interface Taking {
	readonly steps: readonly PortableSlotStep[];
	readonly pending?: readonly PendingSeat[];
	readonly contents?: Readonly<Record<number, string>>;
	readonly reads?: readonly number[];
	readonly one?: string;
	readonly tokens?: readonly number[];
}

interface Known {
	readonly holding: readonly (readonly SlotCondition[])[];
	readonly failing: readonly SlotCondition[];
}

interface HeldItems {
	readonly kinds: readonly number[];
	readonly single: boolean;
}

interface Taken {
	readonly enters: readonly Taking[];
	readonly unlessClaimed?: true;
}

const enterable = (seat: PortableSeat, containers: readonly PortableContainer[], either: boolean): readonly PendingSeat[] =>
	either && containers[0]?.builder !== undefined
		? [
				{ seat, containers },
				{ seat, containers: containers.slice(1) }
			]
		: [{ seat, containers }];

export const seatChainOf = (seat: PortableSeat): readonly PortableContainer[] =>
	(seat.within ?? []).flatMap((container): PortableContainer[] => [...(container.through ?? []).map((key) => ({ key })), container]);

export const pendingSeatsOf = (seats: readonly PortableSeat[]): readonly PendingSeat[] => seats.flatMap((seat) => enterable(seat, seatChainOf(seat), true));

export const containerSeatsOf = (seats: readonly PortableSeat[]): readonly PendingSeat[] => seats.flatMap((seat) => seatChainOf(seat).map((_, i, chain) => ({ seat, containers: chain.slice(i) })));

export const directSeatsOf = (pending: readonly PendingSeat[]): readonly PortableSeat[] => pending.flatMap(({ seat, containers }) => (containers.length === 0 ? [seat] : []));

export const seatKeysOf = (pending: readonly PendingSeat[]): readonly string[] => [...new Set(pending.flatMap(({ containers }) => (containers.length === 0 ? [] : [containers[0]!.key])))];

const toldPresets = (arm: Pick<PortableBuildArm, 'presets'>) => arm.presets.filter((preset) => preset.steps.length > 0 && (preset.text !== undefined || preset.kind !== undefined));

const numberSlots = ({ numeric }: Pick<PortableBuildArm, 'numeric'>): readonly string[] =>
	numeric === undefined ? [] : Array.isArray(numeric) ? numeric : Object.values(numeric).filter((key): key is string => typeof key === 'string');

const armRoutes = (arm: PortableBuildArm): readonly PortableSlotRoute[] => [...arm.slots, ...(arm.readOnly ?? [])];

export const armReadsSlots = (arm: PortableBuildArm): ReadonlySet<string> => new Set([...[...armRoutes(arm), ...arm.presets].flatMap(({ steps }) => steps.slice(0, 1).map(({ key }) => key)), ...numberSlots(arm)]);

const endsInTokens = ({ steps, tokens }: Taking): boolean => tokens !== undefined && steps.length === 1;

export interface SeatReads {
	readonly heldIn: (pending: readonly PendingSeat[], kind: number) => 'always' | 'claimed' | undefined;
	readonly keysIn: (pending: readonly PendingSeat[], kind: number) => readonly string[];
	readonly enteredBy: (pending: readonly PendingSeat[], kind: number, key: string) => readonly PendingSeat[];
	readonly passesWhole: (pending: readonly PendingSeat[], kind: number, key: string) => boolean;
	readonly kindsReached: (root: number, steps: readonly PortableSlotStep[]) => readonly number[];
	readonly unreadInArm: (path: string, arm: PortableBuildArm, others?: readonly PortableSlotRoute[]) => readonly UnreadCheck[];
	readonly unreadInContainer: (kind: number, pending: readonly PendingSeat[]) => readonly UnreadCheck[];
	readonly unreadBeside: (kind: number, key: string, held: readonly PortableSlotRoute[]) => readonly UnreadCheck[];
}

export function seatReadsOf(facts: SeatFacts): SeatReads {
	const { folds, slotsOf, kindsIn, numberOf, shownIn, single, claimsOf, tellsText, readWhole } = facts;
	const armed = new Set(facts.arms.map((arm) => arm.kind));
	const builtBy = Map.groupBy(facts.arms, (arm) => arm.builder);
	const { isAmong, membersOf } = foldedKindsOf(folds);
	const holdsUnopened = ({ kinds, refined = [] }: PortableSeat, kind: number): boolean => membersOf(kind).some((member) => kinds.includes(member) && !refined.includes(member));
	const heldIn: SeatReads['heldIn'] = (pending, kind) => {
		const seats = directSeatsOf(pending).filter((seat) => isAmong(kind, seat.kinds) && !pending.some((other) => other.seat === seat && other.containers[0]?.sets?.kind === kind));
		if (seats.some((seat) => holdsUnopened(seat, kind))) return 'always';
		return seats.length > 0 && claimsOf(kind).length > 0 ? 'claimed' : undefined;
	};
	const keysIn: SeatReads['keysIn'] = (pending, kind) => {
		const slots = slotsOf(kind);
		return seatKeysOf(pending).filter((key) => slots.includes(key));
	};
	const enteredBy: SeatReads['enteredBy'] = (pending, kind, key) => pending.flatMap(({ seat, containers }) => (containers[0]?.key === key ? enterable(seat, containers.slice(1), !single(kind, key)) : []));
	const passesWhole: SeatReads['passesWhole'] = (pending, kind, key) => readWhole(kind) && pending.some(({ seat, containers }) => containers.length === 1 && containers[0]!.key === key && isAmong(kind, [seat.at[0]]));
	const kindsReached: SeatReads['kindsReached'] = (root, steps) =>
		steps.reduce<readonly number[]>(
			(from, step) => [...new Set(from.flatMap((kind) => (slotsOf(kind).includes(step.key) ? kindsIn(kind, step.key) : [])))].filter((kind) => step.kinds === undefined || isAmong(kind, step.kinds)).sort((a, b) => a - b),
			[root]
		);

	const takingOf = (route: PortableSlotRoute): Taking => ({
		steps: route.steps,
		pending: pendingSeatsOf(route.seats),
		contents: Object.assign({}, ...route.seats.map((seat) => seat.contents)) as Readonly<Record<number, string>>,
		...(route.reads === undefined ? {} : { reads: route.reads }),
		...(route.list === false && !route.seats.some((seat) => seat.count === true) ? { one: route.steps.at(-1)!.key } : {})
	});
	const takenFrom = (kind: number, taking: Taking): Taken | undefined => {
		const { steps, pending, contents, reads, one } = taking;
		const { empty, kinds } = steps[0]!;
		if (empty !== undefined && builtBy.get(empty)?.some((arm) => arm.kind === kind) === true) return { enters: [] };
		if (kinds !== undefined && !isAmong(kind, kinds)) return undefined;
		if (steps.length > 1) return slotsOf(kind).includes(steps[1]!.key) ? { enters: [{ ...taking, steps: steps.slice(1) }] } : undefined;
		if (pending === undefined) return { enters: [] };
		const read = reads?.includes(kind) !== false;
		const content = contents?.[kind];
		if (read && content !== undefined) return { enters: [{ steps: [{ key: content }] }], ...(armed.has(kind) ? { unlessClaimed: true as const } : {}) };
		const held = heldIn(pending, kind);
		const keys = held === 'always' ? [] : keysIn(pending, kind);
		if (keys.length === 0 || keys.some((key) => passesWhole(pending, kind, key))) return read ? { enters: [] } : undefined;
		return {
			enters: keys.map((key) => ({
				steps: [{ key }],
				pending: enteredBy(pending, kind, key),
				...(contents === undefined ? {} : { contents }),
				...(read ? {} : { reads: reads! }),
				...(one === undefined ? {} : { one })
			})),
			...(held === 'claimed' ? { unlessClaimed: true as const } : {})
		};
	};

	const told = (held: HeldItems, plan: QueryPlan<QuerySubject>, holds: boolean, about: (subject: QueryPlan<QuerySubject>) => boolean): HeldItems => {
		switch (plan.op) {
			case 'not':
				return told(held, plan.of, !holds, about);
			case 'and':
				return holds ? plan.of.reduce((at, one) => told(at, one, true, about), held) : held;
			case 'or':
				return holds ? held : plan.of.reduce((at, one) => told(at, one, false, about), held);
			case 'present':
				return !holds && about(plan) ? { ...held, kinds: [] } : held;
			case 'absent':
				return holds && about(plan) ? { ...held, kinds: [] } : held;
			case 'count':
				return holds || plan.min > 2 || !about(plan) ? held : { kinds: plan.min < 2 ? [] : held.kinds, single: true };
			case 'is':
				if (!about(plan) || (holds && !held.single)) return held;
				return { ...held, kinds: held.kinds.filter((kind) => (holds ? isAmong(kind, plan.types) : !plan.types.includes(kind) || folds[kind] !== undefined)) };
			default:
				return held;
		}
	};
	const heldAt = (known: Known, kind: number, accessor: string): HeldItems => {
		const number = numberOf(kind, accessor);
		const here = (subject: object): boolean => 'slots' in subject && (subject.slots as Readonly<Record<number, number>>)[kind] === number;
		const narrowed = (held: HeldItems, { via: [step, ...deeper], plan }: SlotCondition, holds: boolean): HeldItems => {
			if (step === undefined) return told(held, plan, holds, here);
			if (!here(step)) return held;
			const at = holds && step.anchor === 'only' ? { ...held, single: true } : held;
			return deeper.length > 0 ? at : told(at, plan, holds, (subject) => 'self' in subject);
		};
		const possible = known.failing.reduce((held, condition) => narrowed(held, condition, false), { kinds: kindsIn(kind, accessor), single: single(kind, accessor) });
		const ways = known.holding.map((test) => test.reduce((held, condition) => narrowed(held, condition, true), possible));
		return ways.length === 0 ? possible : { kinds: possible.kinds.filter((held) => ways.some((way) => way.kinds.includes(held))), single: ways.every((way) => way.single) };
	};
	const knownIn = (known: Known, kind: number, accessor: string, held: number, unclaimed: boolean): Known => {
		const number = numberOf(kind, accessor);
		const alone = single(kind, accessor);
		const deeper = (only: boolean) => ({ via: [step, ...via], plan }: SlotCondition): readonly SlotCondition[] => (step !== undefined && step.slots[kind] === number && (alone || (only && step.anchor === 'only')) ? [{ via, plan }] : []);
		return {
			holding: known.holding.map((test) => test.flatMap(deeper(true))),
			failing: [...known.failing.flatMap(deeper(false)), ...(unclaimed ? claimsOf(held).flatMap(({ test }) => (test.length === 1 ? test : [])) : [])]
		};
	};

	const severalChecks = (accessor: string, takings: readonly Taking[], { kinds, single: alone }: HeldItems): readonly UnreadCheck[] => {
		if (alone) return [];
		return takings.flatMap((taking): readonly UnreadCheck[] => {
			const { anchor } = taking.steps[0]!;
			if (taking.one === undefined || (anchor !== undefined && anchor !== 'rest')) return [];
			const only = kinds.filter((held) => takenFrom(held, taking) !== undefined && !takings.some((other) => other.one === undefined && takenFrom(held, other) !== undefined));
			return only.length === 0 ? [] : [{ accessor, several: only.length === kinds.length || only, slot: taking.one }];
		});
	};
	const slotChecks = (kind: number, accessor: string, reached: readonly Taking[], known: Known): readonly UnreadCheck[] => {
		const [ending, takings] = [reached.filter(endsInTokens), reached.filter((taking) => !endsInTokens(taking))];
		const tokens = [...new Set(ending.flatMap((taking) => taking.tokens ?? []))].sort((a, b) => a - b);
		return [...(tokens.length === 0 ? [] : [{ accessor, tokens }]), ...(takings.length === 0 ? [] : contentChecks(kind, accessor, takings, known))];
	};
	const contentChecks = (kind: number, accessor: string, takings: readonly Taking[], known: Known): readonly UnreadCheck[] => {
		const anchors = new Set(takings.map(({ steps }) => steps[0]!.anchor));
		if (anchors.has('last')) throw new Error(`portable: a route takes the last item of ${accessor}, whose others the reader doesn't check yet`);
		const places: readonly (StepAnchor | undefined)[] = anchors.has('first') || anchors.has('rest') ? ['first', 'rest'] : [undefined];
		const items = heldAt(known, kind, accessor);
		return [
			...severalChecks(accessor, takings, items),
			...places.flatMap((place): readonly UnreadCheck[] => {
				const here = place === undefined ? takings : takings.filter(({ steps }) => steps[0]!.anchor === undefined || steps[0]!.anchor === place);
				const within = here.length === 0 ? [] : items.kinds.flatMap((held) => unreadCase(held, shownIn(kind, accessor, held), here, (unclaimed) => knownIn(known, kind, accessor, held, unclaimed)));
				return within.length === 0 ? [] : [{ accessor, within, ...(place === undefined ? {} : { anchor: place }) }];
			})
		];
	};
	const unreadCase = (kind: number, shown: number, takings: readonly Taking[], knownHere: (unclaimed: boolean) => Known): readonly UnreadCase[] => {
		const taken = takings.flatMap((taking) => takenFrom(kind, taking) ?? []);
		if (taken.length === 0) return tellsText(kind) ? [{ kind }] : [];
		if (taken.some(({ enters, unlessClaimed }) => enters.length === 0 && unlessClaimed !== true)) return [];
		const unlessClaimed = taken.some((one) => one.unlessClaimed === true);
		const checks = nodeChecks(shown, taken.flatMap(({ enters }) => enters), knownHere(unlessClaimed));
		return checks.length === 0 ? [] : [{ kind, checks, ...(unlessClaimed ? { unlessClaimed: true as const } : {}) }];
	};
	const nodeChecks = (kind: number, enters: readonly Taking[], known: Known): readonly UnreadCheck[] => {
		const takings = Map.groupBy(enters, ({ steps }) => steps[0]!.key);
		return slotsOf(kind).flatMap((accessor): readonly UnreadCheck[] => {
			const own = takings.get(accessor);
			if (own !== undefined) return slotChecks(kind, accessor, own, known);
			return heldAt(known, kind, accessor).kinds.some(tellsText) ? [{ accessor, lost: true }] : [];
		});
	};
	const nothingKnown: Known = { holding: [], failing: [] };
	const knownOf = (path: string, kind: number): Known => {
		const claims = claimsOf(kind);
		const own = claims.filter((claim) => claim.path === path);
		const refining = own.length === 0 ? [] : own[0]!.refinedBy.filter((by) => own.every(({ refinedBy }) => refinedBy.includes(by)));
		return { holding: own.map(({ test }) => test), failing: refining.flatMap((by) => (claims[by]!.test.length === 1 ? claims[by]!.test : [])) };
	};
	return {
		heldIn,
		keysIn,
		enteredBy,
		passesWhole,
		kindsReached,
		unreadInArm: (path, arm, others = []) => {
			if (arm.content !== undefined || arm.literal !== undefined || arm.carriesNode === true) return [];
			const takings: readonly Taking[] = [...[...armRoutes(arm), ...others].map(takingOf), ...toldPresets(arm).map(({ steps }) => ({ steps })), ...(arm.unreadTokens ?? []).map(({ steps, kinds }) => ({ steps, tokens: kinds })), ...numberSlots(arm).map((key) => ({ steps: [{ key }] }))];
			const known = knownOf(path, arm.kind);
			return [...Map.groupBy(takings, ({ steps }) => steps[0]!.key)].flatMap(([accessor, own]) => slotChecks(arm.kind, accessor, own, known));
		},
		unreadInContainer: (kind, pending) => nodeChecks(kind, keysIn(pending, kind).map((key) => ({ steps: [{ key }], pending: enteredBy(pending, kind, key) })), nothingKnown),
		unreadBeside: (kind, key, held) => nodeChecks(kind, [{ steps: [{ key }] }, ...held.map(takingOf)], nothingKnown)
	};
}
