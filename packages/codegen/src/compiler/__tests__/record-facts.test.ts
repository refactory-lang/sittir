import { beforeAll, describe, expect, it } from 'vitest';
import { compileGrammar, type Compilation } from '../compile.ts';
import { grammarPackage } from '../../grammars.ts';
import { slotTextKinds } from '../model/bare-text.ts';
import { storageNodeOf, type AssembledList } from '../model/node-map.ts';

describe("the record's facts, on the compiled python model", () => {
	let python: Compilation;
	beforeAll(async () => {
		python = await compileGrammar({ package: grammarPackage('python') });
	}, 120_000);

	it('holds the map facts on the node map', () => {
		expect([...python.nodeMap.layout]).toContain('_newline');
		expect(python.nodeMap.spelledTrivia).toEqual({ reason: "ir.comment is one kind, 'comment'" });
		expect(python.nodeMap.reservedWordsets.global).toContain('def');
	});

	it('holds what a kind accepts bare, and the leaves its text goes through, on the node', () => {
		const accepts = [...python.nodeMap.nodes.values()].filter((node) => node.bareAccepts !== undefined && node.bareAccepts.size > 0);
		const through = [...python.nodeMap.nodes.values()].filter((node) => node.textLeavesThrough.length > 0);
		expect(accepts.length).toBeGreaterThan(0);
		expect(through.length).toBeGreaterThan(0);
	});

	it('says a text builds the wrapper that takes it, not the leaf the wrapper holds', () => {
		const [content] = storageNodeOf(python.nodeMap.nodes.get('case_pattern')!).slots;
		expect(python.nodeMap.nodes.get('_simple_pattern')!.textLeavesThrough).toContain('wildcard_pattern');
		expect(slotTextKinds(content!, new Set(['wildcard_pattern']), python.nodeMap)).toEqual({ leaves: ['_simple_pattern'], keywords: [], arm: undefined, leafArms: [] });
	});

	it('counts a kind built from its whole text among those leaves, though it has slots: a number with a marker', () => {
		const through = python.nodeMap.nodes.get('_simple_pattern')!.textLeavesThrough;
		for (const kind of ['integer_decimal_imaginary', 'integer_decimal_long', 'integer_hex_plain', 'float_point']) expect(through).toContain(kind);
	});

	it('holds a list\'s default delimiter on the list', () => {
		const lists = [...python.nodeMap.nodes.values()].filter((node): node is AssembledList => node.modelType === 'list');
		expect(lists.map((list) => list.defaultDelimiter)).toContain('Delimiter.None');
	});

	it('holds the one interior part of a compound on the node', () => {
		expect([...python.nodeMap.nodes.values()].some((node) => node.interiorPart !== undefined)).toBe(true);
	});

	it('holds a hoisted slot\'s wrapper chain on the slot', () => {
		const slots = [...python.nodeMap.nodes.values()].flatMap((node) => (node.modelType === 'alias' ? [] : node.slots));
		expect(slots.some((slot) => slot.chain !== undefined)).toBe(true);
	});

	it('holds the factory map as map, node and slot fields', () => {
		const nodes = [...python.nodeMap.nodes.values()];
		expect(Object.keys(python.nodeMap.fieldAliasMap).length).toBeGreaterThan(0);
		expect(python.nodeMap.polymorphVariants).toBeDefined();
		expect(nodes.some((node) => node.factoryShape !== undefined)).toBe(true);
		expect(nodes.flatMap((node) => (node.modelType === 'alias' ? [] : node.slots)).some((slot) => slot.valueSource)).toBe(true);
	});

	it('holds the displays a kind is shown as on the node', () => {
		expect([...python.nodeMap.nodes.values()].some((node) => node.shownAs !== undefined)).toBe(true);
	});

	it('holds a seat on the value, and no element seats where python has none', () => {
		const nodes = [...python.nodeMap.nodes.values()];
		const values = nodes.flatMap((node) => (node.modelType === 'alias' ? [] : node.slots.flatMap((slot) => slot.values)));
		expect(values.some((value) => value.seat !== undefined)).toBe(true);
		expect(nodes.filter((node) => node.elementSeats !== undefined)).toEqual([]);
	});
});
