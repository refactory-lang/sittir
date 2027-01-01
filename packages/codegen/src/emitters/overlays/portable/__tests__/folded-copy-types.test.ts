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

type Slots = Readonly<Record<string, readonly string[]>>;

const vocabulary = (slots: Slots): Vocabulary => {
	const kinds = new Map(
		Object.entries(slots).map(([path, names]) => [path, { name: path, own: new Map(names.map((slot) => [slot, { optional: true, modifier: false, slot: true }])), parent: undefined, refines: undefined }])
	) as unknown as Vocabulary['kinds'];
	const built: Vocabulary = { ...EMPTY_VOCABULARY, kinds, slots: (path) => kinds.get(path)?.own ?? new Map(), composedAs: () => built };
	return built;
};

interface Held {
	readonly kinds: readonly [name: string, key: string];
	readonly rules: readonly string[];
	readonly edits: string;
	readonly claims: readonly string[];
	readonly slots: Slots;
}

async function portableOf({ kinds: [name, key], rules, edits, claims, slots }: Held) {
	const raw = await evaluateTempGrammar(
		{
			extras: '/\\s/',
			rules: ['source: ($) => repeat(choice($.pair, $.use))', `use: ($) => seq('use', field('name', $.${name}))`, `pair: ($) => seq('{', field('key', $.${key}), '}')`, ...rules].join(', ')
		},
		'',
		{ bindings: `edits: { ${edits} }` }
	);
	const { nodeMap, generatedIdTables } = assemblePredicted(raw);
	hydrateSlotRefs(nodeMap);
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const bindings = await readBindings(['(pair) @pattern.pair', '(pair key: (_) @key)', '(use) @statement.use', '(use name: (_) @name)', '(word) @identifier', ...claims].join('\n'));
	const input = {
		grammar: 'g',
		bindings,
		model: slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw),
		textTokens: new Set<string>(),
		layoutSlots: [],
		vocabulary: vocabulary({ 'pattern.pair': ['key'], 'statement.use': ['name'], ...slots })
	};
	const { map, emit } = emitPortable(input, nodeMap, kindEntries, new Map());
	return { map, emit, nodeMap };
}

describe('a claimed kind one slot holds by a copy that narrows it', () => {
	it("is typed there as the kind narrowed, declared once in the map's module, under its source's name and its own kind id, since the copy has no name in the generated code", async () => {
		const { map, emit, nodeMap } = await portableOf({
			kinds: ['dotted_name', 'dotted_name'],
			rules: ["dotted_name: ($) => seq(field('qualifier', optional(seq($.word, '.'))), field('name', $.word))"],
			edits: "pair: { 'key:': ($) => edit(copy('dotted_name'), { 'qualifier:': seq($.word, '.') }) }",
			claims: ['(dotted_name) @identifier.qualified', '(dotted_name qualifier: (_) @qualifier)', '(dotted_name name: (_) @name)'],
			slots: { 'identifier.qualified': ['qualifier', 'name'] }
		});
		const copy = nodeMap.nodes.get('_dotted_name_pair')!;
		expect(copy.foldedInto?.kind).toBe('dotted_name');
		const name = `DottedName$${copy.kindId}`;
		expect(map.source).toContain(`export type ${name} = { readonly $type: TSKindId.DottedName; readonly qualifier: () => T.Word };`);
		expect(map.source).not.toContain(copy.typeName);
		expect(emit.narrowings[copy.kindId!]).toBe(name);
		expect(emit.copies).toEqual([name]);
	});

	it("imports the array type a copy's list needs, where the copy holds at least one item", async () => {
		const { map } = await portableOf({
			kinds: ['names', 'names'],
			rules: ["names: ($) => seq('<', field('item', repeat($.word)), '>')"],
			edits: "pair: { 'key:': ($) => edit(copy('names'), { 'item:': repeat1($.word) }) }",
			claims: ['(names) @element.names', '(names item: (_) @items)'],
			slots: { 'element.names': ['items'] }
		});
		expect(map.source).toContain('NonEmptyArray<T.Word>');
		expect(map.source).toContain("import type { NonEmptyArray } from '@semmetree/types';");
	});

	const taggedIn = (placed: readonly string[], slots: Slots) => {
		const tagged = (kind: string, item: string) => `${kind}: ($) => seq(optional(field('tag', $.tag)), field('item', $.${item}))`;
		return portableOf({
			kinds: ['tagged', 'numbered'],
			rules: [tagged('tagged', 'word'), tagged('numbered', 'num'), "tag: ($) => seq('@', field('name', $.word))", 'num: () => /[0-9]+/'],
			edits: "tagged: { '.': merge('labelled', ['tagged', 'numbered']) }",
			claims: [
				...['tagged', 'numbered'].flatMap((kind) => [
					`(${kind} tag: (tag) item: (_) @item) @element.tagged`,
					`(${kind} tag: (_) @tag)`,
					`((${kind} (tag)? @dropped item: (_) @element) (#set! reason "read as its item unless it has a tag"))`
				]),
				...placed,
				'(tag name: (_) @name) @element.tag',
				'(num) @literal.number'
			],
			slots: { 'element.tagged': ['tag', 'item'], 'element.tag': ['name'], ...slots }
		});
	};
	const NARROWED = [['Numbered'], ['Tagged']];

	it('is typed narrowed at its own path, and leaves its item as it is, where it reads as its item unless it has a tag', async () => {
		const { map, nodeMap } = await taggedIn([], {});
		expect(nodeMap.nodes.get('numbered')!.foldedInto?.kind).toBe('labelled');
		expect(map.exact.get('pattern.pair')!.get('key')!.narrowings).toEqual({ 'element.tagged': NARROWED });
	});

	it('is typed narrowed at the path it reads as only inside its holder, and at no other holder', async () => {
		const placed = ['tagged', 'numbered'].map((kind) => `(pair key: (${kind} tag: (tag) item: (_) @item) @element.keyed)`);
		const { map } = await taggedIn(placed, { 'element.keyed': ['tag', 'item'] });
		expect(map.exact.get('pattern.pair')!.get('key')!.narrowings).toEqual({ 'element.keyed': NARROWED, 'element.tagged': NARROWED });
		expect(map.exact.get('statement.use')!.get('name')!.narrowings).toEqual({ 'element.tagged': NARROWED });
	});
});
