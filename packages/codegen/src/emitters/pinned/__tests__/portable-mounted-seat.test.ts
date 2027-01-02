import { describe, expect, it } from 'vitest';
import type { PortableBuildArm, PortableSeat, PortableSlotRoute } from '@semmetree/model/portable-table';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import { emitThroughPin } from './support.ts';

const [AMBIENT, FORM, BLOCK, BINDING] = [8, 9, 6, 10];

const plain: PortableSeat = { at: [AMBIENT, 'content'], kinds: [BINDING] };
const mounted: PortableSeat = { at: [FORM, 'body'], kinds: [BLOCK], within: [{ builder: 'ambient.form', key: 'body', mounted: { call: 'child', key: 'content' } }] };
const bodyOf = (...seats: readonly PortableSeat[]): PortableSlotRoute => ({ name: 'body', steps: [{ key: 'content' }], multiple: false, list: false, seats });
const nullary = (kind: number, builder: string) => ({ root: true as const, arms: [{ kind, builder, when: [], slots: [], presets: [], modifiers: {} }] });

const emitted = (arm: Partial<PortableBuildArm>) =>
	emitThroughPin('src/portable/build.ts', {
		grammar: 'python',
		node: 'PythonNode',
		map: 'PythonMap',
		imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
		table: {
			builders: { ambient: 'direct', 'ambient.form': 'forwarded', binding: 'nullary', block: 'nullary' },
			paths: {
				'declaration.ambient': { root: true, arms: [{ kind: AMBIENT, builder: 'ambient', when: [{ absent: [], required: ['body'] }], slots: [], presets: [], modifiers: {}, ...arm }] },
				'declaration.variable': nullary(BINDING, 'binding'),
				'statement.block': nullary(BLOCK, 'block')
			}
		},
		slots: { 'declaration.ambient': { body: { paths: ['declaration.variable', 'statement.block'], texts: [], unmapped: [], string: false, scalars: [], optional: false, narrowed: [] } } },
		viewed: ['declaration.ambient', 'declaration.variable', 'statement.block'],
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

describe.skipIf(!isBootstrapped(bootstrapDir()))("a slot with a seat inside a form its holder mounts, in the generated portable build", () => {
	it('builds each value through one call: the holder for a plain seat, the mount for the seat inside the form', () => {
		const { text, diagnostics } = emitted({ slots: [bodyOf(plain, mounted)] });
		expect(diagnostics).toEqual([]);
		expect(text).toContain('return b.ambient(declaration_variable$10(value));');
		expect(text).toContain('return b.ambient.form(statement_block$6(value));');
		expect(text).toContain('return declaration_ambient$8_body(input.body);');
	}, 150_000);

	it('builds each of two forms through its own holder, picked by where the value sits', () => {
		const { text, diagnostics } = emitted({ slots: [bodyOf(plain), bodyOf(mounted)], owners: [[0], [1]] });
		expect(diagnostics).toEqual([]);
		expect(text).toContain("sitsIn(input.body, ['declaration.variable'], [10]))))) return b.ambient(declaration_ambient$8_body(input.body));");
		expect(text).toContain("sitsIn(input.body, ['statement.block'], [6]))))) return b.ambient.form(declaration_ambient$8_body$1(input.body));");
	}, 150_000);
});

describe.skipIf(!isBootstrapped(bootstrapDir()))('a slot that holds the values after a first one its arm states, in the generated portable build', () => {
	const after = (arity: Pick<PortableSlotRoute, 'multiple' | 'list'>) =>
		emitted({
			slots: [{ name: 'body', steps: [{ key: 'content', anchor: 'rest' }], seats: [{ ...plain, kinds: [BINDING, BLOCK] }], ...arity }],
			presets: [{ steps: [{ key: 'content' }], text: 'self' }]
		});

	it.each([
		['a list', { multiple: false, list: true }],
		['one value or a list, over a slot that holds many', { multiple: true }]
	] satisfies [string, Pick<PortableSlotRoute, 'multiple' | 'list'>][])('writes each value after it, for %s', (_, arity) => {
		const { text, diagnostics } = after(arity);
		expect(diagnostics).toEqual([]);
		expect(text).toMatch(/'self',\s*\.\.\./);
		expect(text).not.toContain('unlisted(');
	}, 150_000);

	it('writes the one value after it, for a single one', () => {
		const { text, diagnostics } = after({ multiple: false, list: false });
		expect(diagnostics).toEqual([]);
		expect(text).toContain('unlisted(');
	}, 150_000);
});
