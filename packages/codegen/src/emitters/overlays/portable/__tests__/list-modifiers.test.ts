import { beforeAll, describe, expect, it } from 'vitest';
import { bootstrapDir, isBootstrapped } from '../../../../bootstrap/bootstrap.ts';
import { assemblePredicted } from '../../../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../../../__tests__/helpers/temp-grammar.ts';
import { declaredVocabulary } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, resolveModifiers, slotModelOf } from '../../../../bindings/index.ts';
import type { Vocabulary } from '../../../../bindings/vocabulary.ts';
import { hydrateSlotRefs } from '../../../../compiler/assemble.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitThroughPin } from '../../../pinned/__tests__/support.ts';
import { emitPortable, type PortableOutputs } from '../index.ts';

interface Emitted {
	readonly outputs: PortableOutputs;
	readonly id: (kind: string) => number;
}

const emittedOf = async (rules: readonly string[], claims: readonly string[], vocabulary: Vocabulary): Promise<Emitted> => {
	const raw = await evaluateTempGrammar({ extras: '/\\s/', rules: rules.join(', ') }, '');
	const { nodeMap, generatedIdTables } = assemblePredicted(raw);
	hydrateSlotRefs(nodeMap);
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw);
	const bindings = resolveModifiers(await readBindings(claims.join('\n')), vocabulary, model);
	return {
		outputs: emitPortable({ grammar: 'g', bindings, model, textTokens: new Set(), layoutSlots: [], vocabulary }, nodeMap, kindEntries, new Map()),
		id: (kind) => kindEntries.find((entry) => entry.kind === kind)!.id
	};
};

describe('two modifiers whose keywords are items of one list slot', () => {
	const PATH = 'clause.requires';
	const RULES = [
		'source: ($) => repeat($.requires)',
		"requires: ($) => seq('requires', repeat(field('modifiers', $.requires_modifier)), field('module', $.identifier), ';')",
		"requires_modifier: () => choice('transitive', 'static')",
		'identifier: () => /[a-z]+/'
	];
	const CLAIMS = [`(requires) @${PATH}`, '(requires module: (_) @module)', '(requires modifiers: "static" @static)', '(requires modifiers: "transitive" @transitive)'];
	let emitted: Emitted;

	beforeAll(async () => {
		emitted = await emittedOf(RULES, CLAIMS, declaredVocabulary({ [PATH]: { module: false, transitive: true, static: true } }));
	}, 120_000);

	it('are each marked as one of many at the slot they fill', () => {
		const { outputs, id } = emitted;
		const { modifiers } = outputs.emit.table.paths[PATH]!.arms[0]!;
		expect(Object.entries(modifiers).map(([flag, { presets }]) => [flag, presets.map(({ steps, kind }) => [steps.at(-1)!.key, steps.at(-1)!.many, kind])])).toEqual([
			['static', [['modifiers', true, id('static_keyword')]]],
			['transitive', [['modifiers', true, id('transitive_keyword')]]]
		]);
	});

	it.skipIf(!isBootstrapped(bootstrapDir()))("are built as the items of that list, in the grammar's order", () => {
		const { outputs, id } = emitted;
		const { text, diagnostics } = emitThroughPin('src/portable/build.ts', outputs.emit);
		expect(diagnostics).toEqual([]);
		const itemOf = (flag: string): string => `...(input.$modifiers ?? []).includes('${flag}') ? [${id(`${flag}_keyword`)}] as const : []`;
		expect(text).toContain(`modifiers: [${itemOf('transitive')}, ${itemOf('static')}]`);
	}, 150_000);
});

describe('a list that holds what a path names, a modifier, a list slot and a slot of one item', () => {
	const PATH = 'declaration.method';
	const RULES = [
		'source: ($) => repeat($.method)',
		"method: ($) => seq(optional(field('modifiers', $.modifiers)), field('name', $.identifier), ';')",
		"modifiers: ($) => repeat1(choice($.mark, 'public', 'final', $.native_modifier))",
		"mark: ($) => seq('@', field('name', $.identifier))",
		"native_modifier: () => 'native'",
		'identifier: () => /[a-z]+/'
	];
	const CLAIMS = [
		`((method (modifiers "public")) @${PATH}.public)`,
		`(method) @${PATH}`,
		'(method name: (_) @name)',
		'(method (modifiers "final" @final))',
		'(method (modifiers (mark)* @attributes (native_modifier)? @extern))',
		'(mark name: (_) @name) @attribute',
		'(native_modifier) @modifier.extern'
	];
	const SLOTS = { name: false, final: true, attributes: { arity: 'list' }, extern: false } as const;

	let emitted: Emitted;

	beforeAll(async () => {
		emitted = await emittedOf(RULES, CLAIMS, declaredVocabulary({ [PATH]: SLOTS, [`${PATH}.public`]: SLOTS, attribute: { name: false }, 'modifier.extern': {} }));
	}, 120_000);

	it('requires no item the claim lets it leave out, though the list always holds one', () => {
		expect(emitted.outputs.emit.table.paths[PATH + '.public']!.arms.map(({ when }) => when)).toEqual([[{ absent: [], required: ['name'] }]]);
	});

	it.skipIf(!isBootstrapped(bootstrapDir()))("is built in the grammar's order of the kinds it holds", () => {
		const { outputs, id } = emitted;
		const { text, diagnostics } = emitThroughPin('src/portable/build.ts', outputs.emit);
		expect(diagnostics).toEqual([]);
		const own = `declaration_method_public$${id('method')}`;
		expect(text).toContain(
			`modifiers: b.modifiers(...atLeast('elements', 1, [...(input.attributes ?? []).map(${own}_attributes), ${id('public_keyword')}, ...(input.$modifiers ?? []).includes('final') ? [${id('final_keyword')}] as const : [], ...input.extern === undefined ? [] : [${own}_extern(input.extern)]]))`
		);
	}, 150_000);
});
