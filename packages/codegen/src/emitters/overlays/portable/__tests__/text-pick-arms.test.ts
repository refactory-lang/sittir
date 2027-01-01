import { describe, expect, it } from 'vitest';
import { CHOICE, FIELD, PATTERN, REPEAT, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types';
import { buildNodeMap } from '../../../../__tests__/helpers/synth-node-map.ts';
import { declaredVocabulary } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitPortable } from '../index.ts';

const sym = (name: string) => ({ type: SYMBOL, name });
const str = (value: string) => ({ type: STRING, value });
const seq = (...members: readonly unknown[]) => ({ type: SEQ, members });
const field = (name: string, content: unknown) => ({ type: FIELD, name, content });
const choice = (...members: readonly unknown[]) => ({ type: CHOICE, members });
const repeat = (content: unknown) => ({ type: REPEAT, content });
const optional = (content: unknown) => choice(content, { type: 'BLANK' });

const PATH = 'declaration.method';
const RULES = {
	program: repeat(sym('meth')),
	meth: seq(str('def'), field('name', sym('identifier')), str('('), field('first', sym('identifier')), optional(seq(str(','), field('rest', sym('identifier')))), str(')')),
	identifier: { type: PATTERN, value: '[a-z]+' }
} as never;

const GENERAL = `((meth name: (identifier) @name first: (identifier) @_self rest: (identifier) @args) @${PATH} (#eq? @_self "self"))`;
const picked = (name: string) => `((meth name: (identifier) @name first: (identifier) @args) @${PATH} (#eq? @name "${name}"))`;

const armsOf = async (claims: readonly string[]) => {
	const { nodeMap, generatedIdTables } = buildNodeMap(RULES);
	const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), { rules: RULES, supertypes: [] });
	const input = { grammar: 'g', bindings: await readBindings(claims.join('\n')), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary: declaredVocabulary({ 'declaration.method': { name: false, args: false } }) };
	const portable = emitPortable(input, nodeMap, collectKindEntries(nodeMap, generatedIdTables), new Map());
	expect(portable.pickDiagnostics.filter(({ path }) => path === PATH)).toEqual([]);
	return portable.emit.table.paths[PATH]?.arms ?? [];
};

describe('claims that differ by the texts they compare a routed slot with', () => {
	it.each([
		['after', [GENERAL, picked('new'), picked('init')]],
		['before', [picked('new'), picked('init'), GENERAL]]
	])('take one arm, picked by every text and tried first, with the claims written %s the general one', async (_, claims) => {
		const arms = await armsOf(claims);
		expect(arms).toHaveLength(2);
		expect(arms[0]?.when).toContainEqual({ slot: 'name', texts: ['init', 'new'] });
		expect(arms[0]?.presets).toEqual([]);
		expect(arms[1]?.when.filter((test) => 'texts' in test)).toEqual([]);
		expect(arms[1]?.presets).toContainEqual(expect.objectContaining({ text: 'self' }));
	});
});
