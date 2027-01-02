import { describe, expect, it } from 'vitest';
import { CHOICE, FIELD, PATTERN, REPEAT, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types';
import { buildNodeMap } from '../../../../__tests__/helpers/synth-node-map.ts';
import { declaredVocabulary } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import { canonicalFacts } from '../../../../bindings/vocabulary.ts';
import { hydrateSlotRefs } from '../../../../compiler/assemble.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitPortable } from '../index.ts';

const sym = (name: string) => ({ type: SYMBOL, name });
const str = (value: string) => ({ type: STRING, value });
const seq = (...members: readonly unknown[]) => ({ type: SEQ, members });
const field = (name: string, content: unknown) => ({ type: FIELD, name, content });
const choice = (...members: readonly unknown[]) => ({ type: CHOICE, members });
const optional = (content: unknown) => choice(content, { type: 'BLANK' });

const RULES = {
	program: { type: REPEAT, content: choice(sym('literal'), sym('group')) },
	literal: seq(field('type', choice(sym('list'), sym('name'))), str('{'), field('body', sym('name')), str('}')),
	group: seq(str('('), optional(field('type', sym('name'))), str(')')),
	list: seq(str('['), str(']'), field('element', sym('name'))),
	name: { type: PATTERN, value: '[a-z]+' }
} as never;

const VOCABULARY = {
	...declaredVocabulary({
		'expression.collection.list': { type: false, items: false },
		'expression.collection.struct': { type: false, fields: false },
		'element.pair': { type: false, fields: false },
		'type.list': { element: false },
		identifier: {}
	}),
	namespaces: new Set(['expression', 'expression.collection', 'type']),
	aliases: [{ name: 'Expression.Composite', path: 'expression.composite', targetName: 'Expression.Collection.Any', target: 'expression.collection', feature: undefined }]
};

const LIST = '(literal type: (list) body: (_) @items) @expression.collection.list';
const STRUCT = '(literal type: (name) body: (_) @fields) @expression.collection.struct';

const emit = async (...claims: readonly string[]) => {
	const { nodeMap, generatedIdTables } = buildNodeMap(RULES);
	hydrateSlotRefs(nodeMap);
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), { rules: RULES, supertypes: [] });
	const written = await readBindings(['(literal) @expression.composite', '(literal type: (_) @type)', '(list element: (_) @element) @type.list', '(name) @identifier', ...claims].join('\n'));
	const input = { grammar: 'g', bindings: canonicalFacts(written, VOCABULARY, model), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary: VOCABULARY };
	return emitPortable(input, nodeMap, kindEntries, new Map());
};

describe('a claim on an alias of a namespace', () => {
	it("has no slots and no build, and each form reads and builds by its own claim", async () => {
		const { emit: emitted, pickDiagnostics } = await emit(LIST, STRUCT);
		expect(pickDiagnostics.filter(({ code }) => code.startsWith('portable-slot'))).toEqual([]);
		expect(Object.entries(emitted.table.paths).flatMap(([path, { arms }]) => (path.startsWith('expression') ? [[path, arms.map(({ slots }) => slots.map(({ name }) => name))]] : []))).toEqual([
			['expression.collection', []],
			['expression.collection.list', [['type', 'items']]],
			['expression.collection.struct', [['type', 'fields']]]
		]);
	});

	it('stops generation at a form that has no claim of its own, and names it', async () => {
		await expect(emit(LIST)).rejects.toThrow('literal reads as expression.collection, a path no build takes, when no refinement of it holds: literal { type: name }');
	});

	it('stops at a form that is claimed outside the namespace', async () => {
		await expect(emit(LIST, '(literal type: (name) body: (_) @fields) @element.pair')).rejects.toThrow('literal reads as expression.collection, a path no build takes, when no refinement of it holds: literal { type: name }');
	});

	it('stops at such a form, too, where the kind needs no slot to be built', async () => {
		const named = ['(group) @expression.composite', '(group type: (_) @type)', '(group type: (name)) @expression.collection.struct'];
		await expect(emit(LIST, STRUCT, ...named)).rejects.toThrow('group reads as expression.collection, a path no build takes, when no refinement of it holds: group { type: none }');
		const { emit: emitted } = await emit(LIST, STRUCT, ...named, '(group !type) @expression.collection.list');
		expect(emitted.table.paths['expression.collection']?.arms).toEqual([]);
	});
});
