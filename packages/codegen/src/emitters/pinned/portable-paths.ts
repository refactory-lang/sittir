import { onlyPathOf, type SlotClaim, type SlotCondition } from '@semmetree/model/portable-unread';
import type { PortableStep, QueryPlan, QuerySubject, SlotSubject, StepAnchor } from '@semmetree/types/query-plan';
import type { PathsEmitInput } from '../inputs/portable-project.ts';
import type { B, Operand, Primary, Statement } from './code.ts';
import type { PinnedKinds } from './engine.ts';
import type { EmitBuilt } from './index.ts';
import { readKitOf } from './portable-read-kit.ts';

type HoldTerm = readonly [hold: number, value: boolean];

const contradicts = (clauses: readonly (readonly HoldTerm[])[]): boolean => {
	const values = new Map<number, boolean>();
	for (let changed = true; changed; ) {
		changed = false;
		for (const clause of clauses) {
			if (clause.some(([hold, value]) => values.get(hold) === value)) continue;
			const open = clause.filter(([hold]) => !values.has(hold));
			if (open.length === 0) return true;
			if (open.length === 1) {
				values.set(open[0]![0], open[0]![1]);
				changed = true;
			}
		}
	}
	return false;
};

interface Reach {
	readonly anchor?: StepAnchor;
	readonly steps: readonly PortableStep[];
	readonly plan: QueryPlan<QuerySubject>;
}

type Input = SlotCondition | { readonly key: string; readonly slot: number; readonly from: SlotSubject; readonly tests: readonly Reach[] };

const ofItems = (plan: QueryPlan<QuerySubject>): QueryPlan<QuerySubject> => {
	if (!('slots' in plan)) return plan;
	const { slots: _slots, ...tested } = plan;
	return { ...tested, self: true } as QueryPlan<QuerySubject>;
};

