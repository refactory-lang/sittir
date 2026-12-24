import { describe, expect, it } from 'vitest';
import type { PortableSlotRoute } from '@sittir/types';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import type { EmitInputs } from '../../inputs/index.ts';
import { emitProbe, runThroughPin } from './support.ts';

const [HELD, FITS, OTHER] = [100_000, 100_001, 100_002];

const slotOf = (kind: number, name: string, held: number): PortableSlotRoute => ({ name, steps: [{ key: name }], multiple: false, list: false, seats: [{ at: [kind, name], kinds: [held] }] });
const armOf = (kind: number, builder: string, ...slots: readonly PortableSlotRoute[]) => ({ kind, builder, when: [], slots, presets: [], modifiers: {} });
const exactOf = (...paths: readonly string[]) => ({ paths, texts: [], unmapped: [], string: false, scalars: [], optional: false, narrowed: [] });
const holdersOf = (length: number): string[] => Array.from({ length }, (_, i) => `h${i}`);

const chainOf = (holders: readonly string[], leaves: readonly string[]): EmitInputs['src/portable/build.ts'] => {
	const holderAt = (i: number): string => (i < holders.length ? `holder.${holders[i]}` : 'held');
	return {
		grammar: 'python',
		node: 'PythonNode',
		map: 'PythonMap',
		imports: { vocabulary: '@sittir/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@sittir/common/portable/utils', nodes: '@sittir/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@sittir/types' },
		table: {
			builders: { ...Object.fromEntries(holders.map((name) => [name, 'config'])), held: 'config', fits: 'nullary', other: 'nullary' },
			paths: {
				...Object.fromEntries(holders.map((name, i) => [holderAt(i), { root: true, arms: [armOf(i, name, slotOf(i, 'inner', i + 1 < holders.length ? i + 1 : HELD))] }])),
				held: { arms: [{ ...armOf(HELD, 'held', slotOf(HELD, 'leaf', FITS)), holders: [[holders.length - 1, 'inner']] }] },
				'leaf.fits': { root: true, arms: [armOf(FITS, 'fits')] },
				'leaf.other': { root: true, arms: [armOf(OTHER, 'other')] }
			}
		},
		slots: { ...Object.fromEntries(holders.map((_, i) => [holderAt(i), { inner: exactOf(holderAt(i + 1)) }])), held: { leaf: exactOf(...leaves) } },
		viewed: [...holders.map((_, i) => holderAt(i)), 'held', 'leaf.fits', 'leaf.other'],
		textPaths: [],
		textInputs: [],
		textValues: [],
		textKinds: [],
		modifiers: {},
		facts: {},
		holes: [],
		decided: {},
		narrowings: {}
	};
};

const COUNTED = `
const build = EMITTERS['src/portable/build.ts'];
let times = 0;
(EMITTERS as Record<string, unknown>)['src/portable/build.ts'] = (builders: object, ...rest: [never, never, never]) => {
	const variableDeclaratorPlain = new Proxy(Reflect.get(builders, 'variableDeclaratorPlain'), {
		apply: (target, self, args) => {
			if (args[0].name === 'holder_h0') times += 1;
			return Reflect.apply(target, self, args);
		}
	});
	const { root, diagnostics } = build(Object.create(builders, { variableDeclaratorPlain: { value: variableDeclaratorPlain } }) as never, ...rest);
	return { root, diagnostics: [...diagnostics, { code: 'portable-emit-unfit-slot', module: 'src/portable/build.ts', message: \`written \${times} times\` }] };
};
`;

describe.skipIf(!isBootstrapped(bootstrapDir()))('the functions of a chain of holders', () => {
	it('narrow the input of every holder up to the root where the last one takes less, and are written twice however long the chain is', () => {
		const holders = holdersOf(5);
		const { text, diagnostics } = runThroughPin(emitProbe('src/portable/build.ts', chainOf(holders, ['leaf.fits', 'leaf.other']), COUNTED));
		for (const name of holders) expect(text).toContain(`const holder_${name} = (input: ArmInput<PathInput<PythonMap, 'holder.${name}'>, holder_${name}$Slots>`);
		expect(diagnostics.map(({ message }) => message)).toEqual(['written 2 times']);
	}, 150_000);

	it('need no more stack for a long chain than for a short one', () => {
		const holders = holdersOf(1_000);
		const { text, diagnostics } = runThroughPin(emitProbe('src/portable/build.ts', chainOf(holders, ['leaf.fits'])));
		for (const name of holders) expect(text).toContain(`const holder_${name} = (`);
		expect(diagnostics).toEqual([]);
	}, 150_000);
});
