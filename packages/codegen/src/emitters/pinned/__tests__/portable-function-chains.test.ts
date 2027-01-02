import { describe, expect, it } from 'vitest';
import type { PortableSeat, PortableSlotRoute } from '@semmetree/model/portable-table';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import type { EmitInputs } from '../../inputs/index.ts';
import { emitProbe, runThroughPin } from './support.ts';

type BuildInput = EmitInputs['src/portable/build.ts'];

const [HELD, LEAF] = [100_000, 200_000];

const routeOf = (kind: number, name: string, seat: Omit<PortableSeat, 'at'>): PortableSlotRoute => ({ name, steps: [{ key: name }], multiple: false, list: false, seats: [{ at: [kind, name], ...seat }] });
const slotOf = (kind: number, name: string, ...held: readonly number[]): PortableSlotRoute => routeOf(kind, name, { kinds: held });
const armOf = (kind: number, builder: string, ...slots: readonly PortableSlotRoute[]) => ({ kind, builder, when: [], slots, presets: [], modifiers: {} });
const exactOf = (...paths: readonly string[]) => ({ paths, texts: [], unmapped: [], string: false, scalars: [], optional: false, narrowed: [] });
const named = (prefix: string, length: number): string[] => Array.from({ length }, (_, i) => `${prefix}${i}`);
const holderAt = (holders: readonly string[], i: number): string => (i < holders.length ? `holder.${holders[i]}` : 'held');

const inputOf = (table: BuildInput['table'], slots: BuildInput['slots']): BuildInput => ({
	grammar: 'python',
	node: 'PythonNode',
	map: 'PythonMap',
	imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
	table,
	slots,
	viewed: Object.keys(table.paths),
	textPaths: [],
	words: {},
	wordTexts: {},
	textInputs: [],
	textValues: [],
	textKinds: [],
	modifiers: {},
	facts: {},
	holes: [],
	decided: {},
	narrowings: {}
});

const chainOf = (holders: readonly string[], leaves: readonly string[], taken = leaves.length): BuildInput =>
	inputOf(
		{
			builders: { ...Object.fromEntries(holders.map((name) => [name, 'config'])), held: 'config', ...Object.fromEntries(leaves.map((name) => [name, 'nullary'])) },
			paths: {
				...Object.fromEntries(holders.map((name, i) => [holderAt(holders, i), { root: true, arms: [armOf(i, name, slotOf(i, 'inner', i + 1 < holders.length ? i + 1 : HELD))] }])),
				held: { arms: [{ ...armOf(HELD, 'held', slotOf(HELD, 'leaf', ...leaves.slice(0, taken).map((_, i) => LEAF + i))), holders: [[holders.length - 1, 'inner']] }] },
				...Object.fromEntries(leaves.map((name, i) => [`leaf.${name}`, { root: true, arms: [armOf(LEAF + i, name)] }]))
			}
		},
		{ ...Object.fromEntries(holders.map((_, i) => [holderAt(holders, i), { inner: exactOf(holderAt(holders, i + 1)) }])), held: { leaf: exactOf(...leaves.map((name) => `leaf.${name}`)) } }
	);

const pickedAt = (i: number): readonly [number, number] => [2 * i, 2 * i + 1];

const ringOfPicks = (length: number): BuildInput => {
	const paths = named('pick.p', length);
	const next = (i: number): number => (i + 1) % length;
	return inputOf(
		{
			builders: Object.fromEntries(paths.flatMap((_, i) => pickedAt(i).map((kind) => [`k${kind}`, 'config']))),
			paths: Object.fromEntries(
				paths.map((path, i) => {
					const held = pickedAt(next(i));
					return [path, { root: true, arms: pickedAt(i).map((kind, at) => ({ ...armOf(kind, `k${kind}`, slotOf(kind, 'inner', ...held)), when: [{ slot: 'inner', kinds: [held[at]!] }] })) }];
				})
			)
		},
		Object.fromEntries(paths.map((path, i) => [path, { inner: { ...exactOf(paths[next(i)]!), optional: true } }]))
	);
};

const containedTwice = (): BuildInput => {
	const [HOLDER, ITEM, NOTE, MARK, PLAIN, FRAMED] = [1, 2, 3, 4, 5, 6];
	const itemIn = (builder: string, note: PortableSlotRoute): Omit<PortableSeat, 'at'> => ({ kinds: [ITEM], within: [{ builder, key: 'content', slots: [note] }] });
	return inputOf(
		{
			builders: { holder: 'config', item: 'nullary', note: 'nullary', mark: 'nullary', plain: 'config', framed: 'config', frame: 'config' },
			paths: {
				holder: {
					root: true,
					arms: [armOf(HOLDER, 'holder', routeOf(HOLDER, 'first', itemIn('plain', slotOf(PLAIN, 'note', NOTE, MARK))), routeOf(HOLDER, 'second', itemIn('framed', routeOf(FRAMED, 'note', { kinds: [NOTE], within: [{ builder: 'frame', key: 'inner' }] }))))]
				},
				item: { root: true, arms: [armOf(ITEM, 'item')] },
				note: { root: true, arms: [armOf(NOTE, 'note')] },
				mark: { root: true, arms: [armOf(MARK, 'mark')] }
			}
		},
		{ holder: { first: exactOf('item'), second: exactOf('item') }, item: { note: { ...exactOf('note', 'mark'), optional: true } } }
	);
};

