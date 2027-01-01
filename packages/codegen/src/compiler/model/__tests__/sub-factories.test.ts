import { buildNodeMap, buildUnsurfacedNodeMap } from '../../../__tests__/helpers/synth-node-map.ts';
import { deriveSurface } from '../surface.ts';
import { makeAnnotations } from '../../../dsl/annotations.ts';
import type { NodeMapWithIdTables } from '../../../__tests__/helpers/node-map-fixtures.ts';
import { CHOICE, FIELD, OPTIONAL, PATTERN, REPEAT, REPEAT1, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { describe, it, expect } from 'vitest';
import type { Rule } from '@semmetree/model/rule';
import { EmitHaltedError } from '../../../types/diagnostics.ts';
import { AssembledSupertype, storageNodeOf } from '../node-map.ts';
import {
	armConfigKeys,
	elementsSeatOf,
	flattenSeatsOf,
	subFactoriesOf,
	tupleSeatOf,
	type NodeArm,
	type SubFactory
} from '../sub-factories.ts';

function nodeArmOf(entries: readonly SubFactory[], name: string): NodeArm {
	const entry = entries.find((e) => e.name === name);
	if (entry === undefined || entry.arm.via !== 'node') throw new Error(`no node arm named '${name}'`);
	return entry.arm;
}

const label = (variantOf: string, variant: string) => ({ annotations: makeAnnotations({ variant, variantOf }) });

function commentNodeMap(): NodeMapWithIdTables {
	return buildNodeMap({
		comment: {
			type: CHOICE,
			members: [
				{ type: SYMBOL, name: 'comment_doc', ...label('comment', 'doc') },
				{ type: SYMBOL, name: 'comment_plain', ...label('comment', 'plain') }
			]
		},
		comment_doc: { type: SEQ, members: [{ type: STRING, value: '///' }, { type: FIELD, name: 'text', content: { type: PATTERN, value: '.*' } }] },
		comment_plain: { type: SEQ, members: [{ type: STRING, value: '//' }, { type: FIELD, name: 'text', content: { type: PATTERN, value: '.*' } }] }
	});
}

function logicNodeMap(labelled: boolean): NodeMapWithIdTables {
	const op = (value: string): Rule<'evaluate'> => ({ type: STRING, value, ...(labelled ? label('logic', value) : {}) });
	return buildNodeMap({
		logic: {
			type: SEQ,
			members: [
				{ type: FIELD, name: 'left', content: { type: SYMBOL, name: 'identifier' } },
				{ type: CHOICE, members: [op('and'), op('or')] },
				{ type: FIELD, name: 'right', content: { type: SYMBOL, name: 'identifier' } }
			]
		},
		identifier: { type: PATTERN, value: '[a-z]+' }
	});
}

function nestingNodeMap(): NodeMapWithIdTables {
	return buildNodeMap({
		grandparent: {
			type: CHOICE,
			members: [
				{ type: SYMBOL, name: 'parent', ...label('grandparent', 'parent') },
				{ type: SYMBOL, name: 'leaf_a', ...label('grandparent', 'leaf_a') }
			]
		},
		parent: {
			type: SEQ,
			members: [
				{ type: STRING, value: '(' },
				{
					type: CHOICE,
					members: [
						{ type: SYMBOL, name: 'leaf_a', ...label('parent', 'leaf_a') },
						{ type: SYMBOL, name: 'leaf_b', ...label('parent', 'leaf_b') }
					]
				},
				{ type: STRING, value: ')' }
			]
		},
		leaf_a: { type: PATTERN, value: '[a-z]+' },
		leaf_b: {
			type: SEQ,
			members: [
				{ type: FIELD, name: 'x', content: { type: SYMBOL, name: 'identifier' } },
				{ type: FIELD, name: 'y', content: { type: SYMBOL, name: 'identifier' } }
			]
		},
		identifier: { type: PATTERN, value: '[0-9]+' }
	});
}

function ambiguousNodeMap(): NodeMapWithIdTables {
	return buildNodeMap({
		twice: {
			type: CHOICE,
			members: [
				{ type: SYMBOL, name: 'first', ...label('twice', 'same') },
				{ type: SYMBOL, name: 'second', ...label('twice', 'same') }
			]
		},
		first: { type: PATTERN, value: '[a-z]+' },
		second: { type: PATTERN, value: '[0-9]+' }
	});
}

function collideNodeMap(): NodeMapWithIdTables {
	return buildNodeMap({
		collide_parent: {
			type: SEQ,
			members: [
				{ type: FIELD, name: 'shared', content: { type: SYMBOL, name: 'identifier' } },
				{
					type: CHOICE,
					members: [
						{ type: SYMBOL, name: 'shape_a', ...label('collide_parent', 'shape_a') },
						{ type: SYMBOL, name: 'shape_b', ...label('collide_parent', 'shape_b') }
					]
				}
			]
		},
		shape_a: {
			type: SEQ,
			members: [
				{ type: FIELD, name: 'shared', content: { type: SYMBOL, name: 'identifier' } },
				{ type: FIELD, name: 'extra', content: { type: SYMBOL, name: 'identifier' } }
			]
		},
		shape_b: { type: PATTERN, value: '[0-9]+' },
		identifier: { type: PATTERN, value: '[a-z]+' }
	});
}

function supertypeNodeMap(): NodeMapWithIdTables {
	return buildNodeMap(
		{
			root: { type: SEQ, members: [{ type: SYMBOL, name: 'holder' }, { type: SYMBOL, name: 'fielded' }] },
			holder: {
				type: SEQ,
				members: [
					{ type: STRING, value: 'hold' },
					{
						type: CHOICE,
						members: [
							{ type: SYMBOL, name: '_shape', ...label('holder', 'shape') },
							{ type: SYMBOL, name: 'other', ...label('holder', 'other') }
						]
					}
				]
			},
			fielded: { type: SEQ, members: [{ type: STRING, value: 'f' }, { type: FIELD, name: 'value', content: { type: SYMBOL, name: '_shape' } }] },
			_shape: {
				type: CHOICE,
				members: [
					{ type: SYMBOL, name: 'circle', ...label('_shape', 'circle') },
					{ type: SYMBOL, name: 'square', ...label('_shape', 'square') }
				]
			},
			circle: { type: SEQ, members: [{ type: STRING, value: 'o' }, { type: FIELD, name: 'r', content: { type: PATTERN, value: '[0-9]+' } }] },
			square: { type: SEQ, members: [{ type: STRING, value: '#' }, { type: FIELD, name: 'side', content: { type: PATTERN, value: '[0-9]+' } }] },
			other: { type: PATTERN, value: '[a-z]+' }
		},
		{ supertypes: ['_shape'] }
	);
}

function inlineNodeMap(): NodeMapWithIdTables {
	const inlinedEnd = (): Rule<'evaluate'> => ({
		type: CHOICE,
		members: [
			{ type: SYMBOL, name: 'semi', ...label('_end', 'semi') },
			{ type: SYMBOL, name: 'newline', ...label('_end', 'newline') }
		]
	});
	return buildNodeMap({
		root: { type: SEQ, members: [{ type: SYMBOL, name: 'statement' }, { type: SYMBOL, name: 'bare' }] },
		statement: { type: SEQ, members: [{ type: STRING, value: 'go' }, { type: FIELD, name: 'terminator', content: inlinedEnd() }] },
		bare: { type: SEQ, members: [{ type: STRING, value: 'stop' }, inlinedEnd()] },
		semi: { type: PATTERN, value: ';+' },
		newline: { type: PATTERN, value: '\\n+' }
	});
}

describe('sub-factories — subFactoriesOf', () => {
	it('a labelled choice yields one arm per label, named by the label', () => {
		const { nodeMap } = commentNodeMap();
		const set = subFactoriesOf(nodeMap.nodes.get('comment')!, nodeMap);
		expect(set.entries.map((e) => e.name).sort()).toEqual(['doc', 'plain']);
		expect(set.entries.every((e) => e.residual.length === 0)).toBe(true);
		expect(set.diagnostics).toEqual([]);
	});

	it('labelled literals are value arms carrying the residual slots', () => {
		const { nodeMap } = logicNodeMap(true);
		const set = subFactoriesOf(nodeMap.nodes.get('logic')!, nodeMap);
		expect(set.entries.map((e) => [e.name, e.arm.via])).toEqual([
			['and', 'value'],
			['or', 'value']
		]);
		expect(set.entries[0]!.residual.map((f) => f.name).sort()).toEqual(['left', 'right']);
		expect(armConfigKeys(set.entries[0]!, nodeMap)).toEqual([]);
	});

	it('a choice between two flags yields no arm: a flag is a modifier of the node, not a form of it', () => {
		const flag = (name: string): Rule<'evaluate'> => ({ type: FIELD, name, content: { type: STRING, value: name }, ...label('item', name) });
		const { nodeMap } = buildNodeMap({
			item: {
				type: SEQ,
				members: [
					{ type: OPTIONAL, content: { type: CHOICE, members: [flag('unsafe'), flag('safe')] } },
					{ type: FIELD, name: 'name', content: { type: SYMBOL, name: 'identifier' } }
				]
			},
			identifier: { type: PATTERN, value: '[a-z]+' }
		});
		expect(subFactoriesOf(nodeMap.nodes.get('item')!, nodeMap).entries).toEqual([]);
	});

	it('an unlabelled choice yields no arms', () => {
		const { nodeMap } = logicNodeMap(false);
		expect(subFactoriesOf(nodeMap.nodes.get('logic')!, nodeMap).entries).toEqual([]);
	});

	it("a child's own arms nest under its host and never flatten onto the parent", () => {
		const { nodeMap } = nestingNodeMap();
		const set = subFactoriesOf(nodeMap.nodes.get('grandparent')!, nodeMap);
		expect(set.entries.map((e) => [e.name, e.depth])).toEqual([
			['parent', 0],
			['leafA', 0],
			['parent$leafA', 1],
			['parent$leafB', 1]
		]);
		expect(nodeArmOf(set.entries, 'parent$leafB')).toMatchObject({ path: ['leafB'] });
		expect(nodeArmOf(set.entries, 'parent$leafB').child.kind).toBe('parent');
		expect(set.diagnostics).toEqual([]);
	});

	it('two arms with one label are ambiguous and neither is kept', () => {
		const { nodeMap } = ambiguousNodeMap();
		const set = subFactoriesOf(nodeMap.nodes.get('twice')!, nodeMap);
		expect(set.entries).toEqual([]);
		expect(set.diagnostics).toEqual([{ parent: 'twice', name: 'same', reason: 'ambiguous', claimants: ['first', 'second'] }]);
	});

	it('a config-shaped arm whose key is also a residual slot is seated as a tuple, with the shared key reported', () => {
		const { nodeMap } = collideNodeMap();
		const set = subFactoriesOf(nodeMap.nodes.get('collide_parent')!, nodeMap);
		expect(set.entries.map((e) => [e.name, e.merges])).toEqual([
			['shapeA', false],
			['shapeB', false]
		]);
		expect(set.diagnostics).toEqual([
			{ parent: 'collide_parent', name: 'shapeA', reason: 'shared-key', claimants: ['shape_a'], keys: ['shared'] }
		]);
	});

	it('a config-shaped arm with no shared key merges its keys into the parent config', () => {
		const { nodeMap } = nestingNodeMap();
		const set = subFactoriesOf(nodeMap.nodes.get('parent')!, nodeMap);
		expect(set.entries.find((e) => e.name === 'leafB')!.merges).toBe(true);
	});

	it("a labelled supertype value mounts its labelled members; an inlined member is never the parent's arm", () => {
		const { nodeMap } = supertypeNodeMap();
		const held = subFactoriesOf(nodeMap.nodes.get('holder')!, nodeMap);
		expect(held.entries.map((e) => e.name).sort()).toEqual(['circle', 'other', 'square']);
		expect(subFactoriesOf(nodeMap.nodes.get('fielded')!, nodeMap).entries).toEqual([]);
	});

	it('a fixed word member of a hidden supertype stays a labelled member and keeps its value arm where it is inlined', () => {
		const { nodeMap } = buildNodeMap({
			root: { type: SEQ, members: [{ type: SYMBOL, name: 'holder' }, { type: SYMBOL, name: '_name' }] },
			holder: { type: SEQ, members: [{ type: STRING, value: 'as' }, { type: FIELD, name: 'name', content: { type: SYMBOL, name: '_name' } }] },
			_name: {
				type: CHOICE,
				members: [
					{ type: SYMBOL, name: 'identifier', ...label('_name', 'identifier') },
					{ type: SYMBOL, name: 'number', ...label('_name', 'number') },
					{ type: STRING, value: 'default', annotations: makeAnnotations({ variantOf: '_name' }) }
				]
			},
			identifier: { type: PATTERN, value: '[a-z]+' },
			number: { type: PATTERN, value: '[0-9]+' }
		});
		const supertype = storageNodeOf(nodeMap.nodes.get('_name'));
		if (!(supertype instanceof AssembledSupertype)) throw new Error('_name is a supertype');
		expect(supertype.variantSubtypes?.map((ref) => ref.variant)).toEqual(['identifier', 'number', 'default']);
		const held = subFactoriesOf(nodeMap.nodes.get('holder')!, nodeMap);
		expect(held.entries.map((entry) => [entry.name, entry.arm.via])).toEqual([['default', 'value']]);
	});

	it("a hidden copy in an unnamed slot mounts its source's labelled members", () => {
		const shape = (name: string): Rule<'evaluate'> => ({ type: SYMBOL, name, ...label('_shape', name) });
		const { nodeMap } = buildNodeMap(
			{
				root: { type: SEQ, members: [{ type: SYMBOL, name: 'copied' }, { type: SYMBOL, name: '_shape' }] },
				copied: { type: SEQ, members: [{ type: STRING, value: 'c' }, { type: SYMBOL, name: '_shape_copied' }] },
				_shape: { type: CHOICE, members: [shape('circle'), shape('square')] },
				_shape_copied: { type: CHOICE, members: [shape('circle'), shape('square')] },
				circle: { type: SEQ, members: [{ type: STRING, value: 'o' }, { type: FIELD, name: 'r', content: { type: PATTERN, value: '[0-9]+' } }] },
				square: { type: SEQ, members: [{ type: STRING, value: '#' }, { type: FIELD, name: 'side', content: { type: PATTERN, value: '[0-9]+' } }] }
			},
			{ supertypes: ['_shape', '_shape_copied'], splitFrom: { _shape_copied: '_shape' } }
		);
		expect(subFactoriesOf(nodeMap.nodes.get('copied')!, nodeMap).entries.map((e) => e.name).sort()).toEqual(['circle', 'square']);
	});

	describe('a hidden copy in an unnamed slot mounts the labelled members it holds', () => {
		const shape = (name: string): Rule<'evaluate'> => ({ type: SYMBOL, name, ...label('_shape', name) });
		const copiedMap = (copied: readonly Rule<'evaluate'>[]) =>
			buildNodeMap(
				{
					root: { type: SEQ, members: [{ type: SYMBOL, name: 'copied' }, { type: SYMBOL, name: '_shape' }, { type: SYMBOL, name: 'triangle' }] },
					copied: { type: SEQ, members: [{ type: STRING, value: 'c' }, { type: SYMBOL, name: '_shape_copied' }] },
					_shape: { type: CHOICE, members: [shape('circle'), shape('square'), shape('star')] },
					_shape_copied: { type: CHOICE, members: [...copied] },
					circle: { type: SEQ, members: [{ type: STRING, value: 'o' }, { type: FIELD, name: 'r', content: { type: PATTERN, value: '[0-9]+' } }] },
					square: { type: SEQ, members: [{ type: STRING, value: '#' }, { type: FIELD, name: 'side', content: { type: PATTERN, value: '[0-9]+' } }] },
					star: { type: SEQ, members: [{ type: STRING, value: '*' }, { type: FIELD, name: 'points', content: { type: PATTERN, value: '[0-9]+' } }] },
					triangle: { type: SEQ, members: [{ type: STRING, value: '^' }, { type: FIELD, name: 'base', content: { type: PATTERN, value: '[0-9]+' } }] }
				},
				{ supertypes: ['_shape', '_shape_copied'], splitFrom: { _shape_copied: '_shape' } }
			).nodeMap;
		const armNames = (nodeMap: NodeMapWithIdTables['nodeMap']) =>
			subFactoriesOf(nodeMap.nodes.get('copied')!, nodeMap)
				.entries.map((e) => e.name)
				.sort();

		it('a member the copy drops is no arm', () => {
			expect(armNames(copiedMap([shape('circle'), shape('square')]))).toEqual(['circle', 'square']);
		});

		it('an unlabelled member the copy adds is no arm, and the labelled members stay arms', () => {
			expect(armNames(copiedMap([shape('circle'), shape('square'), shape('star'), { type: SYMBOL, name: 'triangle' }]))).toEqual(['circle', 'square', 'star']);
		});
	});

	it("an inline rule's labels are arms only in the host's unnamed slot", () => {
		const { nodeMap } = inlineNodeMap();
		expect(subFactoriesOf(nodeMap.nodes.get('statement')!, nodeMap).entries).toEqual([]);
		expect(subFactoriesOf(nodeMap.nodes.get('bare')!, nodeMap).entries.map((e) => e.name).sort()).toEqual(['newline', 'semi']);
	});
});

export function twoChoiceSlotsNodeMap(): NodeMapWithIdTables {
	const rules: Record<string, Rule<'evaluate'>> = {
		root: { type: SEQ, members: [{ type: STRING, value: 'for' }, { type: SYMBOL, name: 'header' }] },
		header: {
			type: SEQ,
			members: [
				{
					type: FIELD,
					name: 'content',
					content: {
						type: CHOICE,
						members: [
							{ type: SYMBOL, name: 'header_lhs', annotations: makeAnnotations({ variant: 'lhs', variantOf: 'header' }) },
							{ type: SYMBOL, name: 'header_kind', annotations: makeAnnotations({ variant: 'kind', variantOf: 'header' }) }
						]
					}
				},
				{
					type: FIELD,
					name: 'operator',
					content: {
						type: CHOICE,
						members: [
							{ type: STRING, value: 'in' },
							{ type: STRING, value: 'of' }
						]
					}
				}
			]
		},
		header_lhs: {
			type: SEQ,
			members: [{ type: FIELD, name: 'left', content: { type: PATTERN, value: '[a-z]+' } }],
			annotations: makeAnnotations({ hoisted: true, variant: 'lhs', variantOf: 'header' })
		},
		header_kind: {
			type: SEQ,
			members: [
				{ type: FIELD, name: 'kind', content: { type: STRING, value: 'const' } },
				{ type: FIELD, name: 'left', content: { type: PATTERN, value: '[a-z]+' } }
			],
			annotations: makeAnnotations({ hoisted: true, variant: 'kind', variantOf: 'header' })
		}
	};
	return buildNodeMap(rules);
}

describe('hoisted arms in a parent with two choice slots', () => {
	it('mounts every hoisted arm under its variant name, seated on its own slot', () => {
		const { nodeMap } = twoChoiceSlotsNodeMap();
		const header = nodeMap.nodes.get('header')!;
		const set = subFactoriesOf(header, nodeMap);
		const names = set.entries.map((e) => e.name);
		expect(names).toContain('lhs');
		expect(names).toContain('kind');
		expect(nodeArmOf(set.entries, 'kind').child.kind).toBe('header_kind');
		expect(nodeArmOf(set.entries, 'lhs').child.kind).toBe('header_lhs');
		for (const name of ['lhs', 'kind']) {
			const entry = set.entries.find((e) => e.name === name)!;
			expect(entry.slot.name).toBe('content');
			expect(entry.residual.map((f) => f.name)).toEqual(['operator']);
		}
	});
});

export function clauseNodeMap(): NodeMapWithIdTables {
	return buildNodeMap({
		root: { type: SEQ, members: [{ type: STRING, value: 'try' }, { type: SYMBOL, name: 'clause' }] },
		clause: {
			type: SEQ,
			members: [
				{ type: STRING, value: 'catch' },
				{ type: OPTIONAL, content: { type: SYMBOL, name: 'clause_group' } },
				{ type: FIELD, name: 'body', content: { type: PATTERN, value: '.+' } }
			]
		},
		clause_group: {
			type: SEQ,
			members: [
				{ type: STRING, value: '(' },
				{ type: FIELD, name: 'parameter', content: { type: PATTERN, value: '[a-z]+' } },
				{ type: OPTIONAL, content: { type: FIELD, name: 'type', content: { type: PATTERN, value: '[A-Z]+' } } },
				{ type: STRING, value: ')' }
			],
			annotations: { hoisted: true }
		}
	});
}

describe('flattenSeatsOf', () => {
	it('finds the single hoisted config-shaped group in an optional seat', () => {
		const { nodeMap } = clauseNodeMap();
		const [seat, ...more] = flattenSeatsOf(nodeMap.nodes.get('clause')!, nodeMap);
		expect(more).toEqual([]);
		expect(seat?.group.kind).toBe('clause_group');
		expect(seat?.slot.values.length).toBe(1);
		expect(subFactoriesOf(nodeMap.nodes.get('clause')!, nodeMap).entries).toEqual([]);
	});
	it('returns nothing for a choice of arms', () => {
		const { nodeMap } = twoChoiceSlotsNodeMap();
		expect(flattenSeatsOf(nodeMap.nodes.get('header')!, nodeMap)).toEqual([]);
	});
});

export function comparisonNodeMap(): NodeMapWithIdTables {
	return buildNodeMap({
		root: { type: SEQ, members: [{ type: STRING, value: 'cmp' }, { type: SYMBOL, name: 'comparison' }] },
		comparison: {
			type: SEQ,
			members: [
				{ type: FIELD, name: 'left', content: { type: PATTERN, value: '[a-z]+' } },
				{ type: FIELD, name: 'comparators', content: { type: REPEAT1, content: { type: SYMBOL, name: 'comparison_comparator' } } }
			]
		},
		comparison_comparator: {
			type: SEQ,
			members: [
				{
					type: FIELD,
					name: 'operators',
					content: { type: CHOICE, members: [{ type: STRING, value: '<' }, { type: STRING, value: '==' }] }
				},
				{ type: FIELD, name: 'right', content: { type: PATTERN, value: '[a-z]+' } }
			],
			annotations: { hoisted: true }
		}
	});
}

describe('elementsSeatOf', () => {
	it('finds a repeated hoisted config-shaped group', () => {
		const { nodeMap } = comparisonNodeMap();
		const seats = elementsSeatOf(nodeMap.nodes.get('comparison')!, nodeMap);
		expect(seats.map((s) => [s.slot.name, s.group.kind])).toEqual([['comparators', 'comparison_comparator']]);
		expect(flattenSeatsOf(nodeMap.nodes.get('comparison')!, nodeMap)).toEqual([]);
	});
	it('returns nothing for a single-valued seat', () => {
		const { nodeMap } = clauseNodeMap();
		expect(elementsSeatOf(nodeMap.nodes.get('clause')!, nodeMap)).toEqual([]);
	});
});

describe('flattenSeatsOf on a direct-shaped group', () => {
	it('names the one key of the group so the flatten calls it positionally', () => {
		const { nodeMap } = buildNodeMap({
			root: { type: SEQ, members: [{ type: STRING, value: 'x' }, { type: SYMBOL, name: 'slice' }] },
			slice: {
				type: SEQ,
				members: [
					{ type: FIELD, name: 'start', content: { type: PATTERN, value: '[0-9]+' } },
					{ type: OPTIONAL, content: { type: SYMBOL, name: 'slice_step' } }
				]
			},
			slice_step: {
				type: SEQ,
				members: [{ type: STRING, value: ':' }, { type: FIELD, name: 'step', content: { type: PATTERN, value: '[0-9]+' } }],
				annotations: { hoisted: true }
			}
		});
		const [seat] = flattenSeatsOf(nodeMap.nodes.get('slice')!, nodeMap);
		expect(seat?.group.kind).toBe('slice_step');
		expect(seat?.directKey).toBe('step');
	});
});

describe('flattenSeatsOf prefixes a group key that collides with the parent', () => {
	it('names the colliding key after its seat, and keeps the others as they are', () => {
		const { nodeMap } = buildNodeMap({
			root: { type: SEQ, members: [{ type: STRING, value: 'x' }, { type: SYMBOL, name: 'binary' }] },
			binary: {
				type: SEQ,
				members: [
					{ type: FIELD, name: 'left', content: { type: PATTERN, value: '[a-z]+' } },
					{ type: OPTIONAL, content: { type: SYMBOL, name: 'binary_in' } }
				]
			},
			binary_in: {
				type: SEQ,
				members: [
					{ type: FIELD, name: 'left', content: { type: PATTERN, value: '[a-z]+' } },
					{ type: STRING, value: 'in' },
					{ type: FIELD, name: 'right', content: { type: PATTERN, value: '[a-z]+' } }
				],
				annotations: { hoisted: true }
			}
		});
		const [seat] = flattenSeatsOf(nodeMap.nodes.get('binary')!, nodeMap) as [ReturnType<typeof flattenSeatsOf>[number]];
		expect(seat.group.kind).toBe('binary_in');
		expect(seat.keys).toEqual([
			{ key: `${seat.slot.propertyName}Left`, field: 'left' },
			{ key: 'right', field: 'right' }
		]);
	});
});

describe('a group key that spells its own seat', () => {
	const seatSpellingMap = (): NodeMapWithIdTables =>
		buildUnsurfacedNodeMap({
			root: { type: SEQ, members: [{ type: STRING, value: 'x' }, { type: SYMBOL, name: 'arm' }] },
			arm: {
				type: SEQ,
				members: [
					{ type: FIELD, name: 'pattern', content: { type: SYMBOL, name: 'arm_pattern' } },
					{ type: STRING, value: '=>' },
					{ type: FIELD, name: 'value', content: { type: PATTERN, value: '[0-9]+' } }
				]
			},
			arm_pattern: {
				type: SEQ,
				members: [
					{ type: FIELD, name: 'pattern', content: { type: PATTERN, value: '[a-z]+' } },
					{
						type: OPTIONAL,
						content: { type: SEQ, members: [{ type: STRING, value: 'if' }, { type: FIELD, name: 'condition', content: { type: PATTERN, value: '[a-z]+' } }] }
					}
				],
				annotations: { hoisted: true }
			}
		});

	it('is prefixed after its seat in a node map of the layer below the grammar bindings, as for any other slot of the parent', () => {
		const assembled = seatSpellingMap();
		const { nodeMap } = assembled;
		nodeMap.unbound = true;
		deriveSurface(assembled);
		const [seat] = flattenSeatsOf(nodeMap.nodes.get('arm')!, nodeMap) as [ReturnType<typeof flattenSeatsOf>[number]];
		expect(seat.slot.propertyName).toBe('pattern');
		expect(seat.keys).toEqual([
			{ key: 'patternPattern', field: 'pattern' },
			{ key: 'condition', field: 'condition' }
		]);
	});

	it('is refused with a diagnostic in a node map that generates a surface', () => {
		let thrown: unknown;
		try {
			deriveSurface(seatSpellingMap());
		} catch (error) {
			thrown = error;
		}
		expect(thrown).toBeInstanceOf(EmitHaltedError);
		expect((thrown as EmitHaltedError).blocking).toEqual([
			expect.objectContaining({ code: 'seat-key-spells-seat', ownerKind: 'arm', slotName: 'pattern', canProceed: false })
		]);
	});
});

describe('flattenSeatsOf flattens every group a node seats', () => {
	it('prefixes a key two groups share, in each group, after its own seat', () => {
		const group = (name: string, key: string): Rule<'evaluate'> => ({
			type: SEQ,
			members: [
				{ type: STRING, value: name },
				{ type: FIELD, name: key, content: { type: PATTERN, value: '[0-9]+' } },
				{ type: STRING, value: ':' },
				{ type: FIELD, name: 'step', content: { type: PATTERN, value: '[0-9]+' } }
			],
			annotations: { hoisted: true }
		});
		const { nodeMap } = buildNodeMap({
			root: { type: SEQ, members: [{ type: STRING, value: 'x' }, { type: SYMBOL, name: 'range' }] },
			range: {
				type: SEQ,
				members: [
					{ type: OPTIONAL, content: { type: SYMBOL, name: 'range_from' } },
					{ type: STRING, value: '..' },
					{ type: OPTIONAL, content: { type: SYMBOL, name: 'range_to' } }
				]
			},
			range_from: group('from', 'start'),
			range_to: group('to', 'end')
		});
		const seats = flattenSeatsOf(nodeMap.nodes.get('range')!, nodeMap);
		expect(seats.map((seat) => seat.group.kind)).toEqual(['range_from', 'range_to']);
		const [from, to] = seats as [(typeof seats)[number], (typeof seats)[number]];
		expect(from.keys).toEqual([
			{ key: 'start', field: 'start' },
			{ key: `${from.slot.propertyName}Step`, field: 'step' }
		]);
		expect(to.keys).toEqual([
			{ key: 'end', field: 'end' },
			{ key: `${to.slot.propertyName}Step`, field: 'step' }
		]);
	});
});

describe('a hoisted token the factories do not emit mounts as a value arm', () => {
	it('carries the token text instead of a builder reference', () => {
		const { nodeMap } = buildNodeMap({
			root: { type: SEQ, members: [{ type: STRING, value: 'x' }, { type: SYMBOL, name: 'pointer' }] },
			pointer: {
				type: SEQ,
				members: [
					{ type: STRING, value: '*' },
					{
						type: FIELD,
						name: 'content',
						content: {
							type: CHOICE,
							members: [
								{ type: SYMBOL, name: '_pointer_const', annotations: makeAnnotations({ variant: 'const', variantOf: 'pointer' }) },
								{ type: SYMBOL, name: 'mutable', annotations: makeAnnotations({ variant: 'mutable', variantOf: 'pointer' }) }
							]
						}
					},
					{ type: FIELD, name: 'type', content: { type: PATTERN, value: '[a-z]+' } }
				]
			},
			_pointer_const: { type: STRING, value: 'const', annotations: { hoisted: true } },
			mutable: { type: STRING, value: 'mut' }
		});
		const set = subFactoriesOf(nodeMap.nodes.get('pointer')!, nodeMap, { isEmitted: (k) => k !== '_pointer_const' });
		const arm = set.entries.find((e) => e.name === 'const');
		expect(arm?.arm.via).toBe('value');
		expect(arm?.arm.via === 'value' ? arm.arm.storage.text : undefined).toBe('const');
	});
});

describe('flattenSeatsOf flattens two groups whose keys do not collide', () => {
	it('flattens both, each key as it is', () => {
		const { nodeMap } = buildNodeMap({
			root: { type: SEQ, members: [{ type: STRING, value: 'x' }, { type: SYMBOL, name: 'clause' }] },
			clause: {
				type: SEQ,
				members: [
					{ type: OPTIONAL, content: { type: SYMBOL, name: 'first_group' } },
					{ type: OPTIONAL, content: { type: SYMBOL, name: 'second_group' } }
				]
			},
			first_group: {
				type: SEQ,
				members: [{ type: STRING, value: '(' }, { type: FIELD, name: 'parameter', content: { type: PATTERN, value: '[a-z]+' } }, { type: FIELD, name: 'label', content: { type: PATTERN, value: '[a-z]+' } }],
				annotations: { hoisted: true }
			},
			second_group: {
				type: SEQ,
				members: [{ type: STRING, value: '[' }, { type: FIELD, name: 'size', content: { type: PATTERN, value: '[0-9]+' } }, { type: FIELD, name: 'unit', content: { type: PATTERN, value: '[a-z]+' } }],
				annotations: { hoisted: true }
			}
		});
		const seats = flattenSeatsOf(nodeMap.nodes.get('clause')!, nodeMap);
		expect(seats.map((seat) => [seat.group.kind, seat.keys.map((k) => k.key)])).toEqual([
			['first_group', ['parameter', 'label']],
			['second_group', ['size', 'unit']]
		]);
	});
});

describe('tupleSeatOf seats a forwarded group by where it forwards', () => {
	function forwardedSeatMap(target: 'elements' | 'config'): NodeMapWithIdTables {
		const inner: Rule<'evaluate'> =
			target === 'elements'
				? {
						type: SEQ,
						members: [
							{ type: SYMBOL, name: 'item' },
							{ type: REPEAT, content: { type: SEQ, members: [{ type: STRING, value: ',' }, { type: SYMBOL, name: 'item' }] } }
						]
					}
				: {
						type: SEQ,
						members: [
							{ type: STRING, value: 'in' },
							{ type: FIELD, name: 'a', content: { type: PATTERN, value: '[0-9]+' } },
							{ type: FIELD, name: 'b', content: { type: PATTERN, value: '[0-9]+' } }
						]
					};
		return buildNodeMap({
			root: {
				type: SEQ,
				members: [
					{ type: STRING, value: 'root' },
					{ type: FIELD, name: 'group', content: { type: SYMBOL, name: 'group' } },
					{ type: FIELD, name: 'label', content: { type: PATTERN, value: '[a-z]+' } }
				]
			},
			group: { type: SEQ, members: [{ type: STRING, value: 'grp' }, { type: SYMBOL, name: 'inner' }], annotations: { hoisted: true } },
			inner,
			item: { type: PATTERN, value: '[a-z]+' }
		});
	}

	it('seats a forwarded group whose forward target is a separated list', () => {
		const { nodeMap } = forwardedSeatMap('elements');
		expect(tupleSeatOf(nodeMap.nodes.get('root')!, nodeMap).map((seat) => seat.group.kind)).toEqual(['group']);
	});

	it('does not seat a forwarded group whose forward target is a config-shaped kind', () => {
		const { nodeMap } = forwardedSeatMap('config');
		expect(tupleSeatOf(nodeMap.nodes.get('root')!, nodeMap)).toEqual([]);
	});
});
