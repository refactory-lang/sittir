import { describe, expect, it } from 'vitest';
import { grammarPackage } from '../../grammars.ts';
import { compileGrammar } from '../compile.ts';
import { loadPackageIdTables } from '../generated-metadata.ts';
import { buildNodeModel } from '../../emitters/node-model.ts';
import { resolvedModelNodes } from '../../bindings/input.ts';
import { aliasEnvelopeStorages } from '../alias-envelopes.ts';
import { CHOICE, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { AssembledAlias, aliasesByStorage, storageNodeOf } from '../model/node-map.ts';

const generatedIdTables = await loadPackageIdTables(grammarPackage('typescript'));
const { nodeMap } = await compileGrammar({ package: grammarPackage('typescript'), generatedIdTables });

describe('an alias over a visible kind is an AssembledAlias', () => {
	const alias = nodeMap.nodes.get('interface_body')!;
	const storage = nodeMap.nodes.get('object_type')!;

	it('has model type alias and finds its storage node by type id', () => {
		expect(alias).toBeInstanceOf(AssembledAlias);
		expect(alias.modelType).toBe('alias');
		if (alias.modelType !== 'alias') return;
		expect(alias.storageNode).toBe(storage);
		expect(alias.storageTypeId).toBe(storage.kindId);
		expect(storageNodeOf(alias)).toBe(storage);
		expect(aliasesByStorage(nodeMap).get(storage.kindId!)).toContain(alias);
	});

	it('keeps its own kind, kind id, names and token form, and no shape', () => {
		expect(alias.kind).toBe('interface_body');
		expect(alias.kindId).not.toBe(storage.kindId);
		expect(alias.typeName).not.toBe(storage.typeName);
		expect(alias.tokenForm).toBe(false);
		for (const storageFact of ['slots', 'ruleMetadata', 'foldsFixedWord', 'delimited']) expect(storageFact in alias).toBe(false);
		expect(Object.getPrototypeOf(alias)).toBe(AssembledAlias.prototype);
	});

	it('has no node for a display of the word, and makes this_type an alias of this', () => {
		const identifier = nodeMap.nodes.get('identifier')!;
		for (const kind of ['type_identifier', 'property_identifier', 'statement_identifier', 'shorthand_property_identifier', 'shorthand_property_identifier_pattern'])
			expect(nodeMap.nodes.has(kind)).toBe(false);
		expect(identifier.modelType).toBe('pattern');
		expect(storageNodeOf(nodeMap.nodes.get('this_type')!)).toBe(nodeMap.nodes.get('this'));
	});
});

describe('the lazy storage node', () => {
	const identity = nodeMap.nodes.get('interface_body')!;

	it('looks its storage up on first read and keeps it', () => {
		const table = new Map(nodeMap.nodeByKindId);
		const alias = new AssembledAlias(identity as never, nodeMap.nodes.get('object_type')!.kindId!, table);
		const first = alias.storageNode;
		table.clear();
		expect(alias.storageNode).toBe(first);
	});

	it('throws alias-storage-missing when no node has its storage kind id', () => {
		const alias = new AssembledAlias(identity as never, -1, new Map());
		expect(() => alias.storageNode).toThrow(/alias-storage-missing|no node has its storage kind id -1/);
	});
});

describe('an alias in the node model', () => {
	const model = buildNodeModel(nodeMap, generatedIdTables);

	it('writes its own builder route, and resolves with it over its storage', () => {
		const entry = model.nodes.find((node) => node.kind === 'interface_body')!;
		expect(entry).toMatchObject({ modelType: 'alias', storageNode: 'object_type', builderPath: ['interfaceBody'] });
		const resolved = resolvedModelNodes(model.nodes as never) as readonly { kind: string; builderPath?: readonly string[]; builderPathAlternates?: unknown }[];
		const body = resolved.find((node) => node.kind === 'interface_body')!;
		expect(body.builderPath).toEqual(['interfaceBody']);
		expect(body.builderPathAlternates).toBeUndefined();
		expect((body as { storageNode?: string }).storageNode).toBe('object_type');
		expect(resolved.find((node) => node.kind === 'object_type')!.builderPathAlternates).toEqual([['primaryType', 'object']]);
	});
});

describe('the storages of an alias envelope', () => {
	const rules = { label: { type: CHOICE, members: [{ type: SYMBOL, name: 'word' }, { type: SYMBOL, name: 'keyword' }] } };
	const kindEntries = [{ kind: '_label', id: 3, alias: true }, { kind: 'word', id: 1 }, { kind: 'keyword', id: 2 }];

	it('reports none for a display of the word, which has no kind of its own to store', () => {
		expect(aliasEnvelopeStorages(rules as never, kindEntries as never, 'word').size).toBe(0);
	});

	it('refuses several storages that do not include the word', () => {
		expect(() => aliasEnvelopeStorages(rules as never, kindEntries as never, null)).toThrow(/alias envelope 'label' has 2 storages/);
	});

	it('reports none for a display over several tokens, which each stay a leaf of their own', () => {
		const tokens = kindEntries.map((entry) => (entry.alias === true ? entry : { ...entry, terminal: true }));
		expect(aliasEnvelopeStorages(rules as never, tokens as never, null).size).toBe(0);
	});
});
