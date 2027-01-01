import { describe, expect, it } from 'vitest';
import { claiming } from '../../../__tests__/helpers/node-map-fixtures.ts';
import { assemblePredicted } from '../../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../../__tests__/helpers/temp-grammar.ts';
import { EmitHaltedError } from '../../../types/diagnostics.ts';
import type { NodeMap } from '../../types.ts';
import { nameTextOf, namesHeldLeft } from '../name-text.ts';

const modelOf = async (rules: readonly string[], claims: Parameters<typeof claiming>[1]): Promise<NodeMap> => {
	const raw = await evaluateTempGrammar({ extras: '/\\s/', rules: ['source: ($) => repeat($.path)', ...rules, 'word: () => /[a-z]+/'].join(', ') }, '');
	return claiming(assemblePredicted(raw).nodeMap, [['word', 'identifier.simple'], ...claims]);
};
const PATH = ['path', 'identifier.qualified'] as const;
const nameOf = (nodeMap: NodeMap) => {
	const text = nameTextOf(nodeMap.nodes.get('path')!, nodeMap);
	return text === undefined ? undefined : { mark: text.mark, alone: text.alone, markSlot: text.markSlot?.name, held: namesHeldLeft(text, nodeMap.nodes.get('path')!, nodeMap).map(({ node, mark }) => [node.kind, mark]) };
};

const messageOf = (read: () => unknown): string => {
	try {
		read();
	} catch (error) {
		if (error instanceof EmitHaltedError) return error.message;
		throw error;
	}
	return 'nothing refused';
};

describe('a kind that claims a qualified name takes the whole name as one text', () => {
	it('by the mark that stands between its two slots', async () => {
		const nodeMap = await modelOf(["path: ($) => seq(field('qualifier', choice($.word, $.path)), '.', field('name', $.word))"], [PATH]);
		expect(nameOf(nodeMap)).toEqual({ mark: '.', alone: 'refused', markSlot: undefined, held: [['path', '.']] });
	});

	it('where one name alone is the kind, or a mark in front', async () => {
		for (const left of ["optional(seq(field('qualifier', $.path), '.'))", "field('qualifier', optional(seq($.path, '.')))"]) {
			const alone = await modelOf([`path: ($) => seq(${left}, field('name', $.word))`], [PATH]);
			expect(nameOf(alone)).toMatchObject({ mark: '.', alone: 'the name' });
		}
		const behind = await modelOf(["path: ($) => seq(field('qualifier', optional(choice($.word, $.path))), '::', field('name', $.word))"], [PATH]);
		expect(nameOf(behind)).toMatchObject({ mark: '::', alone: 'behind the mark' });
	});

	it('and reads the marks of the other names its left end holds', async () => {
		const nodeMap = await modelOf(
			["path: ($) => seq(field('qualifier', choice($.word, $.alias, $.path)), '.', field('name', $.word))", "alias: ($) => seq(field('qualifier', $.word), '::', field('name', $.word))"],
			[PATH, ['alias', 'identifier.qualified.alias']]
		);
		expect(nameOf(nodeMap)!.held).toEqual([['path', '.'], ['alias', '::']]);
	});

	it('unless no plain name can start it', async () => {
		const nodeMap = await modelOf(["path: ($) => seq(field('qualifier', $.applied), '.', field('name', $.word))", "applied: ($) => seq($.word, '[', $.word, ']')"], [PATH]);
		expect(nameOf(nodeMap)).toBeUndefined();
	});

	it('and a grammar that does not say how to write it stops the generation, naming the kind', async () => {
		const unnamed = await modelOf(["path: ($) => seq(field('left', $.word), '.', field('name', $.word))"], [PATH]);
		expect(messageOf(() => nameOf(unnamed))).toMatch(/^qualified-name-unwritten: 'path' claims .*no slot of it is its qualifier/);
		const several = await modelOf(["path: ($) => seq(field('qualifier', $.word), choice('.', '::'), field('name', $.word))"], [PATH]);
		expect(messageOf(() => nameOf(several))).toContain("'.' and '::' stand between its parts");
	});

	it('is nothing a kind takes that claims no such name', async () => {
		const nodeMap = await modelOf(["path: ($) => seq(field('qualifier', $.word), '.', field('name', $.word))"], []);
		expect(nameOf(nodeMap)).toBeUndefined();
	});
});
