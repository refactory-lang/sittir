import { describe, expect, it } from 'vitest';
import type { ModelSlot } from '@semmetree/model/node-model-portable';
import { type GrammarInput, type ModelNode, readBindings, resolveRoutes } from '../index.ts';
import { EMPTY_VOCABULARY } from '../../__tests__/helpers/vocabulary.ts';

const slot = (name: string, kinds: readonly string[], extra: Partial<ModelSlot> = {}): ModelSlot => ({
	name,
	propertyName: name,
	required: true,
	multiple: false,
	storage: 'verbatim',
	kinds,
	terminals: [],
	...extra
});

const node = (kind: string, slots: readonly ModelSlot[] = []): ModelNode => ({
	kind,
	modelType: 'branch',
	unit: false,
	layout: false,
	seated: false,
	anon: false,
	hidden: false,
	clone: false,
	slots,
	subtypes: [],
	defaultSubtype: null,
	elementKinds: [],
	enumMembers: [],
	text: null,
	pattern: null,
	variantOf: null,
	splitFrom: null,
	aliasStorage: null,
	interiorPart: null,
	textLeavesThrough: [],
	shownAs: [],
	spells: []
});

const MODEL: readonly ModelNode[] = [
	node('import_statement', [slot('name', ['identifier', 'dot'], { required: false }), slot('path', ['str'])]),
	node('wrapper', [slot('body', ['import_statement'])]),
	node('identifier'),
	node('dot'),
	node('str')
];

const grammar = async (bindings: string): Promise<GrammarInput> => ({
	grammar: 'g',
	bindings: await readBindings(bindings),
	model: new Map(MODEL.map((n) => [n.kind, n])),
	textTokens: new Set(),
	layoutSlots: [],
	vocabulary: EMPTY_VOCABULARY
});

const stamps = async (...claims: readonly string[]): Promise<Readonly<Record<string, readonly string[]>>> =>
	Object.fromEntries((resolveRoutes(await grammar(claims.join('\n'))).readEntries.get('import_statement') ?? []).map((entry) => [entry.vocab, entry.refines]));

describe('a read entry stamps the paths it refines', () => {
	it('links a tested claim outside the base path to the base its kind reads as, though the base path names the kind', async () => {
		expect(await stamps('(import_statement) @statement.import', '(import_statement name: (dot)) @clause.import.wildcard')).toEqual({ 'clause.import.wildcard': ['statement.import'], 'statement.import': [] });
	});

	it('stamps a refinement inside the base path from how the paths nest', async () => {
		expect(await stamps('(import_statement) @statement.import', '(import_statement name: (dot)) @statement.import.wildcard')).toEqual({ 'statement.import.wildcard': ['statement.import'], 'statement.import': [] });
	});

	it('links to the deepest base, and through it to every path the base refines', async () => {
		const read = await stamps('(import_statement) @statement', '(import_statement) @statement.import', '(import_statement name: (dot)) @clause.import.wildcard');
		expect([...(read['clause.import.wildcard'] ?? [])].sort()).toEqual(['statement', 'statement.import']);
		expect(read).toMatchObject({ 'statement.import': ['statement'], statement: [] });
	});

	it('stamps every path whose facts it has, not only its prefix', async () => {
		const read = await stamps('(import_statement) @literal.string', '(import_statement name: (dot)) @literal.string.raw', '(import_statement path: (str)) @literal.string.bytes', '(import_statement name: (dot) path: (str)) @literal.string.bytes.raw');
		expect([...(read['literal.string.bytes.raw'] ?? [])].sort()).toEqual(['literal.string', 'literal.string.bytes', 'literal.string.raw']);
	});

	it('links no untested claim outside the base path, which names the kind a second way', async () => {
		expect(await stamps('(import_statement) @statement.import', '(import_statement) @clause.import.other')).toEqual({ 'clause.import.other': [], 'statement.import': [] });
	});

	it('links no claim to a base at another placement', async () => {
		expect((await stamps('(import_statement) @statement.import', '(wrapper (import_statement name: (dot)) @clause.import.wildcard)'))['clause.import.wildcard']).toEqual([]);
	});

	it('takes no base that already has the claim\'s facts, so no two entries refine each other', async () => {
		const read = await stamps('(import_statement) @literal.string.bytes.raw', '(import_statement name: (dot)) @literal.string.raw');
		expect(read).toEqual({ 'literal.string.bytes.raw': ['literal.string.raw'], 'literal.string.raw': [] });
	});

	it('links no tested claim at its base\'s own path, though the kind has another name', async () => {
		expect(await stamps('(import_statement) @statement.import', '(import_statement name: (dot)) @statement.import', '(import_statement) @clause.import.other')).toEqual({
			'statement.import': [],
			'clause.import.other': []
		});
	});

	it('links no tested claim whose path already has a base\'s facts, though the kind has another name', async () => {
		const read = await stamps('(import_statement) @literal.string.raw', '(import_statement name: (dot)) @literal.string.bytes.raw', '(import_statement) @clause.import.other');
		expect(read['literal.string.bytes.raw']).toEqual(['literal.string.raw']);
	});

	it('refuses a tested claim outside two bases that neither refines', async () => {
		await expect(stamps('(import_statement) @statement.import', '(import_statement) @clause.import.other', '(import_statement name: (dot)) @clause.import.wildcard')).rejects.toThrow(
			/clause\.import\.wildcard.*statement\.import.*clause\.import\.other|clause\.import\.wildcard.*clause\.import\.other.*statement\.import/
		);
	});
});
