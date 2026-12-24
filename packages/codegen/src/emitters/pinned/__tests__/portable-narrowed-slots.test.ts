import { describe, expect, it } from 'vitest';
import type { PortableSlotRoute } from '@sittir/model/portable-table';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import type { EmitInputs } from '../../inputs/index.ts';
import { emitProbe, runThroughPin } from './support.ts';

const HOLDERS = ['a', 'b', 'c', 'd', 'e'] as const;
const [HELD, FITS, OTHER] = [20, 30, 31];

const slotOf = (kind: number, name: string, held: number): PortableSlotRoute => ({ name, steps: [{ key: name }], multiple: false, list: false, seats: [{ at: [kind, name], kinds: [held] }] });
const armOf = (kind: number, builder: string, ...slots: readonly PortableSlotRoute[]) => ({ kind, builder, when: [], slots, presets: [], modifiers: {} });
const exactOf = (...paths: readonly string[]) => ({ paths, texts: [], unmapped: [], string: false, scalars: [], optional: false, narrowed: [] });
const holderAt = (i: number): string => (i < HOLDERS.length ? `holder.${HOLDERS[i]}` : 'held');

const CHAIN: EmitInputs['src/portable/build.ts'] = {
	grammar: 'python',
	node: 'PythonNode',
	map: 'PythonMap',
	imports: { vocabulary: '@sittir/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@sittir/common/portable/utils', nodes: '@sittir/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@sittir/types', words: '../refused-words.js' },
	table: {
		builders: { ...Object.fromEntries(HOLDERS.map((name) => [name, 'config'])), held: 'config', fits: 'nullary', other: 'nullary' },
		paths: {
			...Object.fromEntries(HOLDERS.map((name, i) => [holderAt(i), { root: true, arms: [armOf(i, name, slotOf(i, 'inner', i + 1 < HOLDERS.length ? i + 1 : HELD))] }])),
			held: { arms: [{ ...armOf(HELD, 'held', slotOf(HELD, 'leaf', FITS)), holders: [[HOLDERS.length - 1, 'inner']] }] },
			'leaf.fits': { root: true, arms: [armOf(FITS, 'fits')] },
			'leaf.other': { root: true, arms: [armOf(OTHER, 'other')] }
		}
	},
	slots: { ...Object.fromEntries(HOLDERS.map((_, i) => [holderAt(i), { inner: exactOf(holderAt(i + 1)) }])), held: { leaf: exactOf('leaf.fits', 'leaf.other') } },
	viewed: [...HOLDERS.map((_, i) => holderAt(i)), 'held', 'leaf.fits', 'leaf.other'],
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

const COUNTED = `
const build = EMITTERS['src/portable/build.ts'];
let times = 0;
(EMITTERS as Record<string, unknown>)['src/portable/build.ts'] = (builders: object, ...rest: [never, never, never]) => {
	const variableDeclaratorPlain = new Proxy(Reflect.get(builders, 'variableDeclaratorPlain'), {
		apply: (target, self, args) => {
			if (args[0].name === 'holder_a') times += 1;
			return Reflect.apply(target, self, args);
		}
	});
	const { root, diagnostics } = build(Object.create(builders, { variableDeclaratorPlain: { value: variableDeclaratorPlain } }) as never, ...rest);
	return { root, diagnostics: [...diagnostics, { code: 'portable-emit-unfit-slot', module: 'src/portable/build.ts', message: \`written \${times} times\` }] };
};
`;

describe.skipIf(!isBootstrapped(bootstrapDir()))('a slot that takes less where it is held, under a chain of holders', () => {
	it('narrows the input of every holder up to the root, with each function written twice however long the chain is', () => {
		const { text, diagnostics } = runThroughPin(emitProbe('src/portable/build.ts', CHAIN, COUNTED));
		for (const name of HOLDERS) expect(text).toContain(`const holder_${name} = (input: ArmInput<PathInput<PythonMap, 'holder.${name}'>, holder_${name}$Slots>`);
		expect(diagnostics.map(({ message }) => message)).toEqual(['written 2 times']);
	}, 150_000);
});
