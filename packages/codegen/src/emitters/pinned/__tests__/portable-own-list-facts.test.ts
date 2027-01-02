import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PortableBuildArm, PortableSlotRoute } from '@semmetree/model/portable-table';
import { slotClaimsOf } from '@semmetree/model/portable-unread';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import { REPO_ROOT } from '../../../grammars.ts';
import type { EmitInputs } from '../../inputs/index.ts';
import type { ProjectionEmitInput } from '../../inputs/portable-project.ts';
import { emitThroughPin, projectThroughPin, readArm } from './support.ts';

const [FILE, METHOD, DECORATOR, WORD] = [7, 8, 9, 1];
const PATH = 'declaration.method';

const attributes: PortableSlotRoute = { name: 'attributes', steps: [{ key: 'attributes', optional: true }], multiple: true, list: true, seats: [{ at: [METHOD, 'attributes'], kinds: [DECORATOR], many: true }] };
const path: PortableSlotRoute = { name: 'path', steps: [{ key: 'path' }], multiple: false, list: false, seats: [{ at: [DECORATOR, 'path'], kinds: [WORD], leaf: 'word' }] };
const spelling = (text: string) => ({ item: { $path: 'attribute', path: text }, text: [text] });
const method: PortableBuildArm = {
	kind: METHOD,
	builder: 'method',
	when: [],
	slots: [attributes],
	presets: [],
	modifiers: {},
	facts: [
		{ name: 'static', slot: 'attributes', spellings: [spelling('static')] },
		{ name: 'override', modifier: 'override', slot: 'attributes', spellings: [spelling('override'), spelling('typing_override')] }
	]
};
const decorator: PortableBuildArm = { kind: DECORATOR, builder: 'decorator', when: [], slots: [path], presets: [], modifiers: {} };
const held = (paths: readonly string[], more: object = {}) => ({ paths: [...paths], texts: [], unmapped: [], string: false, scalars: [], optional: true, narrowed: [], ...more });

const buildInput: EmitInputs['src/portable/build.ts'] = {
	grammar: 'python',
	node: 'PythonNode',
	map: 'PythonMap',
	imports: { vocabulary: '@semmetree/types/vocabulary', builders: './builders.ts', map: './map.ts', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: './types.ts', internal: './internal.ts', surface: '@semmetree/types', words: './words.ts' },
	table: { builders: { method: 'config', decorator: 'config' }, paths: { [PATH]: { root: true, modifiers: ['override'], arms: [method] }, attribute: { root: true, arms: [decorator] } } },
	slots: { [PATH]: { attributes: held(['attribute']) }, attribute: { path: held([], { string: true, optional: false }) } },
	viewed: [PATH, 'attribute'],
	textPaths: [],
	textInputs: [],
	textValues: [],
	textKinds: [],
	modifiers: { [PATH]: ['override'] },
	facts: {},
	holes: [],
	decided: {},
	narrowings: {}
};

const said = (name: string, text: string, states: { readonly path: string } | { readonly modifier: string }): ProjectionEmitInput['arms'][number]['facts'][number] => ({
	name,
	...states,
	slot: 'attributes',
	items: { slots: { [METHOD]: 0 } },
	test: { op: 'eq', text, slots: { [DECORATOR]: 0 } },
	spelled: { slots: { [DECORATOR]: 0 } }
});
const readInput = (readable: readonly string[]): Parameters<typeof projectThroughPin>[0] => ({
	root: FILE,
	arms: [
		readArm(FILE, [{ name: 'members', steps: [{ key: 'members' }], multiple: true, list: true, seats: [{ at: [FILE, 'members'], kinds: [METHOD], many: true }] }]),
		{ ...readArm(METHOD, [attributes]), path: PATH, readable: [...readable], facts: [said('static', 'static', { path: PATH }), said('override', 'override', { modifier: 'override' })] },
		{ ...readArm(DECORATOR, [path]), path: 'attribute' }
	],
	querySlots: { [FILE]: [['members', 0, undefined, '_members']], [METHOD]: [['attributes', 0, undefined, '_attributes']], [DECORATOR]: [['path', 0, undefined, '_path']] },
	slots: { [FILE]: { members: { number: 0, kinds: [METHOD] } }, [METHOD]: { attributes: { number: 0, kinds: [DECORATOR] } }, [DECORATOR]: { path: { number: 0, kinds: [WORD] } } },
	entries: Object.fromEntries(Object.entries({ [FILE]: 'file', [METHOD]: PATH, [DECORATOR]: 'attribute' }).map(([kind, read]) => [kind, slotClaimsOf([{ path: read, within: [], test: [] }])])),
	imports: { values: '@semmetree/common/portable/utils', paths: './paths.ts' }
});

const annotations: PortableSlotRoute = { ...attributes, name: 'annotations', steps: [{ key: 'annotations', optional: true }], seats: [{ at: [METHOD, 'annotations'], kinds: [DECORATOR], many: true }] };
const inTwoLists = (): Parameters<typeof projectThroughPin>[0] => {
	const input = readInput(['override']);
	const { path: text, name } = { path: 0, name: 2 };
	return {
		...input,
		arms: input.arms.map((arm) =>
			arm.kind !== METHOD
				? arm
				: {
						...arm,
						arm: { ...arm.arm, slots: [attributes, annotations] },
						facts: [
							said('static', 'static', { path: PATH }),
							{ ...said('override', 'override', { modifier: 'override' }), slot: 'annotations', items: { slots: { [METHOD]: 1 } }, test: { op: 'eq', text: 'override', slots: { [DECORATOR]: text } }, own: { op: 'eq', text: 'f', slots: { [METHOD]: name } } }
						]
					}
		),
		querySlots: { ...input.querySlots, [METHOD]: [['attributes', 0, undefined, '_attributes'], ['annotations', 1, undefined, '_annotations'], ['name', 2, undefined, '_name']] },
		slots: { ...input.slots, [METHOD]: { attributes: { number: 0, kinds: [DECORATOR] }, annotations: { number: 1, kinds: [DECORATOR] }, name: { number: 2, kinds: [WORD] } } }
	};
};

