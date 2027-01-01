import { describe, expect, it, vi } from 'vitest';
import { CHOICE, FIELD, PATTERN, REPEAT, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types';
import { buildNodeMap } from '../../../../__tests__/helpers/synth-node-map.ts';
import { declaredVocabulary } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { exactSetsOf } from '../exact.ts';
import { emitPortable } from '../index.ts';
import type { PortableMapInput } from '../portable-map.ts';

const mapInputs: PortableMapInput[] = [];

vi.mock('../portable-map.ts', async (importOriginal) => {
	const original = await importOriginal<typeof import('../portable-map.ts')>();
	return { ...original, emitPortableMap: (input: PortableMapInput) => (mapInputs.push(input), original.emitPortableMap(input)) };
});

const sym = (name: string) => ({ type: SYMBOL, name });
const str = (value: string) => ({ type: STRING, value });
const seq = (...members: readonly unknown[]) => ({ type: SEQ, members });
const choice = (...members: readonly unknown[]) => ({ type: CHOICE, members });
const field = (name: string, content: unknown) => ({ type: FIELD, name, content });
const optional = (content: unknown) => choice(content, { type: 'BLANK' });
const repeat = (content: unknown) => ({ type: REPEAT, content });

const RULES = {
	program: repeat(choice(sym('func'), sym('spec'))),
	func: seq(str('func'), field('name', sym('identifier')), optional(field('body', sym('block')))),
	block: seq(str('{'), str('}')),
	spec: seq(str('type'), field('name', sym('identifier')), field('type', choice(sym('identifier'), sym('struct')))),
	struct: seq(str('struct'), str('{'), field('fields', repeat(sym('identifier'))), str('}')),
	identifier: { type: PATTERN, value: '[a-zA-Z_]+' }
} as never;

const PUBLIC = '^[A-Z]';
const PRIVATE = '^[a-z_]';
const named = (kind: string, more: string, path: string): string[] => [
	`((${kind} name: (identifier) @_n${more}) @${path}.public (#match? @_n "${PUBLIC}"))`,
	`((${kind} name: (identifier) @_n${more}) @${path}.private (#match? @_n "${PRIVATE}"))`
];

const FUNCTION = 'declaration.function';
const SIGNATURE = 'declaration.function.signature';
const DEFINITION = 'declaration.type.definition';
const STRUCT = 'declaration.type.struct';

const CLAIMS = [
	`(func) @${FUNCTION}`,
	'(func name: (_) @name body: (_)? @body)',
	`(func !body) @${SIGNATURE}`,
	...named('func', ' !body', SIGNATURE),
	...named('func', '', FUNCTION),
	`(spec) @${DEFINITION}`,
	'(spec name: (_) @name)',
	'(spec type: (_) @value)',
	`(spec type: (struct)) @${STRUCT}`,
	...named('spec', ' type: (struct)', STRUCT),
	'(spec type: (struct fields: (_) @fields))',
	'(struct) @type.struct',
	'(struct fields: (_) @fields)',
	'(identifier) @identifier'
];

const NAMED = { name: false } as const;
const PATHS = {
	...Object.fromEntries([FUNCTION, SIGNATURE].flatMap((path) => [path, `${path}.public`, `${path}.private`].map((at) => [at, { ...NAMED, body: false }] as const))),
	...Object.fromEntries([STRUCT, `${STRUCT}.public`, `${STRUCT}.private`].map((path) => [path, { ...NAMED, fields: { arity: 'list' } }] as const)),
	[DEFINITION]: { ...NAMED, value: false },
	'type.struct': { fields: { arity: 'list' as const } },
	identifier: {}
};

const { nodeMap, generatedIdTables } = buildNodeMap(RULES);
const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
const id = (kind: string): number => kindEntries.find((entry) => entry.kind === kind)!.id;
const name = (pattern: string) => ({ slot: 'name', pattern });
const pathsOf = async (claims: readonly string[], vocabulary: Parameters<typeof declaredVocabulary>[0]) => {
	const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), { rules: RULES, supertypes: [] });
	const input = { grammar: 'g', bindings: await readBindings(claims.join('\n')), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary: declaredVocabulary(vocabulary) };
	return emitPortable(input, nodeMap, kindEntries, new Map()).emit.table.paths;
};

describe('claims of one kind, read in order', async () => {
	const paths = await pathsOf(CLAIMS, PATHS);
	const textsOf = (path: string) => paths[path]!.arms.map((arm) => arm.readTexts);

	it('tell one that compares a text and rules a slot out from its siblings by the text, and never meet it where the slot is there', () => {
		expect(textsOf(`${SIGNATURE}.private`)).toEqual([{ own: [name(PRIVATE)], others: [[name(PUBLIC)]] }]);
		expect(textsOf(`${FUNCTION}.private`)).toEqual([{ own: [name(PRIVATE)], others: [[name(PUBLIC)]] }]);
	});

	it('leave the last one no kind an earlier one tests for, in what it builds and in its types', () => {
		const value = paths[DEFINITION]!.arms.flatMap(({ slots }) => slots.filter((slot) => slot.name === 'value'));
		expect(value.flatMap(({ seats }) => seats.flatMap(({ kinds }) => kinds))).toEqual([id('identifier')]);
		expect(textsOf(DEFINITION)).toEqual([undefined]);
		expect(exactSetsOf(mapInputs[0]!).slots.get(DEFINITION)?.get('value')?.kinds).toEqual(['identifier']);
	});
});

describe('two claims of one kind that compare the same text, one of them testing a child too', async () => {
	const paths = await pathsOf([...CLAIMS, ...named('spec', ' type: (_)', DEFINITION)], { ...PATHS, [`${DEFINITION}.public`]: { ...NAMED, value: false }, [`${DEFINITION}.private`]: { ...NAMED, value: false } });

	it('are told apart by the child: the one without the test takes no such kind', () => {
		for (const path of [DEFINITION, `${DEFINITION}.public`, `${DEFINITION}.private`]) {
			const value = paths[path]!.arms.flatMap(({ slots }) => slots.filter((slot) => slot.name === 'value'));
			expect(value.flatMap(({ seats }) => seats.flatMap(({ kinds }) => kinds))).toEqual([id('identifier')]);
		}
		expect(paths[`${DEFINITION}.private`]!.arms.map((arm) => arm.readTexts)).toEqual([{ own: [name(PRIVATE)], others: [[name(PUBLIC)]] }]);
	});
});
