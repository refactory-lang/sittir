import { describe, expect, it } from 'vitest';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import type { EmitInputs } from '../../inputs/index.ts';
import { emitThroughPin } from './support.ts';

type BuildInput = EmitInputs['src/portable/build.ts'];
type Arm = BuildInput['table']['paths'][string]['arms'][number];

const text = { paths: [], texts: [], unmapped: [], string: true, scalars: [], optional: true, narrowed: [] } as const;
const base = (key: string, optional: boolean): Arm['slots'][number] => ({
	name: key,
	steps: [{ key: 'baseList', builder: 'baseList', optional: true }, { key, ...(optional ? { optional: true } : {}) }],
	multiple: false,
	list: false,
	seats: [{ at: [286, key], kinds: [1] }]
});
const inputWith = (slots: Arm['slots']): BuildInput => ({
	grammar: 'csharp',
	node: 'CsharpNode',
	map: 'CsharpMap',
	imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
	table: { builders: { classDeclaration: 'config', baseList: 'config' }, paths: { 'declaration.type.class': { root: true, arms: [{ kind: 271, builder: 'classDeclaration', when: [], slots, presets: [], modifiers: {} }] } } },
	slots: { 'declaration.type.class': Object.fromEntries(slots.map(({ name }) => [name, text])) },
	viewed: [],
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

describe.skipIf(!isBootstrapped(bootstrapDir()))('a node that stands only when one of its slots is given', () => {
	const written = (slots: Arm['slots']): string => {
		const { text, diagnostics } = emitThroughPin('src/portable/build.ts', inputWith(slots));
		expect(diagnostics).toEqual([]);
		return text.replace(/\s+/g, ' ');
	};

	it('asks for the slot it needs, and leaves out the one it can stand without', () => {
		const built = written([base('extends', false), base('sealed', true)]);
		expect(built).toContain("extends: input.extends === undefined ? missing('declaration.type.class.extends') :");
		expect(built).toContain('sealed: input.sealed === undefined ? undefined :');
	}, 150_000);

	it('asks for nothing where the one slot tells whether the node stands', () => {
		const built = written([base('extends', false)]);
		expect(built).toContain('input.extends === undefined ? undefined : b.baseList(');
		expect(built).not.toContain('missing(');
	}, 150_000);
});
