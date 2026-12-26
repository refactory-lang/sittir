import { describe, expect, it } from 'vitest';
import type { QueryPlan } from '@sittir/types';
import typescript from '../src/index.ts';
import { hooks } from '../src/api.ts';
import { createEngine } from '@sittir/common';
import { nodeAddressOf, treeOf } from '../../common/src/utils.ts';
import { routeReadOf } from '../../common/src/record-view.ts';
import { conditionReads, readRowsOf } from '../../common/tests/support/probed.ts';
import { slotSubjects } from '../../common/tests/support/slot-subjects.ts';

const ts = await createEngine(typescript);

describe('a boolean slot compared after a type-guard filter', () => {
	const root = ts.parse('export type * from "a";\nexport * from "b";\n');
	const guarded = () => root.$query().$descendants.filter(ts.is.exportStatementDefaultFrom);
	const ofType = () => root.$query().$descendants.ofType(ts.kinds.ExportStatementDefaultFrom);
	const count = (view: Iterable<unknown>) => [...view].length;

	it('selects what the ofType query selects, for eq(true) and eq(false)', () => {
		expect(count(ofType().where((c) => c.typeOnly.eq(true)))).toBe(1);
		expect(count(guarded().where((c) => c.typeOnly.eq(true)))).toBe(count(ofType().where((c) => c.typeOnly.eq(true))));
		expect(count(guarded().where((c) => c.typeOnly.eq(false)))).toBe(count(ofType().where((c) => c.typeOnly.eq(false))));
	});

	it('refuses a wrong form when the view runs, naming the kind and the slot', () => {
		const loose = guarded().where((c) => {
			// @ts-expect-error the runtime rejects a token string in a boolean comparison
			return c.typeOnly.eq('type');
		});
		expect(() => [...loose]).toThrow(/export_statement_default_from\.typeOnly/);
	});
});

describe.each(['arena', 'object'] as const)('a keyword over the forms of an export, in %s storage', async (nodeStorage) => {
	using engine = await createEngine(typescript, { nodeStorage });
	const root = engine.parse('export type * from "a";\nexport * from "b";\nexport default c;\n');
	const forms = [...root.$query().statements] as readonly { readonly $type: number }[];
	const subject = slotSubjects(hooks.querySlots);
	const typeOnly = subject(ts.kinds.ExportStatementDefaultFrom, 'typeOnly');
	const set: QueryPlan = { op: 'present', ...typeOnly };
	const plans: readonly QueryPlan[] = [set, { op: 'absent', ...typeOnly }, { op: 'not', of: set }];
	const answers = [
		['there, and set', [true, false, false]],
		['there, and not set', [false, true, true]],
		['not on this form', [false, false, true]]
	] as const;
	const read = forms.map((node) => ({
		native: plans.map((plan) => treeOf(node)!.query!.planHolds([nodeAddressOf(node as never)!], plan, routeReadOf(node))[0]),
		javascript: plans.map((plan) => conditionReads(readRowsOf('typescript', hooks.querySlots), node, { up: 0, via: [], plan }))
	}));

	it.each(answers)('%s: eq(true), eq(false) and eq(true).not() answer %j', (label, expected) => {
		const row = answers.findIndex(([name]) => name === label);
		expect(read[row]).toEqual({ native: expected, javascript: expected });
	});
});
