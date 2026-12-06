import { beforeAll, describe, expect, it } from 'vitest';
import { storageNodeOf } from '../model/node-map.ts';
import { assemblePredicted } from '../../__tests__/helpers/linked.ts';
import { emitFactories } from '../../__tests__/helpers/emit-factories.ts';
import { emitWrap } from '../../__tests__/helpers/emit-wrap.ts';
import { FULL_PIPELINE_TIMEOUT } from '../../__tests__/helpers/timeouts.ts';
import { evaluatePackage } from '../../dsl/evaluate-package.ts';
import { grammarPackage } from '../../grammars.ts';
import { buildRuleCatalog } from '../rule-catalog.ts';
import { isSlotBearingCompound } from '../../emitters/shared.ts';
import { collectKindEntries } from '../../emitters/kind-discriminant.ts';
import { armCrossingClears, armRequiredSlot, builtTypeSurfaceOf, exclusiveArmsOf } from '../../emitters/factories.ts';
import type { NodeMap, RawGrammar } from '../types.ts';
import { AssembledBranch } from '../model/node-map.ts';

function assembledOf(rules: Record<string, unknown>): ReturnType<typeof assemblePredicted> {
	const { rules: catalogRules, ruleCatalog } = buildRuleCatalog(rules as never);
	const raw: RawGrammar = {
		name: 'synth',
		fileTypes: [],
		rules: catalogRules,
		ruleCatalog,
		evaluateSynthesized: new Set<string>(),
		extras: [],
		externals: [],
		supertypes: [],
		factoryInline: [],
		inline: [],
		conflicts: [],
		precedences: [],
		word: null,
		references: []
	};
	return assemblePredicted(raw);
}

const synthetic = (rules: Record<string, unknown>): NodeMap => assembledOf(rules).nodeMap;

function held(nodeMap: NodeMap, kind: string): Record<string, readonly { arm: number; required: boolean }[] | undefined> {
	const node = storageNodeOf(nodeMap.nodes.get(kind));
	if (!node || !isSlotBearingCompound(node)) throw new Error(`expected '${kind}' to assemble as a compound`);
	return Object.fromEntries(storageNodeOf(node).slots.map((slot) => [slot.fieldName ?? '', slot.arms?.held]));
}

const field = (name: string, content: unknown) => ({ type: 'FIELD', name, content });
const sym = (name: string) => ({ type: 'SYMBOL', name });
const str = (value: string) => ({ type: 'STRING', value });
const choice = (...members: unknown[]) => ({ type: 'CHOICE', members });
const seq = (...members: unknown[]) => ({ type: 'SEQ', members });
const repeat = (content: unknown) => ({ type: 'REPEAT', content });
const repeat1 = (content: unknown) => ({ type: 'REPEAT1', content });
const leaves = { digits: { type: 'PATTERN', value: '[0-9]+' }, word: { type: 'PATTERN', value: '[a-z]+' } };
const alias = (content: unknown, value: string, named: boolean) => ({ type: 'ALIAS', content, value, named });

function heldByName(nodeMap: NodeMap, kind: string): Record<string, readonly { arm: number; required: boolean }[] | undefined> {
	const node = nodeMap.nodes.get(kind);
	if (!node || !isSlotBearingCompound(node)) throw new Error(`expected '${kind}' to assemble as a compound`);
	return Object.fromEntries(storageNodeOf(node).slots.map((slot) => [slot.name, slot.arms?.held]));
}

function slotOf(nodeMap: NodeMap, kind: string, field: string) {
	const node = storageNodeOf(nodeMap.nodes.get(kind));
	if (!node || !isSlotBearingCompound(node)) throw new Error(`expected '${kind}' to assemble as a compound`);
	return { node, slot: node.slots.find((candidate) => candidate.fieldName === field)! };
}

