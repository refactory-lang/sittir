import { describe, expect, it } from 'vitest';
import type { PortableSlotRoute } from '@sittir/types';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import type { EmitInputs } from '../../inputs/index.ts';
import { emitProbe, runThroughPin } from './support.ts';

const [HELD, LEAF] = [100_000, 200_000];

const slotOf = (kind: number, name: string, ...held: readonly number[]): PortableSlotRoute => ({ name, steps: [{ key: name }], multiple: false, list: false, seats: [{ at: [kind, name], kinds: held }] });
const armOf = (kind: number, builder: string, ...slots: readonly PortableSlotRoute[]) => ({ kind, builder, when: [], slots, presets: [], modifiers: {} });
const exactOf = (...paths: readonly string[]) => ({ paths, texts: [], unmapped: [], string: false, scalars: [], optional: false, narrowed: [] });
const named = (prefix: string, length: number): string[] => Array.from({ length }, (_, i) => `${prefix}${i}`);
const holderAt = (holders: readonly string[], i: number): string => (i < holders.length ? `holder.${holders[i]}` : 'held');

const chainOf = (holders: readonly string[], leaves: readonly string[], taken = leaves.length): EmitInputs['src/portable/build.ts'] => ({
	grammar: 'python',
	node: 'PythonNode',
	map: 'PythonMap',
	imports: { vocabulary: '@sittir/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@sittir/common/portable/utils', nodes: '@sittir/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@sittir/types' },
	table: {
		builders: { ...Object.fromEntries(holders.map((name) => [name, 'config'])), held: 'config', ...Object.fromEntries(leaves.map((name) => [name, 'nullary'])) },
		paths: {
			...Object.fromEntries(holders.map((name, i) => [holderAt(holders, i), { root: true, arms: [armOf(i, name, slotOf(i, 'inner', i + 1 < holders.length ? i + 1 : HELD))] }])),
			held: { arms: [{ ...armOf(HELD, 'held', slotOf(HELD, 'leaf', ...leaves.slice(0, taken).map((_, i) => LEAF + i))), holders: [[holders.length - 1, 'inner']] }] },
			...Object.fromEntries(leaves.map((name, i) => [`leaf.${name}`, { root: true, arms: [armOf(LEAF + i, name)] }]))
		}
	},
	slots: { ...Object.fromEntries(holders.map((_, i) => [holderAt(holders, i), { inner: exactOf(holderAt(holders, i + 1)) }])), held: { leaf: exactOf(...leaves.map((name) => `leaf.${name}`)) } },
	viewed: [...holders.map((_, i) => holderAt(holders, i)), 'held', ...leaves.map((name) => `leaf.${name}`)],
	textPaths: [],
	textInputs: [],
	textValues: [],
	textKinds: [],
	modifiers: {},
	facts: {},
	holes: [],
	decided: {},
	narrowings: {}
});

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

describe.skipIf(!isBootstrapped(bootstrapDir()))('the functions of a chain of holders', () => {
	it('narrow the input of every holder up to the root where the last one takes less, and are written twice however long the chain is', () => {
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

	it('write each case of a wide slot once, though each case stops its function until the arm it names is written', () => {
		const leaves = named('l', 60);
		const { text, diagnostics } = runThroughPin(emitProbe('src/portable/build.ts', chainOf(['h0'], leaves), counting('switchCase', 'true')));
		expect(text.match(/\bcase 'leaf\.l\d+'/g)).toHaveLength(leaves.length);
		expect(diagnostics.map(({ message }) => message)).toEqual([`written ${text.match(/\bcase '/g)!.length} times`]);
	}, 150_000);
});
