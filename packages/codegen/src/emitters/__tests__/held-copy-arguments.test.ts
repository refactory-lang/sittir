import { describe, expect, it } from 'vitest';
import { assemblePredicted, rawIdTablesOf, withFixtureLexicalRanks } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { emitFrom } from '../../__tests__/helpers/emit-from.ts';
import { emitFactories } from '../../__tests__/helpers/emit-factories.ts';
import { hydrateSlotRefs } from '../../compiler/assemble.ts';
import { collectKindEntries } from '../../compiler/model/kind-discriminant.ts';
import { builtTypeSurfaceOf } from '../factories.ts';
import { emitTypesModules, printTypesInput } from '../types.ts';

const ITEM = "field('item', choice($.word, $.num))";
const LIST = `seq(${ITEM}, repeat(seq('+', ${ITEM})))`;
const WITH_OPTIONS = `seq(${ITEM}, repeat(seq(',', ${ITEM})), optional(','))`;
const shown = (copy: string): string => `alias(${copy}, $.items)`;
const ONE_ITEM = shown("edit(copy('items'), { 1: blank() })");
const FEWER_KINDS = shown("edit(copy('items'), { 'item:': $.word })");
const OTHER_KINDS = shown("edit(copy('items', { name: '_items_num' }), { 'item:': $.num })");
const throughDyn = (list: string): string => `field('type', edit(copy('dyn'), { 'items:': ${list} }))`;

const flat = (text: string): string => text.replace(/\s+/g, ' ');
const between = (text: string, from: string, to: string): string => {
	const start = text.indexOf(from);
	return start < 0 ? '' : flat(text.slice(start, text.indexOf(to, start)));
};

const holding = async (content: string, items = LIST) => {
	const upstream = {
		extras: '/\\s/',
		rules: `source: ($) => repeat(choice($.dyn, $.ref, $.box)), dyn: ($) => seq('dyn', field('items', $.items)), box: ($) => seq('box', field('held', choice($.word, $.num))), ref: ($) => seq('&', field('type', $.dyn)), items: ($) => ${items}, num: () => /[0-9]+/`
	};
	const raw = await evaluateTempGrammar(upstream, `rules: { ref: ($) => seq('&', ${content}) }`);
	const { nodeMap, generatedIdTables } = assemblePredicted(raw, withFixtureLexicalRanks(rawIdTablesOf(raw)));
	hydrateSlotRefs(nodeMap);
	const config = { grammar: 'demo', nodeMap, generatedIdTables } as never;
	const { buildArgs, looseArgs } = builtTypeSurfaceOf(nodeMap.nodes.get('ref')!, nodeMap, collectKindEntries(nodeMap, generatedIdTables))!;
	const types = printTypesInput(emitTypesModules(config).types);
	return {
		buildArgs,
		looseArgs,
		setter: between(between(types, 'export interface Ref {', '\n}'), 'ListSlotHint<', '>; }'),
		strict: between(emitFactories(config), 'export function buildRef', 'export function buildRef(...args'),
		loose: between(emitFrom(config), 'export function coerceToRef', 'export function coerceToRef(...args')
	};
};

const itemsArgs = (items: string): string => `[...children: ${items}] | [children: ListItems<${items}>]`;
const ONE_ARGS = itemsArgs('[Admit<(T.Word | T.Num)>]');
const FEWER_ARGS = itemsArgs('NonEmptyArgs<Admit<T.Word>>');