export function emitPortablePaths(builders: B, input: PathsEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const { t, id, call, str, num, paren, ret, block, when, constant, constantOf, lambda, not, and, bind, kindSetFunctions, scoped, itemsIn, planOf, reachedBy, reachedFrom, moduleOf } = readKitOf(builders, input, input.imports, pin, kinds);
	const exported = (name: string, held: Parameters<typeof constant>[1]) => t.exportStatementDefaultDeclaration({ content: constant(name, held) });

	const inputsOf = (tests: SlotClaim['test'], kind: number): readonly Input[] => {
		const slots = new Map<number, { readonly from: SlotSubject; readonly tests: Reach[] }>();
		const alone: SlotCondition[] = [];
		for (const { via, plan } of tests) {
			const [first, ...steps] = via;
			const from = first ?? (plan.op === 'is' || plan.op === 'eq' || plan.op === 'match' ? ('slots' in plan ? plan : undefined) : undefined);
			const slot = from?.slots[kind];
			if (from === undefined || slot === undefined) {
				alone.push({ via, plan });
				continue;
			}
			const held = slots.get(slot) ?? { from, tests: [] };
			slots.set(slot, held);
			held.tests.push(first === undefined ? { steps, plan: ofItems(plan) } : { ...(first.anchor === undefined ? {} : { anchor: first.anchor }), steps, plan });
		}
		const { stepped = [], beside = [] } = Object.groupBy(alone, ({ plan }) => (plan.op === 'child' ? 'stepped' : 'beside'));
		return [...stepped, ...[...slots].map(([slot, held]) => ({ ...held, slot, key: JSON.stringify(held.tests) })), ...beside];
	};
	const claims = Object.entries(input.entries)
		.map(([kind, entries]) => ({ kind: Number(kind), entries: entries.map((entry) => ({ ...entry, inputs: inputsOf(entry.test, Number(kind)) })) }))
		.filter(({ entries }) => entries.length > 0 && onlyPathOf(entries) === undefined)
		.sort((a, b) => a.kind - b.kind);
	const uses = Map.groupBy(
		claims.flatMap(({ entries }) => entries.flatMap(({ inputs }) => inputs.flatMap((held) => ('key' in held ? [held.key] : [])))),
		(key) => key
	);
	const shared = new Map<string, Operand>();
	const sharedFunctions: Statement[] = [];
	const heldOf = (held: Input, kind: number): Operand => {
		if (!('key' in held)) return planOf(held.plan, reachedBy(held.via, kind));
		const testing = (items: Primary): Operand => and(held.tests.map(({ anchor, steps, plan }) => paren(planOf(plan, reachedFrom(items, anchor, steps)))));
		const items = bind(`node_${input.querySlots[kind]!.find(([, slot]) => slot === held.slot)![0]}_items`, () => itemsIn('node', held.from, kind));
		if (uses.get(held.key)!.length === 1) return testing(items);
		let test = shared.get(held.key);
		if (test === undefined) {
			const body = testing(id('items'));
			test = constantOf(body) === undefined ? id(`holds${sharedFunctions.length}`) : body;
			shared.set(held.key, test);
			if (test !== body) sharedFunctions.push(constant(`holds${sharedFunctions.length}`, lambda(body, 'items')));
		}
		return constantOf(test) === undefined ? call(test as Primary, items) : test;
	};

	const pathFunctionOf = ({ kind, entries }: (typeof claims)[number], body: Statement[]) => {
		const known = new Map<number, Operand>();
		const holdOf = (i: number): Operand => {
			let held = known.get(i);
			if (held === undefined) {
				held = and(entries[i]!.inputs.map((test) => paren(heldOf(test, kind))));
				if (constantOf(held) === undefined) held = bind(`held${i}`, () => held!);
				known.set(i, held);
			}
			return held;
		};
		const termsOf = (entry: SlotClaim, i: number): HoldTerm[] | undefined => {
			const terms: HoldTerm[] = [];
			for (const [hold, value] of [[i, true] as const, ...entry.refinedBy.map((j) => [j, false] as const)]) {
				const known = constantOf(holdOf(hold));
				if (known === undefined) terms.push([hold, value]);
				else if (known !== value) return undefined;
			}
			return terms;
		};
		const ruledOut: HoldTerm[][] = [];
		let settled = false;
		for (const [i, entry] of entries.entries()) {
			const found = termsOf(entry, i);
			if (found === undefined || contradicts([...ruledOut, ...found.map((term) => [term])])) continue;
			const terms = found.reduce<HoldTerm[]>(
				(kept, term, at) => (contradicts([...ruledOut, ...[...kept, ...found.slice(at + 1)].map((other) => [other]), [[term[0], !term[1]]]]) ? kept : [...kept, term]),
				[]
			);
			if (terms.length === 0) {
				body.push(ret(str(entry.path)));
				settled = true;
				break;
			}
			body.push(when(and(terms.map(([hold, value]) => (value ? holdOf(hold) : not(holdOf(hold))))), ret(str(entry.path))));
			ruledOut.push(terms.map(([hold, value]): HoldTerm => [hold, !value]));
		}
		return exported(`pathOf${kind}`, lambda(block(...body, ...(settled ? [] : [ret(id('undefined'))])), 'node'));
	};
	const pathFunctions = claims.map((claim) => {
		const body: Statement[] = [];
		return scoped(body, () => pathFunctionOf(claim, body));
	});
	const fixedText = exported(
		'fixedText',
		lambda(
			block(
				t.switchStatement({
					value: paren(id('kind')),
					body: t.switchBody(
						...Object.entries(input.fixedText)
							.sort(([a], [b]) => Number(a) - Number(b))
							.map(([kind, text]) => t.switchCase({ labels: num(Number(kind)), statements: [ret(str(text))] })),
						t.switchDefault({ statements: [ret(id('undefined'))] })
					)
				})
			),
			'kind'
		)
	);
	return { root: moduleOf([fixedText, ...kindSetFunctions, ...sharedFunctions, ...pathFunctions]), diagnostics: [] };
}
