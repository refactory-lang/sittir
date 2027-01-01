import { beforeAll, describe, expect, it } from 'vitest';
import { compileGrammar } from '../compile.ts';
import { grammarPackage } from '../../grammars.ts';
import { assemblePredicted } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';
import { storageNodeOf } from '../model/node-map.ts';

const at = (path: string) => `rule:recursive_pattern:${path}`;

describe("C#'s recursive_pattern: every occurrence of a slot is among its source rule ids", () => {
	let nodeMap: Awaited<ReturnType<typeof compileGrammar>>['nodeMap'];
	const slotNamed = (storageName: string) =>
		(nodeMap.nodes.get('recursive_pattern') as unknown as { slots: readonly { storageName: string; sourceRuleIds: readonly string[] }[] }).slots.filter(
			(slot) => slot.storageName === storageName
		);

	beforeAll(async () => {
		({ nodeMap } = await compileGrammar({ package: grammarPackage('csharp') }));
	}, FULL_PIPELINE_TIMEOUT);

	it('positional_pattern_clause holds the fielded occurrences of arms 0, 1 and 2 and the bare arm 3', () => {
		const ids = slotNamed('positional_pattern_clause').flatMap((slot) => slot.sourceRuleIds);
		expect(ids).toEqual(expect.arrayContaining([at('members.0/members.1'), at('members.1/members.1'), at('members.2/members.0'), at('members.3')]));
	});

	it('property_pattern_clause holds its occurrences in arms 0 and 1', () => {
		const ids = slotNamed('property_pattern_clause').flatMap((slot) => slot.sourceRuleIds);
		expect(ids).toEqual(expect.arrayContaining([at('members.0/members.2'), at('members.1/members.2')]));
	});

	it("an arm's seq is no slot's source: the designation slot holds the designation choices, not arms 0 and 2", () => {
		expect(nodeMap.slotByRuleId.get('recursive_pattern')?.get(at('members.0'))).toBeUndefined();
		expect(nodeMap.slotByRuleId.get('recursive_pattern')?.get(at('members.2'))).toBeUndefined();
		const designation = slotNamed('variable_designation').flatMap((slot) => slot.sourceRuleIds);
		expect(designation).toEqual(expect.arrayContaining([at('members.0/members.3'), at('members.2/members.1')]));
	});
});

describe("a slot TypeScript names nowhere keeps the name of the hidden rule it was inlined from", () => {
	let nodeMap: Awaited<ReturnType<typeof compileGrammar>>['nodeMap'];

	beforeAll(async () => {
		({ nodeMap } = await compileGrammar({ package: grammarPackage('typescript') }));
	}, FULL_PIPELINE_TIMEOUT);

	it.each([
		['rest_pattern', 'lhs_expression'],
		['namespace_export', 'module_export_name']
	])('%s holds %s, not content', (kind, name) => {
		const names = (nodeMap.nodes.get(kind) as unknown as { slots: readonly { storageName: string }[] }).slots.map((slot) => slot.storageName);
		expect(names).toContain(name);
		expect(names).not.toContain('content');
	});
});

describe('a rule id resolves to the slot of the kind that owns it, through each alias of that kind too', () => {
	const compiled = async (grammar: string) => (await compileGrammar({ package: grammarPackage(grammar) })).nodeMap;

	it("python's import_list", async () => {
		const nodeMap = await compiled('python');
		const shared = 'rule:_import_list:members.0';
		const own = storageNodeOf(nodeMap.nodes.get('import_list')!).slots.find((slot) => slot.sourceRuleIds.includes(shared));
		expect(own).toBeDefined();
		expect(nodeMap.slotByRuleId.get('import_list')?.get(shared)).toBe(own);
	}, FULL_PIPELINE_TIMEOUT);

	it("C#'s element_binding_expression, an alias of bracketed_argument_list", async () => {
		const nodeMap = await compiled('csharp');
		const storage = storageNodeOf(nodeMap.nodes.get('element_binding_expression')!);
		expect(storage).toBe(nodeMap.nodes.get('bracketed_argument_list'));
		const owned = storage.slots.flatMap((slot) => slot.sourceRuleIds.map((id) => [id, slot] as const));
		expect(owned.length).toBeGreaterThan(0);
		for (const [id, slot] of owned) expect(nodeMap.slotByRuleId.get('element_binding_expression')?.get(id), id).toBe(slot);
	}, FULL_PIPELINE_TIMEOUT);
});

describe('a fielded expression before a repeated expression group is its own slot', () => {
	const controlling = 'rule:generic_expression:members.2';
	const association = "seq($.type_descriptor, ':', $.expression)";
	const upstream = {
		extras: '/\\s/',
		rules: [
			'source: ($) => repeat($.generic_expression)',
			`generic_expression: ($) => seq('_Generic', '(', $.expression, ',', ${association}, repeat(seq(',', ${association})), ')')`,
			'expression: () => /[0-9]+/',
			'type_descriptor: () => /[a-z]+/'
		].join(', ')
	};
	let nodeMap: ReturnType<typeof assemblePredicted>['nodeMap'];

	beforeAll(async () => {
		({ nodeMap } = assemblePredicted(await evaluateTempGrammar(upstream, "edits: { generic_expression: { 2: field('controlling_expression') } }")));
	}, FULL_PIPELINE_TIMEOUT);

	it('its position resolves to controlling_expression', () => {
		expect((nodeMap.slotByRuleId.get('generic_expression')?.get(controlling) as unknown as { storageName: string } | undefined)?.storageName).toBe('controlling_expression');
	});

	it('the repeated expression slot does not claim it', () => {
		const slots = (nodeMap.nodes.get('generic_expression') as unknown as { slots: readonly { storageName: string; sourceRuleIds: readonly string[] }[] }).slots;
		const expression = slots.find((slot) => slot.storageName === 'expression');
		expect(expression).toBeDefined();
		expect(expression!.sourceRuleIds).not.toContain(controlling);
	});
});