describe('where a slot holds a copy that narrows its list', () => {
	it.each([
		['one item', ONE_ITEM, ONE_ARGS],
		['fewer kinds', FEWER_KINDS, FEWER_ARGS]
	])('a setter takes the items the copy holds: %s', async (_label, copy, args) => {
		for (const content of [`field('list', ${copy})`, `field('tail', $.num), field('list', ${copy})`, throughDyn(copy), `field('tail', $.num), ${throughDyn(copy)}`]) {
			expect((await holding(content)).setter, content).toBe(`ListSlotHint<${args}`);
		}
	});

	it.each([
		['one item', ONE_ITEM, ONE_ARGS, 'A extends [Admit<(T.Word | T.Num)>]'],
		['fewer kinds', FEWER_KINDS, FEWER_ARGS, 'A extends NonEmptyArgs<Admit<T.Word>>']
	])('a strict builder takes the items the copy holds: %s', async (_label, copy, args, overload) => {
		for (const content of [`field('list', ${copy})`, throughDyn(copy)]) {
			const { buildArgs, strict } = await holding(content);
			expect(buildArgs.endsWith(` | ${args}`), `${content}: ${buildArgs}`).toBe(true);
			expect(buildArgs).not.toMatch(/T\.(Items|Dyn)\b(?!\.)|BuildArgs/);
			expect(strict).toContain(overload);
			expect(strict).not.toMatch(/Admit<T\.Items>|NonEmptyArgs<Admit<\(T\.Word \| T\.Num\)>>/);
		}
	});

	it.each([
		['one item', ONE_ITEM, '[...children: [LooseValue<(T.Word | T.Num)', '[children: ListItems<[LooseValue<'],
		['fewer kinds', FEWER_KINDS, '[...children: NonEmptyArgs<LooseValue<T.Word', '[children: ListItems<NonEmptyArgs<LooseValue<']
	])('a loose builder takes loosely the items the copy holds, and the copy itself: %s', async (label, copy, spread, array) => {
		for (const content of [`field('list', ${copy})`, throughDyn(copy)]) {
			const { looseArgs, loose } = await holding(content);
			expect(looseArgs).toContain(` | ${spread}`);
			expect(looseArgs).toContain(` | ${array}`);
			expect(looseArgs).not.toMatch(/T\.(Items|Dyn|ItemsRef|DynRef)\./);
			expect(looseArgs).toContain(' | [LooseValue<{ readonly $type: TSKindId.Items; readonly items: () => ');
			if (label === 'fewer kinds') expect(looseArgs).not.toContain('T.Num');
			expect(loose).not.toMatch(/T\.(Items|Dyn)\.LooseArgs/);
			expect(loose).toContain(looseArgs.slice(looseArgs.lastIndexOf('| [children: ')));
		}
	});

	it("keeps the forms its source's options lead", async () => {
		const { setter, buildArgs } = await holding(`field('list', ${FEWER_KINDS})`, WITH_OPTIONS);
		const options = 'options: ListOptions<{ delimiter?: Delimiter.None | Delimiter.Trailing | Delimiter.TrailingIfBroken }>';
		const items = 'NonEmptyArgs<(Admit<T.Word>)>';
		const args = `[...elements: ${items}] | [${options}, ...elements: ${items}] | [elements: ListItems<${items}>] | [${options}, elements: ListItems<${items}>]`;
		expect(flat(setter)).toBe(`ListSlotHint<${args}`);
		expect(buildArgs.endsWith(` | ${args}`), buildArgs).toBe(true);
	});

	it('takes what either copy holds where it holds two', async () => {
		const { setter } = await holding(`field('list', choice(${FEWER_KINDS}, seq('!', ${OTHER_KINDS})))`);
		expect(setter).toBe(`ListSlotHint<${FEWER_ARGS} | ${itemsArgs('NonEmptyArgs<Admit<T.Num>>')}`);
	});

	it('takes what the source takes where it holds the source too', async () => {
		const { setter } = await holding(`field('list', choice(${FEWER_KINDS}, seq('!', $.items)))`);
		expect(setter).toBe('ListSlotHint<T.Items.BuildArgs');
	});
});

it("takes what the source's builder takes where that takes one value of its own, not the word the copy alone would forward to", async () => {
	const { buildArgs } = await holding("field('type', edit(copy('box'), { 'held:': $.word }))");
	expect(buildArgs).toBe('[value: Admit<{ readonly $type: TSKindId.Box; readonly held: () => T.Word }>] | [value: Admit<(T.Word | T.Num)>]');
});
