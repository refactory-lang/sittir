import { describe, expect, it } from 'vitest';
import { bootstrapDir, isBootstrapped } from '../../../../bootstrap/bootstrap.ts';
import { assemblePredicted } from '../../../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../../../__tests__/helpers/temp-grammar.ts';
import { declaredVocabulary } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, resolveModifiers, slotModelOf } from '../../../../bindings/index.ts';
import { hydrateSlotRefs } from '../../../../compiler/assemble.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitThroughPin } from '../../../pinned/__tests__/support.ts';
import { modifierFormOf } from '@semmetree/model/portable-forms';
import { emitPortable } from '../index.ts';

const PATH = 'statement.loop.for_each';

const GRAMMAR = {
	extras: '/\\s/',
	rules: [
		'source: ($) => repeat($.loop)',
		"loop: ($) => seq('for', field('clause', choice($.assign_clause, $.define_clause)))",
		"assign_clause: ($) => seq(field('key', $.word), '=', field('iterable', $.word))",
		"define_clause: ($) => seq(field('key', $.word), ':=', field('iterable', $.word))",
		'word: () => /[a-z]+/'
	].join(', ')
};

const CLAIMS = [
	`(loop) @${PATH}`,
	'(word) @identifier',
	...['assign_clause', 'define_clause'].flatMap((clause) => ['key', 'iterable'].map((slot) => `(loop clause: (${clause} ${slot}: (_) @${slot}))`)),
	'(loop clause: (define_clause) @define)'
];

describe('a modifier read from the kind of a clause', () => {
	it('tells the form that kind builds from the other form with the same slots', async () => {
		const raw = await evaluateTempGrammar(GRAMMAR, '');
		const { nodeMap, generatedIdTables } = assemblePredicted(raw);
		hydrateSlotRefs(nodeMap);
		const vocabulary = declaredVocabulary({ [PATH]: { key: false, iterable: false, define: true } });
		const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw);
		const input = { grammar: 'g', bindings: resolveModifiers(await readBindings(CLAIMS.join('\n')), vocabulary, model), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary };
		const { emit, pickDiagnostics } = emitPortable(input, nodeMap, collectKindEntries(nodeMap, generatedIdTables), new Map());
		const arm = emit.table.paths[PATH]!.arms[0]!;
		expect(arm.owners).toEqual([[0, 1], [2, 3]]);
		expect(pickDiagnostics.map(({ code }) => code)).not.toContain('portable-owner-undecided');
		if (!isBootstrapped(bootstrapDir())) return;
		const { text, diagnostics } = emitThroughPin('src/portable/build.ts', emit);
		expect(diagnostics.map((d) => JSON.stringify(d))).toEqual([]);
		const conditions = [...text!.matchAll(/if \(([^{]*?)\)\s*return b\.loop\(\s*b\.(\w+)\(/g)].map(([, condition, clause]) => [clause, /(!?)\(input\.\$modifiers \?\? \[\]\)\.includes\('define'\)/.exec(condition!)?.[1]]);
		expect(conditions).toEqual([
			['assignClause', '!'],
			['defineClause', '']
		]);
	}, 150_000);
});

describe('a modifier read from a slot with several spellings: `1.5f` or `1.5F`', () => {
	it('is set by either, and written by the first the grammar lists', async () => {
		const raw = await evaluateTempGrammar(
			{ extras: '/\\s/', rules: ['source: ($) => repeat($.point)', "point: () => token(seq(field('content', /[0-9]+\\.[0-9]+/), field('single', optional(choice('f', 'F')))))"].join(', ') },
			''
		);
		const { nodeMap, generatedIdTables } = assemblePredicted(raw);
		hydrateSlotRefs(nodeMap);
		const FLOAT = 'literal.number.float';
		const vocabulary = declaredVocabulary({ [FLOAT]: { $value: { scalar: 'number' }, single: true } });
		const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw);
		const input = { grammar: 'g', bindings: resolveModifiers(await readBindings(`(point) @${FLOAT}`), vocabulary, model), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary };
		const { emit, read } = emitPortable(input, nodeMap, collectKindEntries(nodeMap, generatedIdTables), new Map());
		const [arm] = emit.table.paths[FLOAT]!.arms;
		expect(read.modifiers[arm!.kind]).toEqual({ single: { op: 'present', slots: { [arm!.kind]: 1 } } });
		expect(arm!.modifiers).toEqual({ single: { presets: [{ steps: [{ key: 'single', optional: true }], text: 'f' }] } });
	});
});

describe('a modifier read from a slot that says only whether its one spelling stands: `b1` or `1`', () => {
	it('is written as that slot stores it, not as the text', async () => {
		const raw = await evaluateTempGrammar(
			{ extras: '/\\s/', rules: ['source: ($) => repeat($.item)', "item: () => token(seq(field('byte', optional('b')), field('content', /[0-9]+/)))"].join(', ') },
			''
		);
		const { nodeMap, generatedIdTables } = assemblePredicted(raw);
		hydrateSlotRefs(nodeMap);
		const ITEM = 'literal.character';
		const vocabulary = declaredVocabulary({ [ITEM]: { content: false, byte: true } });
		const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw);
		const claims = [`(item) @${ITEM}`, '(item content: (_) @content)'];
		const input = { grammar: 'g', bindings: resolveModifiers(await readBindings(claims.join('\n')), vocabulary, model), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary };
		const { emit } = emitPortable(input, nodeMap, collectKindEntries(nodeMap, generatedIdTables), new Map());
		const [arm] = emit.table.paths[ITEM]!.arms;
		expect(arm!.modifiers['byte']!.presets).toEqual([expect.objectContaining({ steps: [{ key: 'byte', optional: true }], presence: true })]);
		if (!isBootstrapped(bootstrapDir())) return;
		const { text } = emitThroughPin('src/portable/build.ts', emit);
		expect(text).toMatch(/byte: \(input\.\$modifiers \?\? \[\]\)\.includes\('byte'\)\s*[,}]/);
	}, 150_000);
});

