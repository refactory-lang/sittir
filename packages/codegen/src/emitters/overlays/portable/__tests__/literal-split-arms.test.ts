import { describe, expect, it } from 'vitest';
import { ALIAS, CHOICE, FIELD, PATTERN, REPEAT, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types';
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

const RULES = {
	program: repeat(choice(sym('meth'), sym('klass'))),
	klass: seq(str('class'), field('name', sym('identifier')), field('body', repeat(choice({ type: ALIAS, content: sym('meth'), named: true, value: 'meth_decl' }, sym('constructor_declaration'))))),
	meth: seq(str('def'), field('name', sym('identifier')), str('('), str(')'), field('body', sym('block'))),
	constructor_declaration: seq(str('def'), str('constructor'), str('('), str(')'), field('body', sym('block'))),
	block: seq(str('{'), repeat(sym('identifier')), str('}')),
	identifier: { type: PATTERN, value: '[a-z]+' }
} as never;

const portableOf = async (claims: readonly string[]) => {
	const { nodeMap, generatedIdTables } = buildNodeMap(RULES, { splitFrom: { constructor_declaration: 'meth' } });
	const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), { rules: RULES, supertypes: [] });
	const input = { grammar: 'g', bindings: await readBindings(claims.join('\n')), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary: declaredVocabulary({ 'declaration.method': { name: false, body: false }, 'declaration.constructor': { body: false }, 'declaration.class': { body: false } }) };
	return emitPortable(input, nodeMap, collectKindEntries(nodeMap, generatedIdTables), new Map());
};

const LITERAL = '((meth_decl name: (identifier) @_name) @declaration.constructor (#eq? @_name "constructor"))';

describe("a literal claim on the alias of the kind its split was copied from", () => {
	it("builds its path through the split alone, where the split has an arm there", async () => {
		const portable = await portableOf(['(meth) @declaration.method', '(meth_decl) @declaration.method', LITERAL, '(constructor_declaration) @declaration.constructor', '(klass) @declaration.class']);
		expect(portable.pickDiagnostics.filter(({ path }) => path === 'declaration.constructor')).toEqual([]);
		expect(portable.emit.table.paths['declaration.constructor']?.arms.map(({ builder }) => builder)).toEqual(['constructorDeclaration']);
	});

	it("keeps the alias's arm where the split has none on the path, writing the text the claim's predicate fixes", async () => {
		const portable = await portableOf(['(meth) @declaration.method', '(meth_decl) @declaration.method', LITERAL, '(klass) @declaration.class']);
		const arms = portable.emit.table.paths['declaration.constructor']?.arms ?? [];
		expect(arms.map(({ builder }) => builder)).toEqual(['methDecl']);
		expect(arms[0]?.presets).toContainEqual({ steps: [{ key: 'name' }], text: 'constructor', builder: 'identifier' });
	});
});
