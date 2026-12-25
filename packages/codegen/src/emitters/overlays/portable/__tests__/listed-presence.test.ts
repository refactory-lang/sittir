import { describe, expect, it } from 'vitest';
import { bootstrapDir, isBootstrapped } from '../../../../bootstrap/bootstrap.ts';
import { assemblePredicted } from '../../../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../../../__tests__/helpers/temp-grammar.ts';
import { declaredVocabulary } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import { hydrateSlotRefs } from '../../../../compiler/assemble.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitThroughPin } from '../../../pinned/__tests__/support.ts';
import { emitPortable } from '../index.ts';

const PATH = 'clause.case';
const LIST = "seq('case', field('labels', $.word), repeat(seq(',', field('labels', $.word))), optional(seq(',', field('default_label', $.default_label))))";
const grammarOf = (...rules: readonly string[]) => ({
	extras: '/\\s/',
	rules: ['source: ($) => repeat($.arm)', ...rules, "default_label: () => 'default'", 'word: () => /[a-z]+/'].join(', ')
});
const FLAT = grammarOf(`arm: ($) => ${LIST}`);
const LABELS = '(arm labels: (_)* @labels)';

const portable = async (grammar: ReturnType<typeof grammarOf>, ...claims: readonly string[]) => {
	const raw = await evaluateTempGrammar(grammar, '');
	const { nodeMap, generatedIdTables } = assemblePredicted(raw);
	hydrateSlotRefs(nodeMap);
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const input = {
		grammar: 'g',
		bindings: await readBindings([`(arm) @${PATH}`, ...claims].join('\n')),
		model: slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw),
		textTokens: new Set<string>(),
		layoutSlots: [],
		vocabulary: declaredVocabulary({ [PATH]: { labels: { arity: 'list' }, body: false } })
	};
	const { emit, pickDiagnostics } = emitPortable(input, nodeMap, kindEntries, new Map());
	return { emit, codes: pickDiagnostics.map(({ code }) => code), unflagged: pickDiagnostics.filter(({ code }) => code === 'portable-presence-unflagged').map(({ slot }) => slot) };
};

describe('an optional slot that can hold only one fixed text', () => {
	it('is an item of a list that claims it, stated or left out in the builder', async () => {
		const { emit, unflagged } = await portable(FLAT, '(arm labels: (_)* @labels default_label: (_)? @labels)');
		expect(unflagged).toEqual([]);
		const routes = emit.table.paths[PATH]!.arms[0]!.slots;
		expect(routes.map(({ steps, seats }) => [steps.map(({ key }) => key), seats.map(({ presence }) => presence)])).toEqual([
			[['labels'], [undefined]],
			[['defaultLabel'], [true]]
		]);
		if (!isBootstrapped(bootstrapDir())) return;
		const { text, diagnostics } = emitThroughPin('src/portable/build.ts', emit);
		expect(diagnostics).toEqual([]);
		expect(text).toContain(`defaultLabel: onlyOf('${PATH}.labels', labels$divided.trailing) !== undefined`);
	}, 150_000);

	it('leaves a form that holds the same text alone told from the one that lists it', async () => {
		const nested = grammarOf("arm: ($) => field('label', choice($.case_label, $.default_label))", `case_label: ($) => ${LIST}`);
		const { emit, codes } = await portable(nested, '(arm label: (case_label labels: (_)* @labels default_label: (_)? @labels))', '(arm label: (default_label) @labels)');
		expect(emit.table.paths[PATH]!.arms[0]!.owners).toEqual([[0], [1, 2]]);
		expect(codes).not.toContain('portable-owner-undecided');
	}, 150_000);

	it('is refused as a slot of one value, which only a modifier builds', async () => {
		const { unflagged } = await portable(FLAT, LABELS, '(arm default_label: (_) @body)');
		expect(unflagged).toEqual(['default_label']);
	}, 150_000);
});