describe('arm-crossing setters emission', () => {
	const listArm = (): { generatedIdTables: never; nodeMap: NodeMap } => {
		const { rules: catalogRules, ruleCatalog } = buildRuleCatalog({
			input: choice(field('items', { type: 'REPEAT1', content: sym('word') }), field('value', sym('digits'))),
			...leaves
		} as never);
		const raw: RawGrammar = { name: 'synth', fileTypes: [], rules: catalogRules, ruleCatalog, evaluateSynthesized: new Set<string>(), extras: [], externals: [], supertypes: [], factoryInline: [], inline: [], conflicts: [], precedences: [], word: null, references: [] };
		const assembled = assemblePredicted(raw);
		return { generatedIdTables: assembled.generatedIdTables as never, nodeMap: assembled.nodeMap };
	};

	it('clears the scalar arm when a parsed rest setter sets the list arm', () => {
		const wrap = emitWrap({ ...listArm(), grammar: 'synth' });
		expect(wrap).toMatch(/_value: undefined, _items: /);
	});

	it('clears the scalar arm when a built rest setter sets the list arm', () => {
		const factories = emitFactories({ ...listArm(), grammar: 'synth' });
		expect(factories).toMatch(/value: undefined, items: restItems/);
	});
});

describe('arm-crossing setters in a co-optional branch', () => {
	const branchArm = (): { generatedIdTables: never; nodeMap: NodeMap } => {
		const { rules: catalogRules, ruleCatalog } = buildRuleCatalog({
			input: choice(seq(field('left', sym('word')), { type: 'SEQ', multiplicity: 'optional', members: [{ ...field('exponent', sym('digits')), annotations: { coOptional: { required: true } } }, { ...field('sign', sym('word')), annotations: { coOptional: { required: false } } }] }), field('right', sym('word'))),
			...leaves
		} as never);
		const raw: RawGrammar = { name: 'synth', fileTypes: [], rules: catalogRules, ruleCatalog, evaluateSynthesized: new Set<string>(), extras: [], externals: [], supertypes: [], factoryInline: [], inline: [], conflicts: [], precedences: [], word: null, references: [] };
		const assembled = assemblePredicted(raw);
		return { generatedIdTables: assembled.generatedIdTables as never, nodeMap: assembled.nodeMap };
	};

	it('refuses the parsed surface of a choice whose arm holds a co-optional branch', () => {
		expect(() => emitWrap({ ...branchArm(), grammar: 'synth' })).toThrow(/optional branch/);
	});

	it('clears the other arm when a built setter in the branch sets a defined value', () => {
		const factories = emitFactories({ ...branchArm(), grammar: 'synth' });
		expect(factories).toMatch(/right: undefined, exponent: value/);
	});
});

