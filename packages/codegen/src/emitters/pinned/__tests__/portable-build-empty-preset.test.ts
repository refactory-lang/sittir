import { describe, expect, it } from 'vitest';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import type { EmitInputs } from '../../inputs/index.ts';
import { emitThroughPin } from './support.ts';

type BuildInput = EmitInputs['src/portable/build.ts'];

const inputWith = (path: string, builders: BuildInput['table']['builders'], arm: BuildInput['table']['paths'][string]['arms'][number], slots: BuildInput['slots'] = {}): BuildInput => ({
	grammar: 'typescript',
	node: 'TypescriptNode',
	map: 'TypescriptMap',
	imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
	table: { builders, paths: { [path]: { root: true, arms: [arm] } } },
	slots,
	viewed: [],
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

describe.skipIf(!isBootstrapped(bootstrapDir()))('a path that presets a node with no slots of its own given', () => {
	it.each(['direct', 'config', 'nullary'] as const)("calls the node's %s builder with nothing", (shape) => {
		const { text, diagnostics } = emitThroughPin(
			'src/portable/build.ts',
			inputWith('type.mapped.readonly', { mappedType: 'config', mappedTypeReadonlyToken: shape }, {
				kind: 395,
				builder: 'mappedType',
				when: [],
				slots: [],
				presets: [{ steps: [{ key: 'readonlyToken', optional: true }], builder: 'mappedTypeReadonlyToken' }],
				modifiers: {}
			})
		);
		expect(diagnostics).toEqual([]);
		expect(text).toContain(`readonlyToken: b.mappedTypeReadonlyToken(${shape === 'config' ? '{}' : ''})`);
	}, 150_000);

	it('builds one node from the preset and a slot of the arm that fills it', () => {
		const { text, diagnostics } = emitThroughPin(
			'src/portable/build.ts',
			inputWith('expression.call.member', { callExpression: 'config', memberExpression: 'config' }, {
				kind: 330,
				builder: 'callExpression',
				when: [],
				slots: [{ name: 'object', steps: [{ key: 'callee', builder: 'memberExpression' }, { key: 'object' }], multiple: false, list: false, seats: [{ at: [366, 'object'], kinds: [1] }] }],
				presets: [{ steps: [{ key: 'callee' }], builder: 'memberExpression' }],
				modifiers: {}
			}, { 'expression.call.member': { object: { paths: [], texts: [], unmapped: [], string: true, scalars: [], optional: false, narrowed: [] } } })
		);
		expect(diagnostics).toEqual([]);
		expect(text).toContain('return b.callExpression({ callee: b.memberExpression({ object: expression_call_member$330_object(input.object) }) });');
	}, 150_000);
});
