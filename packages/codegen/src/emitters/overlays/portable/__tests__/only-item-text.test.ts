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
const GRAMMAR = {
	extras: '/\\s/',
	rules: [
		'source: ($) => repeat($.arm)',
		"arm: ($) => seq(field('label', choice($.case_label, $.default_label)), '->', field('body', $.word))",
		"case_label: ($) => seq('case', field('labels', $.word), repeat(seq(',', field('labels', $.word))))",
		"default_label: () => 'default'",
		'word: () => /[a-z]+/'
	].join(', ')
};
const CLAIMS = [`(arm) @${PATH}`, '(arm label: (case_label labels: (_) @labels))', '(arm label: (default_label) @labels)', '(arm body: (_) @body)'];

describe('a list one form of an arm holds as a single node, that node being a kind with a fixed text', () => {
	it.skipIf(!isBootstrapped(bootstrapDir()))('takes that text for the node, and leaves any other text to the next form', async () => {
		const raw = await evaluateTempGrammar(GRAMMAR, '');
		const { nodeMap, generatedIdTables } = assemblePredicted(raw);
		hydrateSlotRefs(nodeMap);
		const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
		const id = (kind: string) => kindEntries.find((entry) => entry.kind === kind)!.id;
		const input = {
			grammar: 'g',
			bindings: await readBindings(CLAIMS.join('\n')),
			model: slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw),
			textTokens: new Set<string>(),
			layoutSlots: [],
			vocabulary: declaredVocabulary({ [PATH]: { labels: { arity: 'list' }, body: false } })
		};
		const { emit } = emitPortable(input, nodeMap, kindEntries, new Map());
		expect(emit.table.paths[PATH]!.arms[0]!.owners).toBeDefined();
		const { text, diagnostics } = emitThroughPin('src/portable/build.ts', emit);
		expect(diagnostics).toEqual([]);
		const bodyOf = (name: string): string => {
			const start = text!.indexOf(`const ${name} = `);
			return text!.slice(start, text!.indexOf('\n};', start));
		};
		const only = bodyOf(`clause_case$${id('arm')}_labels$only`);
		expect(only).toContain(`if (item === 'default') return ${id('default_label')};`);
		expect(only.indexOf("item === 'default'")).toBeLessThan(only.indexOf("typeof item !== 'object'"));
		expect(only).toContain("typeof item !== 'object') return undefined;");
	}, 150_000);
});
