import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { scopeBuilders } from '@semmetree/common/engine';
import { snapshotOf } from '@semmetree/common/utils';
import { structureOf } from '../../../examples/helpers.ts';
import * as raw from '../src/factories/raw.ts';
import rust from '../src/index.ts';
import { TSKindId } from '../src/kinds.ts';

const findOfType = (value: unknown, type: number): unknown => {
	if (value === null || typeof value !== 'object') return undefined;
	if ((value as { $type?: unknown }).$type === type) return value;
	for (const child of Object.values(value)) {
		const found = findOfType(child, type);
		if (found !== undefined) return found;
	}
	return undefined;
};

describe('a form whose whole body is one fixed token', () => {
	it('holds no slot, read and built alike, and renders the token on both paths', async () => {
		const rs = await createEngine(rust, { verifyStructure: 'runtime' });
		const source = 'fn f() { ..; }\n';
		const tree = rs.parse(source);
		const parsed = structureOf(findOfType(tree.$snapshot(), TSKindId.RangeExpressionUnbounded));
		expect(Object.values(parsed as object)).toEqual([TSKindId.RangeExpressionUnbounded]);
		const built = rs.build.rangeExpressionUnbounded();
		expect(structureOf(snapshotOf(built))).toEqual(parsed);
		expect(rs.render(built).toString()).toBe('..');
		expect(rs.render(tree).toString()).toBe(source);
	});

	it.each(['object', 'arena'] as const)('%s storage: has a $with with no setter, read and built alike', async (nodeStorage) => {
		const rs = await createEngine(rust, { nodeStorage, verifyStructure: 'runtime' });
		const [parsed] = rs.parse('fn f() { ..; }\n').$query().$descendants.ofType(TSKindId.RangeExpressionUnbounded);
		expect(parsed).toBeDefined();
		for (const node of [parsed!, rs.build.rangeExpressionUnbounded()]) {
			expect(typeof node.$with).toBe('object');
			expect(Object.entries(node.$with).filter(([, member]) => typeof member === 'function')).toEqual([]);
		}
	});
});

describe('a keyword alias display is a leaf of its own kind', () => {
	it('builds as its kind id and renders its keyword', async () => {
		const rs = await createEngine(rust, { verifyStructure: 'runtime' });
		const { buildCrateVisibilityModifier } = scopeBuilders(rs, raw);
		expect(buildCrateVisibilityModifier).toBe(TSKindId.CrateVisibilityModifier);
		expect(rs.render(rs.build.visibilityModifier(buildCrateVisibilityModifier)).toString()).toBe('crate');
	});
});
