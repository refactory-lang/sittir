import { beforeAll, describe, expect, it } from 'vitest';
import type { PortableBuildTable } from '@sittir/model/portable-table';
import { bootstrapDir, isBootstrapped } from '../../../../bootstrap/bootstrap.ts';
import { assemblePredicted } from '../../../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../../../__tests__/helpers/temp-grammar.ts';
import { declaredVocabulary } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import { hydrateSlotRefs } from '../../../../compiler/assemble.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitThroughPin } from '../../../pinned/__tests__/support.ts';
import { emitPortable, type PortableOutputs } from '../index.ts';

const GRAMMAR = {
	extras: '/\\s/',
	rules: [
		'source: ($) => repeat($.item)',
		"item: ($) => seq('=', field('value', choice($.whole, $.point, $.suffixed)), ';')",
		'whole: () => token(/[0-9]+/)',
		"point: () => token(seq(field('integer', /[0-9]+/), '.', field('fraction', /[0-9]+/), field('suffix', optional(choice('f', 'd')))))",
		"suffixed: () => token(seq(field('content', /[0-9]+/), field('suffix', choice('f', 'd'))))"
	].join(', ')
};

const CLAIMS = ['(item) @statement.item', '(item value: (_) @value)', '(whole) @literal.number.integer', '(point) @literal.number.float', '(suffixed) @literal.number.float'];

const VOCABULARY = declaredVocabulary({ 'statement.item': { value: false }, 'literal.number.integer': { $value: { scalar: 'number' } }, 'literal.number.float': { $value: { scalar: 'number' }, suffix: false } });

describe('a number path one of whose arms needs more than the number: `5f` beside `5.0`', () => {
	let outputs: PortableOutputs;
	let table: PortableBuildTable;
	let id: (kind: string) => number;

	beforeAll(async () => {
		const raw = await evaluateTempGrammar(GRAMMAR, '');
		const { nodeMap, generatedIdTables } = assemblePredicted(raw);
		hydrateSlotRefs(nodeMap);
		const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
		id = (kind) => kindEntries.find((entry) => entry.kind === kind)!.id;
		const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw);
		outputs = emitPortable({ grammar: 'g', bindings: await readBindings(CLAIMS.join('\n')), model, textTokens: new Set(), layoutSlots: [], vocabulary: VOCABULARY }, nodeMap, kindEntries, new Map());
		table = outputs.emit.table;
	}, 120_000);

	it('builds a number alone through the arm that takes it alone', () => {
		expect(table.paths['literal.number.float']!.builds).toEqual({ float: id('point') });
		expect(table.paths['statement.item']!.arms[0]!.slots[0]!.takers).toEqual({ integer: 'literal.number.integer', float: 'literal.number.float' });
		expect(outputs.pickDiagnostics).toEqual([]);
	});

	it.skipIf(!isBootstrapped(bootstrapDir()))('builds a whole number given with what the other arm needs through that arm', () => {
		const { text, diagnostics } = emitThroughPin('src/portable/build.ts', outputs.emit);
		expect(diagnostics).toEqual([]);
		expect(text).toMatch(
			new RegExp(`const literal_number_float = .*\\n.*\\n.*isSafeInteger\\(\\w+\\.\\$value\\).*suffix !== undefined.*return literal_number_float\\$${id('suffixed')}\\(\\w+\\);\\s*return literal_number_float\\$${id('point')}\\(`)
		);
	}, 150_000);
});
