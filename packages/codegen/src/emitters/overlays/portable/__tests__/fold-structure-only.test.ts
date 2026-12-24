import { describe, expect, it, vi } from 'vitest';
import { assemblePredicted } from '../../../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../../../__tests__/helpers/temp-grammar.ts';
import { EMPTY_VOCABULARY } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import type { Vocabulary } from '../../../../bindings/vocabulary.ts';
import { hydrateSlotRefs } from '../../../../compiler/assemble.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { exactSlotsOf } from '../exact.ts';
import { emitPortable } from '../index.ts';
import type { PortableTypedInput } from '../typed.ts';

let typedInput: PortableTypedInput | undefined;

vi.mock('../typed.ts', async (importOriginal) => {
	const original = await importOriginal<typeof import('../typed.ts')>();
	return { ...original, emitPortableTyped: (input: PortableTypedInput) => original.emitPortableTyped((typedInput = input)) };
});

const TREE = 'element.tree';
const NEST = 'element.nest';
const CURLY = 'element.curly';

interface Shape {
	readonly item?: (kind: string) => string;
	readonly curly?: boolean;
	readonly word?: boolean;
}

const one = (kind: string): string => `field('item', $.${kind})`;

const slotsIn = (shape: Shape): Readonly<Record<string, readonly string[]>> => ({
	'statement.match': ['tree'],
	'statement.make': ['tree'],
	[TREE]: ['nest'],
	[NEST]: ['item'],
	...(shape.curly === true ? { [CURLY]: ['item'] } : {}),
	identifier: [],
	'literal.number': []
});

const vocabularyOf = (slots: Readonly<Record<string, readonly string[]>>): Vocabulary => {
	const declared = (path: string) => new Map((slots[path] ?? []).map((slot) => [slot, { optional: false, modifier: false, slot: true as const }]));
	const vocabulary: Vocabulary = {
		...EMPTY_VOCABULARY,
		kinds: new Map(Object.keys(slots).map((path) => [path, { name: path, own: declared(path), parent: undefined, refines: undefined }])),
		slots: declared,
		composedAs: () => vocabulary
	};
	return vocabulary;
};

async function portableOf(shape: Shape = {}) {
	const { item = one, curly = false, word = true } = shape;
	const folds = curly ? ['nest', 'curly'] : ['nest'];
	const [open, close] = [{ nest: '[', curly: '{' }, { nest: ']', curly: '}' }] as const;
	const inner = (of: 'matcher' | 'transcriber') => [...folds.map((fold) => (of === 'matcher' ? `$.matcher_${fold}` : `alias($.transcriber_${fold}, $.matcher_${fold})`)), ...(word ? ['$.word'] : [])].join(', ');
	const upstream = {
		extras: '/\\s/',
		supertypes: '$._matcher_item, $._transcriber_item',
		rules: [
			'source: ($) => repeat(choice($.matcher, $.transcriber))',
			"matcher: ($) => seq('match', field('tree', $.matcher_tree))",
			"transcriber: ($) => seq('make', field('tree', alias($.transcriber_tree, $.matcher_tree)))",
			"matcher_tree: ($) => seq('(', field('nest', $._matcher_item), ')')",
			"transcriber_tree: ($) => seq('(', field('nest', $._transcriber_item), ')')",
			`_matcher_item: ($) => choice(${inner('matcher')})`,
			`_transcriber_item: ($) => choice(${inner('transcriber')})`,
			...(folds as readonly ('nest' | 'curly')[]).flatMap((fold) => [
				`matcher_${fold}: ($) => seq('${open[fold]}', ${item('word')}, '${close[fold]}')`,
				`transcriber_${fold}: ($) => seq('${open[fold]}', ${item('num')}, '${close[fold]}')`
			]),
			'num: () => /[0-9]+/'
		].join(', ')
	};
	const merges = [...folds, 'tree'].map((fold) => `matcher_${fold}: { '.': merge('${fold}', ['matcher_${fold}', 'transcriber_${fold}']) }`);
	const claimed = (kind: string, path: string, slot: string) => [`(${kind}) @${path}`, `(${kind} ${slot}: (_) @${slot})`];
	const claims = [
		...claimed('matcher', 'statement.match', 'tree'),
		...claimed('transcriber', 'statement.make', 'tree'),
		...['matcher', 'transcriber'].flatMap((of) => [...claimed(`${of}_tree`, TREE, 'nest'), ...folds.flatMap((fold) => claimed(`${of}_${fold}`, `element.${fold}`, 'item'))]),
		'(word) @identifier',
		'(num) @literal.number'
	];
	const raw = await evaluateTempGrammar(upstream, '', { bindings: `edits: { ${merges.join(', ')} }` });
	const { nodeMap, generatedIdTables } = assemblePredicted(raw);
	hydrateSlotRefs(nodeMap);
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw);
	const input = { grammar: 'g', bindings: await readBindings(claims.join('\n')), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary: vocabularyOf(slotsIn(shape)) };
	const { typed, emit, pickDiagnostics } = emitPortable(input, nodeMap, kindEntries, new Map());
	const idOf = (kind: string): number => nodeMap.nodes.get(kind)!.kindId!;
	const nestIn = (holder: string): readonly number[] =>
		emit.table.paths[TREE]!.arms.filter((arm) => arm.kind === idOf(holder)).flatMap((arm) => arm.slots.flatMap((slot) => slot.seats.flatMap((seat) => seat.kinds)));
	return { typed, pickDiagnostics, idOf, nestIn, narrowings: typed.map.slice(typed.map.indexOf('readonly narrowings: {'), typed.map.indexOf('readonly tails: {')) };
}

