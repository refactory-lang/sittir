import { describe, expect, it } from 'vitest';
import { assemblePredicted } from '../../../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../../../__tests__/helpers/temp-grammar.ts';
import { EMPTY_VOCABULARY } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import type { Vocabulary } from '../../../../bindings/vocabulary.ts';
import { hydrateSlotRefs } from '../../../../compiler/assemble.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitPortable } from '../index.ts';

const SLOTS = { 'pattern.pair': ['key'], 'statement.use': ['name'], 'identifier.qualified': ['qualifier', 'name'] } as const;

const vocabulary = (): Vocabulary => {
	const kinds = new Map(
		Object.entries(SLOTS).map(([path, slots]) => [path, { name: path, own: new Map(slots.map((slot) => [slot, { optional: true, modifier: false, slot: true }])), parent: undefined, refines: undefined }])
	) as unknown as Vocabulary['kinds'];
	const built: Vocabulary = { ...EMPTY_VOCABULARY, kinds, slots: (path) => kinds.get(path)?.own ?? new Map(), composedAs: () => built };
	return built;
};

async function portableOf() {
	const raw = await evaluateTempGrammar(
		{
			extras: '/\\s/',
			rules: [
				'source: ($) => repeat(choice($.pair, $.use))',
				"use: ($) => seq('use', field('name', $.dotted_name))",
				"pair: ($) => seq('{', field('key', $.dotted_name), '}')",
				"dotted_name: ($) => seq(field('qualifier', optional(seq($.word, '.'))), field('name', $.word))"
			].join(', ')
		},
		'',
		{ bindings: "edits: { pair: { 'key:': ($) => edit(copy('dotted_name'), { 'qualifier:': seq($.word, '.') }) } }" }
	);
	const { nodeMap, generatedIdTables } = assemblePredicted(raw);
	hydrateSlotRefs(nodeMap);
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const claims = [
		'(pair) @pattern.pair',
		'(pair key: (_) @key)',
		'(use) @statement.use',
		'(use name: (_) @name)',
		'(dotted_name) @identifier.qualified',
		'(dotted_name qualifier: (_) @qualifier)',
		'(dotted_name name: (_) @name)',
		'(word) @identifier'
	];
	const input = { grammar: 'g', bindings: await readBindings(claims.join('\n')), model: slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw), textTokens: new Set<string>(), layoutSlots: [], vocabulary: vocabulary() };
	const { typed, emit } = emitPortable(input, nodeMap, kindEntries, new Map());
	return { map: typed.map, emit, copy: nodeMap.nodes.get('_dotted_name_pair')! };
}

describe('a claimed kind one slot holds by a copy that narrows it', () => {
	it("is typed there as the kind narrowed, declared once in the map's module, under its source's name and its own kind id, since the copy has no name in the generated code", async () => {
		const { map, emit, copy } = await portableOf();
		expect(copy.foldedInto?.kind).toBe('dotted_name');
		const name = `DottedName$${copy.kindId}`;
		expect(map).toContain(`export type ${name} = { readonly $type: TSKindId.DottedName; readonly qualifier: () => T.Word };`);
		expect(map).not.toContain(copy.typeName);
		expect(emit.narrowings[copy.kindId!]).toBe(name);
		expect(emit.copies).toEqual([name]);
	});
});
