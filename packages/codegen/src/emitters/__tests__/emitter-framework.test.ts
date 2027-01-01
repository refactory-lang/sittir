import { collectGeneratedKindEntries } from '../../dsl/symbol-table.ts';
import { layoutNodes, makeNodeMapWith, withGeneratedIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import type { GeneratedKindEntry } from '../../dsl/symbol-table.ts';
import { CHOICE, FIELD, PATTERN, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { describe, expect, it } from 'vitest';
import type { NodeMap } from '../../compiler/types.ts';
import type { ChoiceRule, SeqRule } from '@semmetree/model/rule';
import {
	AssembledBranch,
	AssembledPattern,
	AssembledSupertype,
	storageNodeOf,
	type AssembledNode
} from '../../compiler/model/node-map.ts';
import { emitAll } from '../emit.ts';
import { TemplateEmitter } from '../templates.ts';
import { flatten } from '../../compiler/flatten.ts';
import { resolveIrKeys } from '../../compiler/assemble.ts';
import { NO_JOINS } from '@semmetree/model/join-seams';

function labelRender(label: string) {
	return flatten({ type: SEQ, members: [{ type: STRING, value: label }] } satisfies SeqRule<'link'>);
}

function makeBranch(kind: string, label: string, kindEntries: readonly GeneratedKindEntry[]): AssembledBranch {
	const render = labelRender(label);
	return new AssembledBranch(kind, render, render, { kindEntries });
}

function makeHiddenHelperNodeMap(kindEntries: readonly GeneratedKindEntry[]): NodeMap {
	const helperRule: SeqRule<'link'> = {
		type: SEQ,
		members: [{ type: FIELD, id: 'right', name: 'right', content: { type: SYMBOL, name: 'identifier' } }]
	};
	const nodes = new Map<string, AssembledNode>();
	const helperRender = flatten(helperRule);
	const hoisted = { ...helperRender, annotations: { hoisted: true as const } };
	nodes.set('_assignment_eq', new AssembledBranch('_assignment_eq', hoisted, hoisted, { kindEntries }));
	nodes.set('identifier', new AssembledPattern('identifier', { type: PATTERN, value: '[a-z]+' }, { kindEntries }));
	for (const [kind, node] of layoutNodes(kindEntries)) nodes.set(kind, node);
	resolveIrKeys(nodes);
	const helperSlots = storageNodeOf(nodes.get('_assignment_eq')!).slots;
	return { ...makeNodeMapWith(nodes), normalizedRules: { _assignment_eq: hoisted }, slotByRuleId: new Map([['_assignment_eq', new Map(helperSlots.flatMap((slot) => slot.sourceRuleIds.map((id) => [id, slot] as const)))]]) };
}

function makeHiddenSupertypeNodeMap(kindEntries: readonly GeneratedKindEntry[]): NodeMap {
	const supertypeRule: ChoiceRule = {
		type: CHOICE,
		members: [
			{ type: SYMBOL, name: '_export_statement_default_from_arm' },
			{ type: SYMBOL, name: '_export_statement_default_decl_arm' }
		]
	};
	const nodes = new Map<string, AssembledNode>();
	nodes.set(
		'_export_statement_default',
		new AssembledSupertype('_export_statement_default', supertypeRule, [
			{ name: '_export_statement_default_from_arm' },
			{ name: '_export_statement_default_decl_arm' }
		], { kindEntries }) as unknown as AssembledNode
	);
	nodes.set(
		'_export_statement_default_from_arm',
		new AssembledPattern('_export_statement_default_from_arm', { type: PATTERN, value: 'from' }, { kindEntries })
	);
	nodes.set(
		'_export_statement_default_decl_arm',
		new AssembledPattern('_export_statement_default_decl_arm', { type: PATTERN, value: 'decl' }, { kindEntries })
	);
	for (const [kind, node] of layoutNodes(kindEntries)) nodes.set(kind, node);
	resolveIrKeys(nodes);
	return makeNodeMapWith(nodes);
}

describe('loop-driven emitters', () => {
	it('store collection state on the instance, not in module globals', () => {
		const { nodeMap, generatedIdTables } = withGeneratedIdTables(() => ({ ...makeNodeMapWith(new Map()), normalizedRules: { left_kind: labelRender('left'), right_kind: labelRender('right') } }));
		const kindEntries = collectGeneratedKindEntries(generatedIdTables);
		const left = new TemplateEmitter({ grammar: 'rust', nodeMap, kindEntries, joins: NO_JOINS });
		const right = new TemplateEmitter({ grammar: 'rust', nodeMap, kindEntries, joins: NO_JOINS });

		left.emitBranch(makeBranch('left_kind', 'left', kindEntries));
		right.emitBranch(makeBranch('right_kind', 'right', kindEntries));

		expect(left.finalize().bodies.has('left_kind')).toBe(true);
		expect(left.finalize().bodies.has('right_kind')).toBe(false);
		expect(right.finalize().bodies.has('right_kind')).toBe(true);
		expect(right.finalize().bodies.has('left_kind')).toBe(false);
	});

	it('emitAll creates fresh loop-driven emitter instances per run', () => {
		const fixture = withGeneratedIdTables((kindEntries) => makeNodeMapWith(new Map(layoutNodes(kindEntries))));

		const first = emitAll({ grammar: 'rust', joins: NO_JOINS, ...fixture });
		const second = emitAll({ grammar: 'rust', joins: NO_JOINS, ...fixture });

		expect(first.templates.bodies).not.toBe(second.templates.bodies);
	});

	it('emitAll routes group nodes through the wrap emitter', () => {
		const { recordViews } = emitAll({ grammar: 'synth', joins: NO_JOINS, ...withGeneratedIdTables((kindEntries) => makeHiddenHelperNodeMap(kindEntries))});

		expect(recordViews).toContain('function viewAssignmentEq(data: RecordPosition, tree: TreeHandle): T.AssignmentEq.Parsed {');
		expect(recordViews).toMatch(/\/\* AssignmentEq \*\/:\s+return viewAssignmentEq\(data, tree\);/);
	});

	it('emitAll emits no view for a supertype node', () => {
		const { recordViews } = emitAll({ grammar: 'synth', joins: NO_JOINS, ...withGeneratedIdTables((kindEntries) => makeHiddenSupertypeNodeMap(kindEntries))});

		expect(recordViews).not.toContain('viewExportStatementDefault');
		expect(recordViews).not.toContain("'_export_statement_default'");
	});
});