describe('arm-crossing setters', () => {
	it('clears the slots only the old arm held and keeps a shared one', () => {
		const nodeMap = synthetic({
			input: choice(seq(field('shared', sym('digits')), field('left', sym('word'))), seq(field('right', sym('word')), field('shared', sym('digits')))),
			...leaves
		});
		const crossing = (name: string) => {
			const { node, slot } = slotOf(nodeMap, 'input', name);
			return armCrossingClears(node as never, node.slots, slot).map((cleared) => cleared.fieldName);
		};
		expect(crossing('right')).toEqual(['left']);
		expect(crossing('left')).toEqual(['right']);
		expect(crossing('shared')).toEqual([]);
	});

	it('clears a list on a parsed node with its empty form, and leaves the config absent', () => {
		const assembled = assembledOf({
			input: choice(seq(field('names', repeat1(sym('word'))), field('kind', sym('digits'))), field('other', sym('word'))),
			...leaves
		});
		const surfaces = { nodeMap: assembled.nodeMap, generatedIdTables: assembled.generatedIdTables as never, grammar: 'synth' };
		expect(emitWrap(surfaces)).toMatch(/_names: \[\],\s*_kind: undefined,\s*_other:/);
		expect(emitFactories(surfaces)).toMatch(/names: undefined,\s*kind: undefined,\s*other: value/);
	});

	it('types a setter without undefined only for a slot its arm requires, and only when no arm is empty', () => {
		const exclusive = synthetic({ input: choice(field('value', sym('digits')), field('arguments', sym('word'))), ...leaves });
		const { node: exclusiveNode, slot: value } = slotOf(exclusive, 'input', 'value');
		expect(armRequiredSlot(exclusiveNode as never, exclusiveNode.slots, value)).toBe(true);
		const withEmptyArm = synthetic({ input: choice(field('value', sym('digits')), seq(choice(field('arguments', sym('word')), { type: 'BLANK' }))), ...leaves });
		const { node, slot } = slotOf(withEmptyArm, 'input', 'value');
		expect(slot.arms).toBeDefined();
		expect(armRequiredSlot(node as never, node.slots, slot)).toBe(false);
	});

	it('types a setter with undefined for a slot whose clearing leaves a node another arm admits', () => {
		const nodeMap = synthetic({
			input: choice(seq(str('!'), field('tag', sym('word')), field('items', repeat1(sym('digits')))), seq(str('?'), field('tag', sym('word')))),
			...leaves
		});
		const { node, slot } = slotOf(nodeMap, 'input', 'items');
		expect(slot.arms).toBeDefined();
		expect(armRequiredSlot(node as never, node.slots, slot)).toBe(false);
	});

	it('types a setter without undefined when clearing the slot leaves what no arm admits, though an arm needs nothing', () => {
		const nodeMap = synthetic({ input: choice(seq(field('value', sym('digits')), field('arguments', sym('word'))), str(';')), ...leaves });
		const { node, slot } = slotOf(nodeMap, 'input', 'value');
		expect(slot.arms).toBeDefined();
		expect(armRequiredSlot(node as never, node.slots, slot)).toBe(true);
	});
});

