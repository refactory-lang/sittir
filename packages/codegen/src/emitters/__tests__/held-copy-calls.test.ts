import { bootstrapDir, isBootstrapped } from '../../bootstrap/bootstrap.ts';
import { describe as suite, expect, it } from 'vitest';
import { emitted, typeProbe } from '../../__tests__/helpers/emitted-package.ts';

const describe = suite.skipIf(!isBootstrapped(bootstrapDir()));

const ITEM = "field('item', choice($.word, $.num))";
const shown = (copy: string): string => `alias(${copy}, $.items)`;
const ONE_ITEM = shown("edit(copy('items'), { 1: blank() })");
const WORDS = shown("edit(copy('items'), { 'item:': $.word })");
const ONE_WORD = shown("edit(copy('items', { name: '_items_one' }), { 'item:': $.word, 1: blank() })");
const NUMS = shown("edit(copy('items', { name: '_items_num' }), { 'item:': $.num })");
const throughDyn = (list: string): string => `field('type', edit(copy('dyn'), { 'items:': ${list} }))`;

const callsOf = async (content: string, calls: readonly string[]): Promise<string[]> => {
	const { pkg } = await emitted({
		rules: [
			'source: ($) => repeat(choice($.dyn, $.ref))',
			"dyn: ($) => seq('dyn', field('items', $.items))",
			"ref: ($) => seq('&', field('type', $.dyn))",
			`items: ($) => seq(${ITEM}, repeat(seq('+', ${ITEM})))`,
			'num: () => /[0-9]+/',
			'word: () => /[a-z]+/'
		],
		options: `rules: { ref: ($) => seq('&', ${content}) }`
	});
	const diagnostics = await typeProbe(
		pkg,
		["import { coerceToRef } from './from.ts';", "import { buildDyn, buildItems, buildNum, buildRef, buildWord } from './factories.ts';", "const word = buildWord('a');", "const num = buildNum('1');", ...calls].join('\n')
	);
	return diagnostics.map((d) => d.head.replace(/^.*\//, ''));
};
const refused = (call: string): string => `// @ts-expect-error not what the slot holds\n${call}`;

describe('the calls a builder takes where a slot holds a copy that narrows its list', () => {
	it.each([
		['held directly', `field('list', ${ONE_ITEM})`],
		['held through a wrapper', throughDyn(ONE_ITEM)]
	])('one item: %s', async (_label, content) => {
		expect(
			await callsOf(content, [
				'buildRef(word);',
				'buildRef([word]);',
				refused('buildRef(word, word);'),
				refused('buildRef([word, word]);'),
				'coerceToRef(word);',
				'coerceToRef([word]);',
				'coerceToRef({ items: [word] });',
				refused('coerceToRef(word, word);'),
				refused('coerceToRef([word, word]);')
			])
		).toEqual([]);
	}, 300_000);

	it.each([
		['held directly', `field('list', ${WORDS})`],
		['held through a wrapper', throughDyn(WORDS)]
	])('fewer kinds: %s', async (_label, content) => {
		expect(
			await callsOf(content, [
				'buildRef(word, word);',
				'buildRef([word, word]);',
				refused('buildRef(word, num);'),
				refused('buildRef([word, num]);'),
				'coerceToRef(word, word);',
				'coerceToRef([word, word]);',
				refused('coerceToRef(word, num);'),
				refused('coerceToRef([word, num]);')
			])
		).toEqual([]);
	}, 300_000);

	it.each([
		['one order', `field('list', choice(${WORDS}, seq('!', ${NUMS})))`],
		['the other order', `field('list', choice(seq('!', ${NUMS}), ${WORDS}))`]
	])('two copies, %s: what either holds, never a mix', async (_label, content) => {
		expect(
			await callsOf(content, [
				'buildRef(word, word);',
				'buildRef([word, word]);',
				'buildRef(num, num);',
				'buildRef([num, num]);',
				refused('buildRef(word, num);'),
				refused('buildRef([word, num]);'),
				'coerceToRef([word, word]);',
				'coerceToRef([num, num]);',
				refused('coerceToRef(word, num);'),
				refused('coerceToRef([word, num]);')
			])
		).toEqual([]);
	}, 300_000);

	it.each([
		['one order', `field('list', choice(${ONE_WORD}, seq('!', ${NUMS})))`],
		['the other order', `field('list', choice(seq('!', ${NUMS}), ${ONE_WORD}))`]
	])('two copies of different lengths, %s: each keeps its own', async (_label, content) => {
		expect(
			await callsOf(content, [
				'buildRef([word]);',
				'buildRef([num, num]);',
				refused('buildRef([word, word]);'),
				'coerceToRef([word]);',
				'coerceToRef([num, num]);',
				refused('coerceToRef([word, word]);')
			])
		).toEqual([]);
	}, 300_000);
});
