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

const PATH = 'expression.call';

const HELD = "field('type', $._held), repeat(seq(',', field('sizes', $._size)))";

const emitted = async (list: string, arity: 'list' | undefined, claim = `(make type: (_)? @arguments sizes: (_)* @arguments) @${PATH}`, make = `make: ($) => seq('make', '(', ${list}, ')')`, config = '') => {
	const rules = ['source: ($) => repeat($.make)', make, '_held: ($) => choice($.word, $.count)', '_size: ($) => choice($.count, $.word)', 'word: () => /[a-z]+/', 'count: () => /[0-9]+/'];
	const raw = await evaluateTempGrammar({ extras: '/\\s/', rules: rules.join(', ') }, config);
	const { nodeMap, generatedIdTables } = assemblePredicted(raw);
	hydrateSlotRefs(nodeMap);
	const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw);
	const claims = [claim, '(word) @identifier', '(count) @literal.number'];
	const input = {
		grammar: 'g',
		bindings: await readBindings(claims.join('\n')),
		model,
		textTokens: new Set<string>(),
		layoutSlots: [],
		vocabulary: declaredVocabulary({ [PATH]: { arguments: arity === undefined ? false : { arity } } })
	};
	const { emit } = emitPortable(input, nodeMap, collectKindEntries(nodeMap, generatedIdTables), new Map());
	return emitThroughPin('src/portable/build.ts', emit);
};

describe('a list whose first item stands in a slot of its own', () => {
	it('fills that slot from the first item and the rest from the others', async () => {
		if (!isBootstrapped(bootstrapDir())) return;
		const { text, diagnostics } = await emitted(HELD, 'list');
		expect(diagnostics.map(({ message }) => message)).toEqual([]);
		expect(text).toContain('{ leading: (input.arguments ?? []).slice(0, 1), trailing: (input.arguments ?? []).slice(1) }');
	}, 150_000);

	it('stays unbuilt where the first slot can be left out, since nothing then says which slot an item fills', async () => {
		if (!isBootstrapped(bootstrapDir())) return;
		const { diagnostics } = await emitted("optional(field('type', $._held)), repeat(seq(',', field('sizes', $._size)))", 'list');
		expect(diagnostics.map(({ message }) => message)).toContain('arguments has more than one route');
	}, 150_000);

	it('fills them as the one config a holder forwards to the group they stand in', async () => {
		if (!isBootstrapped(bootstrapDir())) return;
		const claim = `(make held: (held held_group: (held_group type: (_) @arguments sizes: (_)* @arguments))) @${PATH}`;
		const { text, diagnostics } = await emitted('', undefined, claim, `make: ($) => seq('make', field('held', $.held)), held: ($) => seq('(', optional(seq(${HELD})), ')')`, `groups: { held_group: ($) => seq(${HELD}) }`);
		expect(diagnostics.map(({ message }) => message)).toEqual([]);
		const written = text!.replace(/\s+/g, ' ');
		expect(written).toMatch(/b\.held\(\{ type: .*, sizes: .* \}\)/);
		expect(written).toContain('const arguments$all = (listed(input.arguments) ? input.arguments : input.arguments === undefined ? [] : [input.arguments])');
		expect(written).toContain(`{ leading: holdsNone('${PATH}.arguments', arguments$all[0], arguments$all) ? undefined : arguments$all[0], trailing: arguments$all.slice(1) }`);
		expect(written).not.toContain('builds only beside');
	}, 150_000);
});