describe('a fold whose kinds each holder narrows apart, so no node of it fits every arm of the slot', () => {
	it('is taken as a structure only: the slot keeps the path, and the map types a node of it as never', async () => {
		const { typed, narrowings } = await portableOf();
		const nest = typed.slots.get(TREE)!.get('nest')!;
		expect(nest.kinds).toEqual([NEST, 'identifier']);
		expect(nest.narrowings).toEqual({ [NEST]: [] });
		expect(narrowings).toContain(`readonly nest: { readonly "${NEST}": never; };`);
	});

	it("builds each holder's own kind of it, since each holder's arm seats only its own", async () => {
		const { idOf, nestIn } = await portableOf();
		expect(nestIn('matcher_tree')).toContain(idOf('matcher_nest'));
		expect(nestIn('matcher_tree')).not.toContain(idOf('transcriber_nest'));
		expect(nestIn('transcriber_tree')).toContain(idOf('transcriber_nest'));
		expect(nestIn('transcriber_tree')).not.toContain(idOf('matcher_nest'));
	});

	it('is the one thing reported, naming the fold and no narrowing it admits: the display of the holders is no holder, so no pick there is undecided', async () => {
		const { pickDiagnostics } = await portableOf();
		expect(pickDiagnostics).toEqual([{ code: 'portable-narrowing-intersected', path: TREE, slot: 'nest', kinds: [NEST] }]);
	});

	it('is taken so where its kinds part at a list slot', async () => {
		const { typed } = await portableOf({ item: (kind) => `repeat(${one(kind)})` });
		expect(typed.slots.get(TREE)!.get('nest')!.narrowings).toEqual({ [NEST]: [] });
	});

	it('is taken so for each of two folds one slot holds', async () => {
		const { typed } = await portableOf({ curly: true });
		expect(typed.slots.get(TREE)!.get('nest')!.narrowings).toEqual({ [NEST]: [], [CURLY]: [] });
	});

	it('stops generation only where the slot has nothing left to take: no node fits, no arm builds a structure, and it holds no other kind', async () => {
		const unbuilt = async (shape: Shape) => {
			await portableOf(shape);
			const input = typedInput!;
			const paths = Object.fromEntries(Object.entries(input.table.paths).map(([path, row]) => [path, path === NEST || path === CURLY ? { ...row, arms: [] } : row]));
			return () => exactSlotsOf({ ...input, table: { ...input.table, paths } });
		};
		expect(await unbuilt({ curly: true, word: false })).toThrow(`no node of a fold it holds fits every one of its kinds and no arm builds a structure of it: ${TREE}.nest holds ${CURLY}, ${NEST}`);
		expect(await unbuilt({ curly: true })).not.toThrow();
	});
});
