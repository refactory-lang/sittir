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
const handlers = (more: unknown) => seq(field('handlers', sym('handler')), more);

const RULES = {
	program: repeat(field('statements', choice(sym('caught'), sym('ended'), sym('identifier')))),
	caught: seq(str('try'), field('body', sym('block')), handlers(repeat(field('handlers', sym('handler'))))),
	ended: seq(str('try'), field('body', sym('block')), repeat(field('handlers', sym('handler'))), field('end', sym('ending'))),
	handler: seq(str('catch'), field('name', sym('identifier'))),
	ending: seq(str('finally'), field('block', sym('block'))),
	block: seq(str('{'), repeat(field('statements', choice(sym('caught'), sym('ended'), sym('identifier')))), str('}')),
	identifier: { type: PATTERN, value: '[a-z]+' }
} as never;

const PATH = 'statement.try';
const CLAIMS = [
	'(program) @file',
	'(program statements: (_) @statements)',
	...['caught', 'ended'].flatMap((kind) => [`(${kind}) @${PATH}`, `(${kind} body: (block statements: (_) @statements))`, `(${kind} handlers: (_) @handlers)`]),
	'(ended end: (ending block: (block statements: (_) @finalizer)))',
	'(handler) @clause.catch',
	'(handler name: (_) @name)'
];
const LIST = { arity: 'list' } as const;
const VOCABULARY = declaredVocabulary({ file: { statements: LIST }, [PATH]: { statements: LIST, handlers: LIST, finalizer: LIST }, 'clause.catch': { name: false } });

describe('a list one arm of a path holds in a container that always stands, and another arm has no place for', () => {
	const pathOf = async (rules: typeof RULES, claims: readonly string[], vocabulary: typeof VOCABULARY, path: string) => {
		const { nodeMap, generatedIdTables } = buildNodeMap(rules);
		const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), { rules, supertypes: [] });
		const input = { grammar: 'g', bindings: await readBindings(claims.join('\n')), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary };
		const { pickDiagnostics, emit } = emitPortable(input, nodeMap, collectKindEntries(nodeMap, generatedIdTables), new Map());
		expect(pickDiagnostics.filter((found) => found.path === path)).toEqual([]);
		return emit.table.paths[path]!;
	};

	it('is what tells the arm: stated, an empty list included, it needs that arm', async () => {
		const { root, arms } = await pathOf(RULES, CLAIMS, VOCABULARY, PATH);
		const testsOf = (builder: string) => arms.find((arm) => arm.builder === builder)!.when;
		expect(root).toBe(true);
		expect(testsOf('caught')).toEqual([expect.objectContaining({ absent: ['finalizer'] })]);
		expect(testsOf('ended')).toEqual([{ absent: [], required: expect.arrayContaining(['finalizer']) }]);
	});

	it('tells it too where the claim, not the grammar, says the container stands', async () => {
		const rules = {
			program: repeat(field('statements', sym('shape'))),
			shape: seq(str('is'), choice(field('places', sym('places')), { type: 'BLANK' }), choice(field('named', sym('named')), { type: 'BLANK' })),
			places: seq(str('('), repeat(field('items', sym('identifier'))), str(')')),
			named: seq(str('{'), repeat(field('items', sym('identifier'))), str('}')),
			identifier: { type: PATTERN, value: '[a-z]+' }
		} as never;
		const claims = [
			'(program) @file',
			'(program statements: (_) @statements)',
			'((shape places: (_)) @pattern.shape)',
			'((shape !places named: (_)) @pattern.shape)',
			'(shape places: (places items: (_) @arguments))',
			'(shape named: (named items: (_) @fields))'
		];
		const { arms } = await pathOf(rules, claims, declaredVocabulary({ file: { statements: LIST }, 'pattern.shape': { arguments: LIST, fields: LIST } }), 'pattern.shape');
		const presence = arms.map(({ when }) => when.find((test) => 'absent' in test));
		expect(presence).toEqual(expect.arrayContaining([{ absent: [], required: ['arguments'] }, { absent: ['arguments'], required: [] }]));
	});
});