type Method = { readonly $path?: string; readonly $modifiers?: readonly string[]; readonly $at?: object; readonly attributes?: readonly object[]; readonly annotations?: readonly object[] };
type Written = { readonly attributes: readonly { readonly path: string }[] };

describe.skipIf(!isBootstrapped(bootstrapDir()))("what an item of a node's own list states, in the generated reader and build", () => {
	let dir: string;
	const emitted = new Map<string, Readonly<Record<string, unknown>>>();
	const load = async (name: string, { text, diagnostics }: ReturnType<typeof emitThroughPin>): Promise<void> => {
		expect(diagnostics).toEqual([]);
		writeFileSync(join(dir, `${name}.ts`), text);
		emitted.set(name, (await import(join(dir, `${name}.ts`))) as Readonly<Record<string, unknown>>);
	};
	beforeAll(async () => {
		const cache = join(REPO_ROOT, 'packages/codegen/node_modules/.cache');
		mkdirSync(cache, { recursive: true });
		dir = mkdtempSync(join(cache, 'own-list-facts-'));
		writeFileSync(join(dir, 'builders.ts'), 'export const ir = { method: (held: object) => held, decorator: (held: object) => held, word: (text: string) => text };\n');
		writeFileSync(join(dir, 'paths.ts'), 'export const fixedText = () => undefined;\nexport const pathOf = () => undefined;\n');
		await load('build', emitThroughPin('src/portable/build.ts', buildInput));
		await load('reader', projectThroughPin(readInput(['override'])));
		await load('unlisted', projectThroughPin(readInput([])));
		await load('apart', projectThroughPin(inTwoLists()));
	}, 300_000);
	afterAll(() => rmSync(dir, { recursive: true, force: true }));

	const nodes = (decorators: readonly string[]) => decorators.map((text) => ({ $type: DECORATOR, path: () => text }));
	const readMethod = (module: string, slots: object): Method => {
		const file = { $type: FILE, members: () => [{ $type: METHOD, ...slots }] };
		return (emitted.get(module)!.project as (node: object) => { readonly members: readonly Method[] })(file).members[0]!;
	};
	const read = (module: 'reader' | 'unlisted', ...decorators: readonly string[]): Method => readMethod(module, { attributes: () => nodes(decorators) });
	const build = (method: Method): readonly string[] =>
		(emitted.get('build')!.portableBuild as { readonly declaration: { method(input: Method): Written } }).declaration.method(method).attributes.map(({ path: text }) => text);
	const attribute = (text: string) => ({ $path: 'attribute', path: text });

	it('leaves an item that states nothing in its slot, between two that do, and builds each back in its place', () => {
		const method = read('reader', 'override', 'other', 'static');
		expect(method).toEqual({ $path: PATH, $modifiers: ['override'], $at: { override: { index: 0, spelling: 'override' }, static: { index: 2, spelling: 'static' } }, attributes: [attribute('other')] });
		expect(build(method)).toEqual(['override', 'other', 'static']);
	});

	it('takes one item for a fact, and leaves a second of the same text in the slot', () => {
		const method = read('reader', 'static', 'static');
		expect(method).toMatchObject({ $at: { static: { index: 0 } }, attributes: [attribute('static')] });
		expect(build(method)).toEqual(['static', 'static']);
	});

	it('leaves the item of a modifier the path does not list in the slot', () => {
		const method = read('unlisted', 'override', 'static');
		expect(method).toMatchObject({ $at: { static: { index: 1 } }, attributes: [attribute('override')] });
		expect(method).not.toHaveProperty('$modifiers');
	});

	it('counts places in each list apart, and states a modifier only where its claim holds on the node too', () => {
		const method = (name: string) => readMethod('apart', { attributes: () => nodes(['static']), annotations: () => nodes(['override']), name: () => name });
		expect(method('f')).toMatchObject({ $modifiers: ['override'], $at: { static: { index: 0 }, override: { index: 0 } }, attributes: [], annotations: [] });
		expect(method('g')).toMatchObject({ $at: { static: { index: 0 } }, attributes: [], annotations: [attribute('override')] });
		expect(method('g')).not.toHaveProperty('$modifiers');
	});

	it('writes the items of its path and modifiers in front of the given ones where no place is stated', () => {
		expect(build({ attributes: [attribute('other')] })).toEqual(['static', 'other']);
		expect(build({ $modifiers: ['override'], attributes: [attribute('other')] })).toEqual(['static', 'override', 'other']);
		expect(build({})).toEqual(['static']);
	});

	it('spells a modifier as its place says, and refuses a place for one that is not set', () => {
		expect(build({ $modifiers: ['override'], $at: { override: { index: 1, spelling: 'typing_override' }, static: { index: 0 } }, attributes: [attribute('other')] })).toEqual(['static', 'typing_override', 'other']);
		expect(() => build({ $at: { override: { index: 0 } } })).toThrow('override');
	});
});