describe('arms stamp', () => {
	it('holds a slot in an arm that writes its token as fixed text, not required there', () => {
		const nodeMap = synthetic({
			input: choice(
				seq(alias(sym('regular_start'), 'start', true), alias(sym('start_quote'), '"', false), field('contents', repeat(sym('word'))), alias(sym('end_quote'), '"', false)),
				seq(alias(sym('raw_start'), 'start', true), alias(sym('start_quote'), 'quote', true), field('raw', repeat(sym('word'))), alias(sym('end_quote'), 'quote', true))
			),
			regular_start: { type: 'PATTERN', value: '\\$' },
			raw_start: { type: 'PATTERN', value: '\\$+' },
			start_quote: { type: 'PATTERN', value: '"+' },
			end_quote: { type: 'PATTERN', value: '"+' },
			...leaves
		});
		const held = heldByName(nodeMap, 'input');
		expect(held['start_quote']).toEqual([
			{ arm: 1, required: true },
			{ arm: 0, required: false }
		]);
		expect(held['end_quote']).toEqual([
			{ arm: 1, required: true },
			{ arm: 0, required: false }
		]);
		expect(held['regular_start']).toEqual([{ arm: 0, required: true }]);
	});

	it('holds no fielded slot from another arm that writes its token unfielded', () => {
		const nodeMap = synthetic({
			input: choice(
				seq(field('contents', repeat(sym('word'))), alias(sym('quote_token'), '"', false)),
				seq(field('raw', repeat(sym('digits'))), field('quote', alias(sym('quote_token'), 'quote', true)))
			),
			quote_token: { type: 'PATTERN', value: '"+' },
			...leaves
		});
		expect(heldByName(nodeMap, 'input')['quote']).toEqual([{ arm: 1, required: true }]);
	});

	it('holds an unnamed terminal slot in an arm that writes one of its literals, and no fielded one', () => {
		const operatorOf = (operator: unknown) =>
			heldByName(synthetic({ input: choice(seq(field('left', sym('word')), str('+')), seq(field('right', sym('digits')), operator)), ...leaves }), 'input')['operator'];
		expect(operatorOf(choice(str('+'), str('-')))).toEqual([
			{ arm: 1, required: true },
			{ arm: 0, required: false }
		]);
		expect(operatorOf(field('operator', choice(str('+'), str('-'))))).toEqual([{ arm: 1, required: true }]);
	});

	it('holds no unnamed slot in an arm that writes the token inside a field', () => {
		const nodeMap = synthetic({
			input: choice(seq(field('left', sym('word')), field('marker', seq(str('+'), str('*')))), seq(field('right', sym('digits')), choice(str('+'), str('-')))),
			...leaves
		});
		expect(heldByName(nodeMap, 'input')['operator']).toEqual([{ arm: 1, required: true }]);
	});

	it('keeps an arm table when every arm holds every slot but the arms need different ones', () => {
		const nodeMap = synthetic({
			input: choice(
				seq(alias(sym('left_token'), 'left', true), alias(sym('middle_token'), 'middle', true), alias(sym('right_token'), ';', false)),
				seq(alias(sym('left_token'), ':', false), alias(sym('middle_token'), 'middle', true), alias(sym('right_token'), 'right', true))
			),
			left_token: { type: 'PATTERN', value: '[a-z]+' },
			middle_token: { type: 'PATTERN', value: '[A-Z]+' },
			right_token: { type: 'PATTERN', value: '[0-9]+' }
		});
		const node = storageNodeOf(nodeMap.nodes.get('input'));
		if (!(node instanceof AssembledBranch)) throw new Error("expected 'input' to assemble as a branch");
		expect(node.slots.every((slot) => slot.arms?.held.length === 2)).toBe(true);
		expect(exclusiveArmsOf(node, node.slots)?.arms.map((arm) => arm.needed)).toEqual([
			['left', 'middle'],
			['middle', 'rightToken']
		]);
	});

	it('holds a slot in each arm a spliced choice carries the fixed token onto', () => {
		const nodeMap = synthetic({
			input: choice(
				seq(alias(sym('quote_token'), '"', false), choice(field('first', sym('word')), field('second', sym('digits')))),
				seq(field('third', sym('word')), alias(sym('quote_token'), 'quote', true))
			),
			quote_token: { type: 'PATTERN', value: '"+' },
			...leaves
		});
		expect(heldByName(nodeMap, 'input')['quote_token']).toEqual([
			{ arm: 2, required: true },
			{ arm: 0, required: false },
			{ arm: 1, required: false }
		]);
	});

	it('records which arm holds each slot and whether the arm requires it', () => {
		const nodeMap = synthetic({ input: choice(field('value', sym('digits')), field('arguments', sym('word'))), ...leaves });
		expect(held(nodeMap, 'input')).toEqual({ value: [{ arm: 0, required: true }], arguments: [{ arm: 1, required: true }] });
	});

	it('records a slot two arms hold in both, each with its own requiredness', () => {
		const nodeMap = synthetic({
			input: choice(seq(field('shared', sym('digits')), field('left', sym('word'))), seq(field('right', sym('word')), field('shared', sym('digits')))),
			...leaves
		});
		expect(held(nodeMap, 'input')['shared']).toEqual([
			{ arm: 0, required: true },
			{ arm: 1, required: true }
		]);
		expect(held(nodeMap, 'input')['left']).toEqual([{ arm: 0, required: true }]);
	});

	it('records how many arms the choice has, counting an arm that holds no slot', () => {
		const nodeMap = synthetic({ input: choice(field('value', sym('digits')), field('arguments', sym('word')), str(';')), ...leaves });
		const node = nodeMap.nodes.get('input');
		if (!node || !isSlotBearingCompound(node)) throw new Error("expected 'input' to assemble as a compound");
		expect(storageNodeOf(node).slots.map((slot) => slot.arms?.armCount)).toEqual([3, 3]);
	});

	it('gives an arm that holds no slot a row with no keys, so a config that fills none builds', () => {
		const assembled = assembledOf({ input: choice(field('value', sym('digits')), field('arguments', sym('word')), str(';')), ...leaves });
		const kindEntries = collectKindEntries(assembled.nodeMap, assembled.generatedIdTables);
		const surface = builtTypeSurfaceOf(assembled.nodeMap.nodes.get('input')!, assembled.nodeMap, kindEntries)!;
		expect(surface.buildArgs).toContain("[['value', 'value'], ['arguments', 'arguments'], [never, never]]");
	});

	it('stamps a choice whose arms hold the same slots but need different ones', () => {
		const nodeMap = synthetic({
			input: choice(
				seq(str('!'), field('items', repeat1(sym('word'))), field('counts', repeat(sym('digits')))),
				seq(str('?'), field('items', repeat(sym('word'))), field('counts', repeat1(sym('digits'))))
			),
			...leaves
		});
		const node = nodeMap.nodes.get('input');
		if (!node || !isSlotBearingCompound(node)) throw new Error("expected 'input' to assemble as a compound");
		expect(exclusiveArmsOf(node as never, storageNodeOf(node).slots)?.arms).toEqual([
			{ keys: ['items', 'counts'], needed: ['items'] },
			{ keys: ['items', 'counts'], needed: ['counts'] }
		]);
	});

	it('leaves a choice whose arms hold the same slots unstamped', () => {
		const nodeMap = synthetic({
			input: choice(seq(field('value', sym('digits')), str('p')), seq(field('value', sym('word')), str('q'))),
			...leaves
		});
		expect(Object.values(held(nodeMap, 'input')).every((slot) => slot === undefined)).toBe(true);
	});

	it.each([
		['repeat', repeat],
		['repeat1', repeat1]
	])('leaves a choice under %s unstamped, since separate iterations may take different arms', (_, repeated) => {
		const nodeMap = synthetic({ input: repeated(choice(field('value', sym('digits')), field('arguments', sym('word')))), ...leaves });
		expect(Object.values(held(nodeMap, 'input')).every((slot) => slot === undefined)).toBe(true);
	});

	it('leaves a choice that is not a rule of arms with slots unstamped', () => {
		const nodeMap = synthetic({ input: seq(field('value', sym('digits')), choice(str('p'), str('q'))), ...leaves });
		expect(Object.values(held(nodeMap, 'input')).every((slot) => slot === undefined)).toBe(true);
	});

	describe('real grammars', () => {
		let rust: NodeMap;
		let typescript: NodeMap;
		let typescriptSurface: (kind: string) => ReturnType<typeof builtTypeSurfaceOf>;
		let rustSurface: (kind: string) => ReturnType<typeof builtTypeSurfaceOf>;

		beforeAll(async () => {
			const assembledRust = assemblePredicted(await evaluatePackage(grammarPackage('rust')));
			rust = assembledRust.nodeMap;
			const rustKindEntries = collectKindEntries(rust, assembledRust.generatedIdTables);
			rustSurface = (kind) => builtTypeSurfaceOf(rust.nodes.get(kind)!, rust, rustKindEntries);
			const assembled = assemblePredicted(await evaluatePackage(grammarPackage('typescript')));
			typescript = assembled.nodeMap;
			const kindEntries = collectKindEntries(typescript, assembled.generatedIdTables);
			typescriptSurface = (kind) => builtTypeSurfaceOf(typescript.nodes.get(kind)!, typescript, kindEntries);
		}, FULL_PIPELINE_TIMEOUT);

		it('stamps the two arms of rust attribute_input', () => {
			expect(held(rust, 'attribute_input')).toEqual({ value: [{ arm: 0, required: true }], arguments: [{ arm: 1, required: true }] });
		});

		it('prints the row of rust attribute_input as the helper over its two arms', () => {
			const surface = rustSurface('attribute_input')!;
			expect(surface.buildArgs).toMatch(/^ArmRows<\[config\?: /);
			expect(surface.buildArgs).toContain("[['value', 'value'], ['arguments', 'arguments']]");
			expect(surface.looseArgs).toMatch(/^ArmRows</);
		});

		it('keeps typescript public_field_definition_plain one config, since its arms differ only in flags', () => {
			expect(typescriptSurface('public_field_definition_plain')!.buildArgs).not.toContain('ArmRows');
			expect(typescriptSurface('public_field_definition_plain')!.looseArgs).not.toContain('ArmRows');
		});
	});
});
