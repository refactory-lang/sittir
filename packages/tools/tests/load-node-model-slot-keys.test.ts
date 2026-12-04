import { describe, expect, it } from 'vitest';
import { loadLanguageForGrammar, loadNodeModel, treeParser, type TSNode } from '../src/validate/common.ts';
import { readIdentityOf } from '../src/validate/read-render-parse.ts';

describe('loadNodeModel slot tables', () => {
	it('key a slot by its model name, which a factory input and its accessor share', async () => {
		const model = await loadNodeModel('rust');
		expect(Object.keys(model.slotKinds.argument!)).toEqual(['attributeItems', 'expression']);
		expect(model.slotMultiple.argument).toEqual({ attributeItems: true, expression: false });
		expect(model.slotRequired.argument).toEqual({ attributeItems: false, expression: true });
	});

	it("give an alias its storage's slots under the alias's own kind", async () => {
		const model = await loadNodeModel('python');
		expect(model.slotRequired.format_expression?.expression).toBe(true);
		expect(Object.keys(model.factorySlots.method_declaration ?? {})).toContain('name');
		expect(model.typeNames.method_declaration).toBe('MethodDeclaration');
		expect(model.modelTypes.method_declaration).not.toBe('alias');
	});

	it("reads python's fixed __init__ name as the word", async () => {
		using parser = treeParser(await loadLanguageForGrammar('python'));
		using tree = parser.parse('class A:\n    def __init__(self):\n        pass\n');
		const named = (node: TSNode): TSNode | undefined =>
			node.text === '__init__' && node.childCount === 0 ? node : Array.from({ length: node.childCount }, (_, at) => named(node.child(at)!)).find((hit) => hit !== undefined);
		const name = named(tree.root)!;
		expect(name.grammarId).not.toBe(name.typeId);
		expect(readIdentityOf((await loadNodeModel('python')).relaxes)(name)).toBe(name.typeId);
	});
});