const twoForms = (absent: readonly string[]): BuildInput => {
	const [ALONE, FROM, NOTE, MARK, MODULE] = [1, 2, 3, 4, 5];
	return inputOf(
		{
			builders: { alone: 'config', from: 'config', note: 'nullary', mark: 'nullary', module: 'nullary' },
			paths: {
				item: {
					root: true,
					arms: [
						{ ...armOf(ALONE, 'alone', slotOf(ALONE, 'note', NOTE)), when: [{ absent, required: ['note'] }] },
						{ ...armOf(FROM, 'from', slotOf(FROM, 'note', MARK), slotOf(FROM, 'module', MODULE)), when: [{ absent: [], required: ['note', 'module'] }] }
					]
				},
				note: { root: true, arms: [armOf(NOTE, 'note')] },
				mark: { root: true, arms: [armOf(MARK, 'mark')] },
				module: { root: true, arms: [armOf(MODULE, 'module')] }
			}
		},
		{ item: { note: { ...exactOf('note', 'mark'), optional: true }, module: { ...exactOf('module'), optional: true } } }
	);
};

const counting = (builder: string, condition: string): string => `
const build = EMITTERS['src/portable/build.ts'];
let times = 0;
(EMITTERS as Record<string, unknown>)['src/portable/build.ts'] = (builders: object, ...rest: [never, never, never]) => {
	const counted = new Proxy(Reflect.get(builders, '${builder}'), {
		apply: (target, self, args) => {
			if (${condition}) times += 1;
			return Reflect.apply(target, self, args);
		}
	});
	const { root, diagnostics } = build(Object.create(builders, { ${builder}: { value: counted } }) as never, ...rest);
	return { root, diagnostics: [...diagnostics, { code: 'portable-emit-unfit-slot', module: 'src/portable/build.ts', message: \`written \${times} times\` }] };
};
`;

describe.skipIf(!isBootstrapped(bootstrapDir()))('the functions of paths that hold one another', () => {
	it('narrow the input of every holder of a chain up to the root where the last one takes less, and are written twice however long the chain is', () => {
		const holders = named('h', 5);
		const { text, diagnostics } = runThroughPin(emitProbe('src/portable/build.ts', chainOf(holders, ['fits', 'other'], 1), counting('variableDeclaratorPlain', "args[0].name === 'holder_h0'")));
		for (const name of holders) expect(text).toContain(`const holder_${name} = (input: ArmInput<PathInput<PythonMap, 'holder.${name}'>, holder_${name}$Slots>`);
		expect(diagnostics.map(({ message }) => message)).toEqual(['written 2 times']);
	}, 150_000);

	it('need no more stack for a long chain than for a short one', () => {
		const holders = named('h', 6_000);
		const { text, diagnostics } = runThroughPin(emitProbe('src/portable/build.ts', chainOf(holders, ['fits'])));
		expect(text.match(/^const holder_h\d+ = \(/gm)).toHaveLength(holders.length);
		expect(diagnostics).toEqual([]);
	}, 150_000);

	it('need no more stack for a long ring of paths whose arms are picked by the kind they hold', () => {
		const length = 1_500;
		const { text, diagnostics } = runThroughPin(emitProbe('src/portable/build.ts', ringOfPicks(length)));
		expect(text.match(/^const pick_p\d+\$\d+_inner\$kind = \(/gm)).toHaveLength(length);
		expect(diagnostics).toEqual([]);
	}, 150_000);

	it('are one for each container, where two containers hold a slot of the same name in their own ways, and what only one of them takes gets a diagnostic', () => {
		const { text, diagnostics } = runThroughPin(emitProbe('src/portable/build.ts', containedTwice()));
		expect(text).toContain('b.plain({ content: item$2(value), note: value.note === undefined ? missing(\'item.note\') : item$2_note(value.note) })');
		expect(text).toContain('b.framed({ content: item$2(value), note: value.note === undefined ? missing(\'item.note\') : item$2_note$1(value.note) })');
		expect(text.match(/case '(?:note|mark)':\n.*;/g)).toEqual([
			"case 'note':\n      return note$3(value);",
			"case 'mark':\n      return mark$4(value);",
			"case 'note':\n      return b.frame({ inner: note$3(value) });",
			"case 'mark':\n      return unbuilt('item.note', value);"
		]);
		expect(diagnostics).toEqual([expect.objectContaining({ code: 'portable-emit-unplaced-arm', path: 'item', slot: 'note', message: expect.stringMatching(/^mark /) })]);
	}, 150_000);

	it("say nothing of a path that only an arm for other members takes: the one is picked where a member is absent that the other requires", () => {
		const unplaced = (input: BuildInput) => runThroughPin(emitProbe('src/portable/build.ts', input)).diagnostics.map(({ code, message }) => [code, message.split(' ')[0]]);
		expect(unplaced(twoForms([]))).toContainEqual(['portable-emit-unplaced-arm', 'mark']);
		expect(unplaced(twoForms(['module']))).toEqual([]);
	}, 150_000);

	it('write each case of a wide slot once, though each case stops its function until the arm it names is written', () => {
		const leaves = named('l', 60);
		const { text, diagnostics } = runThroughPin(emitProbe('src/portable/build.ts', chainOf(['h0'], leaves), counting('switchCase', 'true')));
		expect(text.match(/\bcase 'leaf\.l\d+'/g)).toHaveLength(leaves.length);
		expect(diagnostics.map(({ message }) => message)).toEqual([`written ${text.match(/\bcase '/g)!.length} times`]);
	}, 150_000);
});
