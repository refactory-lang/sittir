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
const separated = (name: string) => seq(field(name, sym('identifier')), repeat(seq(str(','), field(name, sym('identifier')))));

const PATH = 'pattern.construct';
const rules = {
	program: repeat(choice(sym('braced'), sym('parened'))),
	braced: seq(field('name', sym('identifier')), str('{'), optional(separated('a')), str('}')),
	parened: seq(field('name', sym('identifier')), str('('), optional(separated('b')), str(')')),
	identifier: { type: PATTERN, value: '[a-z]+' }
} as never;
const CLAIMS = [
	`(braced) @${PATH}`,
	'(braced name: (_) @name)',
	'(braced a: (_) @a)',
	`(parened) @${PATH}`,
	'(parened name: (_) @name)',
	'(parened b: (_) @b)'
];

const portable = async () => {
	const { nodeMap, generatedIdTables } = buildNodeMap(rules);
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), { rules, supertypes: [] });
	const input = { grammar: 'g', bindings: await readBindings(CLAIMS.join('\n')), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary: declaredVocabulary({ 'pattern.construct': { name: false, a: { arity: 'list' }, b: { arity: 'list' } } }) };
	return emitPortable(input, nodeMap, kindEntries, new Map());
};

describe('a path over two kinds whose slots differ only in a list slot each holds alone', () => {
	it('builds at the root, each kind picked by its own list being given, and raises no undecided pick', async () => {
		const outputs = await portable();
		const path = outputs.emit.table.paths[PATH]!;
		const armOf = (builder: string) => path.arms.find((arm) => arm.builder === builder)!;
		expect(path.root).toBe(true);
		expect(armOf('braced').holders).toBeUndefined();
		expect(armOf('parened').holders).toBeUndefined();
		expect(armOf('braced').when).toContainEqual({ absent: ['b'], required: ['a', 'name'] });
		expect(armOf('parened').when).toContainEqual({ absent: ['a'], required: ['b', 'name'] });
		expect(outputs.pickDiagnostics.filter((diagnostic) => diagnostic.path === PATH)).toEqual([]);
	});
});
