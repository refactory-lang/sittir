import { describe, expect, it } from 'vitest';
import { runLooseText, type LooseScope } from '../../../__tests__/helpers/loose-module.ts';
import type { CoerceEmitInput, CoerceHelper, CoerceItem, SlotFunctionInput, TaggedFunctionInput } from '../../inputs/coerce.ts';
import { emitThroughPin } from './support.ts';

const KINDS = { True: 68, Integer: 100, List: 7, Star: 8 };
const member = (name: keyof typeof KINDS) => ({ member: name });
const helpers = (...names: CoerceHelper[]): CoerceItem[] => names.map((name) => ({ kind: 'coerceHelper', name }));
const imports = (source: string, ...names: string[]): CoerceEmitInput['items'][number] => ({ kind: 'import', source, typeOnly: false, specifiers: names.map((name) => ({ name })) });
const HEAD: CoerceEmitInput['items'] = [
	{ kind: 'namespaceImport', source: './raw.js', name: 'F', typeOnly: false },
	imports('../kinds.js', 'TSKindId'),
	imports('@semmetree/common/utils', 'describeValue', 'isNodeValue', 'numberRefusal')
];

const slot = (input: Partial<SlotFunctionInput>): SlotFunctionInput => ({
	kind: 'slotFunction',
	name: '_resolve',
	absent: 'given',
	emptyIsAbsent: false,
	node: 'placed',
	ids: [],
	idsPlaced: false,
	number: 'refused',
	bigint: 'refused',
	boolean: 'refused',
	fixed: [],
	patterns: [],
	text: { result: 'refused' },
	takes: '_expression',
	...input
});

function module(input: Pick<CoerceEmitInput, 'items'> & Partial<CoerceEmitInput>, call: string, scope: LooseScope = {}) {
	const { text } = emitThroughPin('src/factories/coerce.ts', { words: [], ...input, items: [...HEAD, ...input.items, { kind: 'text', site: 'coercer text', text: `export function run(v: unknown): unknown {\n\treturn ${call};\n}` }] });
	const { run } = runLooseText(text!, {}, { kinds: KINDS, ...scope });
	return { text: text!, run: run! };
}

describe('the loose builders as emitted', () => {
	it('is an empty module for no input', () => {
		expect(emitThroughPin('src/factories/coerce.ts', { items: [], words: [] }).text!.replace(/^\/\/.*\n/gm, '').trim()).toBe('');
	});

	it('reads a token into its config, and tells a text that is none of them', () => {
		const { run } = module(
			{
				items: [
					{
						kind: 'lexedFunction',
						name: '_lexed_char',
						builder: 'buildChar',
						pattern: { name: '_pattern_char', source: "^(?<b>b)?'(?<content>[^\\\\']|\\\\.)'$", flags: 'su' },
						slots: [{ group: 'b', property: 'b', flag: true }, { group: 'content', property: 'content', flag: false }],
						options: [],
						direct: false
					}
				]
			},
			'_lexed_char(v as string)'
		);
		expect(run("'a'")).toEqual({ builder: 'buildChar', args: [{ content: 'a' }] });
		expect(run("b'a'")).toEqual({ builder: 'buildChar', args: [{ b: true, content: 'a' }] });
		expect(run('a')).toBeUndefined();
	});

	it('gives a kind id the slot holds as it is, and any other number as a number', () => {
		const { run } = module(
			{
				items: [
					...helpers('_refuse'),
					{ kind: 'numberFunction', literals: [{ build: { pattern: 'integerRe', builder: 'buildInteger' }, integer: true, signed: false }] },
					slot({ place: 'placeExpression', ids: [member('True')], number: 'literal', bigint: 'literal' })
				]
			},
			"_resolve(v, 'List.items')",
			{ patterns: { integerRe: /^\d+$/ }, place: (value) => ({ placed: value }) }
		);
		expect(run(KINDS.True)).toBe(KINDS.True);
		expect(run(287)).toEqual({ placed: { builder: 'buildInteger', args: ['287'] } });
		expect(run(287n)).toEqual({ placed: { builder: 'buildInteger', args: ['287'] } });
		expect(() => run(-1)).toThrow(RangeError);
		expect(() => run(true)).toThrow('List.items: takes _expression, not true');
		expect(() => run('')).toThrow('List.items: takes _expression, not ""');
	});

	it('builds a tagged config of a kind it takes, and refuses any other in the words of the slot', () => {
		const tagged = (cases: TaggedFunctionInput['cases'], namesSlot: boolean): TaggedFunctionInput => ({ kind: 'taggedFunction', name: '_tagged', namesSlot, cases });
		const config = module(
			{ items: [...helpers('_refuse'), slot({ tagged: { name: '_tagged', namesSlot: false } }), tagged([{ member: member('List'), becomes: { result: 'coerced', coercer: 'coerceToList' } }], false), { kind: 'text', site: 'coercer text', text: 'function coerceToList(v: unknown): unknown {\n\treturn { list: v };\n}' }] },
			"_resolve(v, 'List.items')"
		);
		expect(config.run({ $type: KINDS.List, items: ['a'] })).toEqual({ list: { $type: KINDS.List, items: ['a'] } });
		expect(() => config.run({ $type: KINDS.Star })).toThrow('List.items: takes _expression, not {"$type":8}');
		expect(config.text).toMatch(/_tagged\(v\)/);

		const text = module(
			{ items: [...helpers('_refuse', '_text', '_constant'), slot({ tagged: { name: '_tagged', namesSlot: true } }), tagged([{ member: member('Integer'), becomes: { result: 'text', builder: 'buildInteger' } }, { member: member('Star'), becomes: { result: 'constant', text: '*', member: member('Star') } }], true)] },
			"_resolve(v, 'List.items')"
		);
		expect(text.run({ $type: KINDS.Integer, text: '1' })).toEqual({ builder: 'buildInteger', args: ['1'] });
		expect(text.run({ $type: KINDS.Star, text: '*' })).toBe(KINDS.Star);
		expect(() => text.run({ $type: KINDS.Integer })).toThrow('List.items: {"$type":100} takes its text');
		expect(() => text.run({ $type: KINDS.Star, text: '/' })).toThrow('takes its text, *');
	});

	it('refuses a text that starts the way another form does', () => {
		const { run } = module(
			{ items: [...helpers('_led'), { kind: 'leadFunction', name: '_lead', leads: [{ pattern: { name: '_pattern_doc', source: '^/', flags: 'su' }, builder: 'comment.doc' }] }] },
			'_lead(v as string)'
		);
		expect(() => run(' note')).not.toThrow();
		expect(() => run('/ note')).toThrow('"/ note" starts the way comment.doc does');
	});
});
