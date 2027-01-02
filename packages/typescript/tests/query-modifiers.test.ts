import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { treeOf } from '@semmetree/common/utils';
import { sharedEngine } from '@semmetree/common/testing';
import typescript from '../src/index.ts';
import { hooks } from '../src/api.ts';
import { queryModifiers } from '../src/portable/query.ts';
import { TSKindId } from '../src/types.ts';

const ts = await sharedEngine(() => createEngine(typescript));

describe('a modifier a boolean slot holds', () => {
	const SOURCE = 'class C {\n  async a() {}\n  b() {}\n  static async c() {}\n}\n';

	it.each(['arena', 'object'] as const)('lowers to the plan the slot\'s own eq(true) sends, in %s storage', async (nodeStorage) => {
		using engine = await createEngine(typescript, { nodeStorage });
		const root = engine.parse(SOURCE);
		const plans: unknown[] = [];
		const query = (treeOf(root) as unknown as { query?: { descendants(step: { plan?: unknown }, read?: unknown): unknown } }).query!;
		const walk = query.descendants;
		query.descendants = (step, read) => {
			plans.push(step.plan);
			return walk(step, read);
		};
		const found = [
			...root
				.$query()
				.$descendants.ofType(engine.kinds.MethodDefinitionPlain)
				.where((c) => c.async.eq(true))
		];
		expect(found).toHaveLength(2);
		expect(plans).toContainEqual(queryModifiers.planOf(TSKindId.MethodDefinitionPlain, 'async'));
	});

	it('is marked on every keyword slot of a member that claims the modifier', () => {
		for (const modifier of ['override', 'readonly', 'async']) expect(queryModifiers.planOf(TSKindId.MethodDefinitionPlain, modifier), modifier).toBeDefined();
		expect(queryModifiers.planOf(TSKindId.MethodDefinitionPlain, 'static')).toEqual({ op: 'present', slots: { [TSKindId.MethodDefinitionPlain]: hooks.slots.slotNamed(TSKindId.MethodDefinitionPlain, 'static')! } });
		const asyncSlot = hooks.slots.slotNamed(TSKindId.ArrowFunction, 'async')!;
		expect(queryModifiers.planOf(TSKindId.ArrowFunction, 'async')).toEqual({ op: 'present', slots: { [TSKindId.ArrowFunction]: asyncSlot } });
	});

	it('holds the prefix modifier on the prefix update form always, and declares it on no postfix form', () => {
		expect(queryModifiers.planOf(TSKindId.UpdateExpressionPrefix, 'prefix')).toEqual({ op: 'and', of: [] });
		expect(queryModifiers.planOf(TSKindId.UpdateExpressionPostfix, 'prefix')).toBeUndefined();
	});
});

describe('c.is(modifier) with slot comparisons', () => {
	const SOURCE = 'class C {\n  async m() {}\n  m() {}\n  async n() {}\n}\n';
	const methods = () => ts.parse(SOURCE).$query().$descendants.ofType(ts.kinds.MethodDefinitionPlain);
	const spanOf = (node: unknown) => (node as { $_layout: { at: { $span: { start: number; end: number } } } }).$_layout.at.$span;
	const text = (node: unknown) => SOURCE.slice(spanOf(node).start, spanOf(node).end);

	it('pushes the modifier and the slot comparison down as one plan, selecting what the read holds', () => {
		const native = [...methods().where((c) => c.is('async').and(c.name.eq('m')))].map(text);
		const reference = [...methods()].filter((m) => m.async() && text(m.name()) === 'm').map(text);
		expect(native).toEqual(['async m() {}']);
		expect(native).toEqual(reference);
	});
});

