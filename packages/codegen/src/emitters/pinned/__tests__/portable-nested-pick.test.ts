import { describe, expect, it } from 'vitest';
import type { PortableBuildArm } from '@semmetree/model/portable-table';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import { emitThroughPin } from './support.ts';

const PATH = 'expression.parenthesized';
const [PLACE, OTHER, MEMBER, CALL] = [8, 9, 6, 10];

const arm = (kind: number, builder: string, kinds: readonly number[]): PortableBuildArm => ({
	kind,
	builder,
	when: [{ slot: 'expression', kinds }, { absent: [], required: ['expression'] }],
	slots: [{ name: 'expression', steps: [{ key: 'expression' }], multiple: false, list: false, seats: [{ at: [kind, 'expression'], kinds }] }],
	presets: [],
	modifiers: {}
});
const nullary = (kind: number, builder: string) => ({ root: true as const, arms: [{ kind, builder, when: [], slots: [], presets: [], modifiers: {} }] });

describe.skipIf(!isBootstrapped(bootstrapDir()))('a path nested in itself, in the generated portable build', () => {
	it('counts as the one form its seat takes only when its own content belongs to that form', () => {
		const paths = [PATH, 'expression.call', 'expression.member'];
		const { text, diagnostics } = emitThroughPin('src/portable/build.ts', {
			grammar: 'python',
			node: 'PythonNode',
			map: 'PythonMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { place: 'config', other: 'config', member: 'nullary', call: 'nullary' },
				paths: {
					[PATH]: { root: true, arms: [arm(PLACE, 'place', [MEMBER, PLACE]), arm(OTHER, 'other', [CALL, OTHER])] },
					'expression.member': nullary(MEMBER, 'member'),
					'expression.call': nullary(CALL, 'call')
				}
			},
			slots: { [PATH]: { expression: { paths, texts: [], unmapped: [], string: false, scalars: [], optional: false, narrowed: [] } } },
			viewed: paths,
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
		expect(diagnostics).toEqual([]);
		const start = text.indexOf(`const expression_parenthesized$${PLACE}_expression$kind = `);
		const kindOf = text.slice(start, text.indexOf('\n};', start));
		expect(kindOf).toMatch(/\[6, 8\]\.includes\(expression_parenthesized\$8_expression\$kind\(value\.expression\) \?\? -1\)/);
	}, 150_000);
});
