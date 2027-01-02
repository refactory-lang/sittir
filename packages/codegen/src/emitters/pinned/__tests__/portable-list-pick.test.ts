import { describe, expect, it } from 'vitest';
import type { PortableBuildArm, PortableSlotRoute } from '@semmetree/model/portable-table';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import { emitThroughPin } from './support.ts';

const PATH = 'statement.loop.counted';
const [LOOP, VARIABLE, CALL, UPDATE] = [8, 9, 6, 10];

const sole: PortableSlotRoute = { name: 'initializers', steps: [{ key: 'content' }], multiple: false, list: true, minimum: 1, seats: [{ at: [LOOP, 'content'], kinds: [VARIABLE] }] };
const listed = (key: string, kind: number, more: Partial<PortableSlotRoute> = {}): PortableSlotRoute => ({
	name: 'initializers',
	steps: [{ key, ...(more.minimum === undefined ? { optional: true } : {}) }],
	multiple: true,
	list: true,
	seats: [{ at: [LOOP, key], kinds: [kind], many: true }],
	...more
});
const arm = (builder: string, kinds: readonly number[], ...slots: readonly PortableSlotRoute[]): PortableBuildArm => ({
	kind: LOOP,
	builder,
	when: [
		{ slot: 'initializers', kinds },
		{ absent: [], required: slots.some((slot) => slot.minimum === undefined) ? [] : ['initializers'] }
	],
	slots,
	...(slots.length > 1 ? { owners: slots.map((_, i) => [i]) } : {}),
	presets: [],
	modifiers: {}
});
const ITEMS: readonly (readonly [path: string, kind: number, builder: string])[] = [
	['declaration.variable', VARIABLE, 'variable'],
	['expression.call', CALL, 'call'],
	['expression.update', UPDATE, 'update']
];
const nullary = (kind: number, builder: string) => ({ root: true as const, arms: [{ kind, builder, when: [], slots: [], presets: [], modifiers: {} }] });

const pickIn = (...arms: readonly PortableBuildArm[]): string => {
	const items = ITEMS.filter(([, kind]) => arms.some(({ slots }) => slots.some(({ seats }) => seats.some(({ kinds }) => kinds.includes(kind)))));
	const paths = items.map(([path]) => path);
	const { text, diagnostics } = emitThroughPin('src/portable/build.ts', {
		grammar: 'python',
		node: 'PythonNode',
		map: 'PythonMap',
		imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
		table: {
			builders: { declared: 'config', called: 'config', ...Object.fromEntries(items.map(([, , builder]) => [builder, 'nullary'])) },
			paths: { [PATH]: { root: true, arms: [...arms] }, ...Object.fromEntries(items.map(([path, kind, builder]) => [path, nullary(kind, builder)])) }
		},
		slots: { [PATH]: { initializers: { paths, texts: [], unmapped: [], string: false, scalars: [], optional: true, narrowed: [] } } },
		viewed: [PATH, ...paths],
		textPaths: [],
		words: {},
		wordTexts: {},
		textInputs: [],
		textValues: [],
		textKinds: [],
		modifiers: {},
		facts: {},
		holes: [],
		readsEmptyWhenAbsent: { [PATH]: ['initializers'] },
		decided: {},
		narrowings: {}
	});
	expect(diagnostics.map((found) => JSON.stringify(found)).join('\n')).toBe('');
	const start = text.indexOf('const statement_loop_counted = ');
	return text.slice(start, text.indexOf('\n};', start));
};

const EVERY = '(input.initializers ?? []).every(';
const FILLED = '(input.initializers ?? []).length > 0 &&';

describe.skipIf(!isBootstrapped(bootstrapDir()))('a path that picks its arm by what a list holds, in the generated portable build', () => {
	it('gives an empty list to the arm that may hold none', () => {
		const body = pickIn(arm('declared', [VARIABLE], sole), arm('called', [CALL], listed('calls', CALL)));
		expect(body).toContain(`${FILLED} ${EVERY}`);
	}, 150_000);

	it('leaves an empty list to the first arm, which says that it needs an item, where every arm needs one', () => {
		const body = pickIn(arm('declared', [VARIABLE], sole), arm('called', [CALL], listed('calls', CALL, { minimum: 1 })));
		expect(body).toContain(EVERY);
		expect(body).not.toContain(FILLED);
	}, 150_000);

	it('asks of an item whether it fits any of the places the arm keeps that list in', () => {
		const body = pickIn(arm('declared', [VARIABLE, UPDATE], sole, listed('updates', UPDATE)), arm('called', [CALL], listed('calls', CALL)));
		expect(body).toContain(
			`${EVERY}(item) => [${VARIABLE}, ${UPDATE}].includes(statement_loop_counted$8_initializers$kind(item) ?? -1) || [${VARIABLE}, ${UPDATE}].includes(statement_loop_counted$8_initializers$1$kind(item) ?? -1))`
		);
	}, 150_000);

	it.each([
		['an empty list', { empty: ['initializers'] }, '(input.initializers ?? []).length === 0'],
		['what an item spells', { spelled: 'initializers', value: 'i', list: true }, "spelledValueIs(input.initializers, 'i', true)"]
	] as const)('asks the last arm too where it is picked by %s, and refuses what no arm takes', (_, test, condition) => {
		const last: PortableBuildArm = { ...arm('called', [VARIABLE], listed('calls', VARIABLE)), when: [test] };
		const body = pickIn(arm('declared', [VARIABLE], sole), last);
		expect(body.slice(body.lastIndexOf('if ('))).toContain(condition);
		expect(body).toMatch(/throw noFormBuildsError\([^;]*\);?\s*$/);
	}, 150_000);
});