describe('the form a flag chooses for a slot', () => {
	const flags = { define: { presets: [{ steps: [{ key: 'clause' }], builder: 'defineClause' }] } };

	it('is the kind the flag builds, for a slot inside that kind', () => {
		expect(modifierFormOf([{ key: 'clause', builder: 'defineClause' }, { key: 'key' }], flags)).toEqual({ modifier: 'define', set: true });
		expect(modifierFormOf([{ key: 'clause', builder: 'assignClause' }, { key: 'key' }], flags)).toEqual({ modifier: 'define', set: false });
	});

	it('is none for the slot the flag itself fills, whose text the flag only spells: a method named `x` or `#x`', () => {
		expect(modifierFormOf([{ key: 'name' }], { privateName: { presets: [{ steps: [{ key: 'name' }], builder: 'privateName' }] } })).toBeUndefined();
	});
});

describe('a modifier read from a slot whose spelling the grammar leaves to a pattern', () => {
	it('has nothing to be written with, so a slot that takes the kind takes its node', async () => {
		const raw = await evaluateTempGrammar(
			{
				extras: '/\\s/',
				rules: [
					'source: ($) => repeat($.item)',
					"item: ($) => seq('=', field('value', $.point))",
					"point: () => token(seq(field('content', /[0-9]+\\.[0-9]+/), field('single', optional(/[fF]/))))"
				].join(', ')
			},
			''
		);
		const { nodeMap, generatedIdTables } = assemblePredicted(raw);
		hydrateSlotRefs(nodeMap);
		const vocabulary = declaredVocabulary({ 'statement.item': { value: false }, 'literal.number.float': { $value: { scalar: 'number' }, single: true } });
		const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw);
		const claims = ['(item) @statement.item', '(item value: (_) @value)', '(point) @literal.number.float'];
		const input = { grammar: 'g', bindings: resolveModifiers(await readBindings(claims.join('\n')), vocabulary, model), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary };
		const { emit, map } = emitPortable(input, nodeMap, collectKindEntries(nodeMap, generatedIdTables), new Map());
		expect(emit.table.paths['literal.number.float']!.arms[0]!.modifiers).toEqual({});
		expect(map.exact.get('statement.item')!.get('value')!.raw.map(({ kind, reasons }) => [kind, reasons])).toEqual([['point', ['scalar', 'modifiers']]]);
	}, 120_000);
});
