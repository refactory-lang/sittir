import { describe, expect, it } from 'vitest';
import { assemblePredicted, rawIdTablesOf, withFixtureLexicalRanks } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { emitTypesModules, printTypesInput } from '../types.ts';

async function emitTypes(rules: string, merged: string) {
	const raw = await evaluateTempGrammar({ extras: '/\\s/', word: 'word', rules }, '', { bindings: merged === '' ? '' : `edits: { ${merged} }` });
	const { nodeMap, generatedIdTables } = assemblePredicted(raw, withFixtureLexicalRanks(rawIdTablesOf(raw)));
	const modules = emitTypesModules({ grammar: 'demo', nodeMap, generatedIdTables });
	const flat = (text: string): string => text.replace(/\s+/g, ' ');
	const internal = flat(printTypesInput(modules.internal));
	return { types: flat(printTypesInput(modules.types)), facts: /export interface FoldFacts \{.*/.exec(internal)?.[0] };
}

const RESTS = [
	'source: ($) => repeat(choice($.param, $.arm))',
	"param: ($) => seq('p', field('rest', $.param_rest))",
	"arm: ($) => seq('c', field('rest', $.arm_rest))",
	"param_rest: ($) => seq('*', field('pattern', $.word))",
	"arm_rest: ($) => seq('*', field('pattern', choice($.word, $.wild)))",
	"wild: () => 'wild'"
].join(', ');
const MERGED_RESTS = "param_rest: [{ '.': merge('rest', ['param_rest', 'arm_rest']) }]";

const paths = (qualifier: string): string =>
	[
		'source: ($) => repeat(choice($.call, $.typed))',
		"call: ($) => seq('f', field('function', $.scoped))",
		"typed: ($) => seq('t', field('type', $.scoped_type))",
		"scoped: ($) => seq(field('qualifier', $.word), '::', field('name', choice($.word, $.super)))",
		`scoped_type: ($) => seq(field('qualifier', ${qualifier}), '::', field('name', $.word))`,
		"super: () => 'super'"
	].join(', ');
const MERGED_PATHS = "scoped: [{ '.': merge('path', ['scoped', 'scoped_type']) }]";

describe('what text builds in the slots of a fold', () => {
	it("is written once, by kind id and slot, with a keyword's text beside the leaf other text builds", async () => {
		const { facts } = await emitTypes(RESTS, MERGED_RESTS);
		expect(facts).toContain('readonly nodes: BoundByKindId; readonly scalars: LeafScalarMap;');
		expect(facts).toMatch(/readonly \[TSKindId\.Rest\]: \{ readonly pattern: \{ readonly texts: \{ readonly wild: TSKindId\.Wild; \}; readonly leaf: Word; \}; \}/);
	});

	it('is not written for a grammar without folds', async () => {
		expect((await emitTypes(RESTS, '')).facts).toBeUndefined();
	});
});

describe('a keyword only some kinds of a fold hold', () => {
	it('is no word every node of the fold refuses, and is listed with its kind id', async () => {
		const { types } = await emitTypes(RESTS, MERGED_RESTS);
		const rest = /export interface Rest \{.*?readonly __slotHints__/.exec(types)![0];
		expect(rest).toContain('readonly __foldKeywords__?: { readonly pattern: { readonly wild: TSKindId.Wild; }; }');
		expect(rest).not.toContain('__refusedWords__');
	});

	it('is refused by every node when a kind without it can hold one that has it', async () => {
		const { types } = await emitTypes(paths('choice($.word, $.scoped)'), MERGED_PATHS);
		const path = /export interface Path \{.*?readonly __slotHints__/.exec(types)![0];
		expect(path).toContain('readonly __refusedWords__?: { readonly name: ');
		expect(path).not.toContain('__foldKeywords__');
	});

	it('is freed again when that kind holds no other kind of the fold', async () => {
		const { types } = await emitTypes(paths('$.word'), MERGED_PATHS);
		expect(/export interface Path \{.*?readonly __slotHints__/.exec(types)![0]).toContain('readonly __foldKeywords__?: { readonly name: { readonly super: TSKindId.Super; }; }');
	});
});
