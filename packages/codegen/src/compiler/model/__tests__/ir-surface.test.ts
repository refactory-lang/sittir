import { describe, expect, it } from 'vitest';
import type { Rule } from '@semmetree/model/rule';
import { CHOICE, FIELD, PATTERN, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { makeAnnotations } from '../../../dsl/annotations.ts';
import { buildNodeMap } from '../../../__tests__/helpers/synth-node-map.ts';
import { armRoutesOf, bundleKeyedNodes, flattenedVariantParents, irPlanOf, resolveBuilderPaths, type OwnerRoute } from '../ir-surface.ts';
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
		expect(irPlanOf(nodeMap)).toBe(nodeMap.irSurface.plan);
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

	it('routes a choice named in another only where its forms have routes of their own', () => {
		const arm = (owner: string, name: string, variant: string): Rule<'evaluate'> => ({ type: SYMBOL, name, annotations: makeAnnotations({ variant, variantOf: owner }) });
		const marked = (mark: string): Rule<'evaluate'> => ({ type: SEQ, members: [{ type: STRING, value: mark }, { type: FIELD, name: 'size', content: { type: PATTERN, value: '[0-9]+' } }] });
		const routesWith = (mixed: readonly Rule<'evaluate'>[]) => {
			const { nodeMap } = buildNodeMap(
				{
					root: { type: SEQ, members: [{ type: SYMBOL, name: 'holder' }] },
					holder: { type: SEQ, members: [{ type: STRING, value: 'hold' }, { type: SYMBOL, name: '_shape' }] },
					_shape: { type: CHOICE, members: [arm('_shape', '_round', 'round'), arm('_shape', 'square', 'square')] },
					_round: { type: CHOICE, members: [arm('_round', 'circle', 'circle'), arm('_round', '_mixed', 'mixed')] },
					_mixed: { type: CHOICE, members: [...mixed] },
					circle: marked('o'),
					square: marked('#'),
					star: marked('*'),
					dot: marked('.')
				},
				{ supertypes: ['_shape', '_round', '_mixed'] }
			);
			return armRoutesOf(nodeMap).byKind.get('holder')!.subs.map((sub) => sub.name);
		};
		expect(routesWith([{ type: SYMBOL, name: 'star' }, { type: SYMBOL, name: 'dot' }])).toEqual(['square']);
		expect(routesWith([arm('_mixed', 'star', 'star'), arm('_mixed', 'dot', 'dot')])).toEqual(['round', 'square', 'round$circle', 'round$mixed']);
	});
});
