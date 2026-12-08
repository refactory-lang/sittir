import { describe, expect, it } from 'vitest';
import { bundleKeyedNodes, flattenedVariantParents, irPlanOf, resolveBuilderPaths, type OwnerRoute } from '../../../emitters/surface/ir-surface.ts';
import { irSurfaceOf } from '../../../emitters/surface/surface.ts';
import { makeMinimalNodeMap, withGeneratedIdTables } from '../../../__tests__/helpers/node-map-fixtures.ts';

const fixture = withGeneratedIdTables(makeMinimalNodeMap);

describe('ir surface', () => {
	it('refuses a node map whose surface was never derived', () => {
		const underived = makeMinimalNodeMap([]);
		expect(() => irPlanOf(underived)).toThrow(/'rust' has no surface yet/);
		expect(() => bundleKeyedNodes(underived)).toThrow(/has no surface yet/);
		expect(() => flattenedVariantParents(underived)).toThrow(/has no surface yet/);
	});

	it('reads what the derivation stored', () => {
		const { nodeMap } = fixture;
		expect(irPlanOf(nodeMap)).toBe(irSurfaceOf(nodeMap).plan);
		expect(bundleKeyedNodes(nodeMap).map((entry) => entry.key)).toEqual(['callExpression']);
	});

	it('refuses a cycle of owner routes, naming it', () => {
		const [a, b] = [...fixture.nodeMap.nodes.values()];
		const routes = new Map<string, readonly OwnerRoute[]>([
			[a!.kind, [{ parent: b!, name: 'x' }]],
			[b!.kind, [{ parent: a!, name: 'y' }]]
		]);
		const owners = { all: routes, declared: routes, contained: new Map(), grouped: new Map() };
		expect(() => resolveBuilderPaths('rust', [a!, b!], owners, new Set())).toThrow(`'rust' has a cycle of owner routes (${a!.kind} → ${b!.kind} → ${a!.kind})`);
	});
});
