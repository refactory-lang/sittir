import { describe, expect, it } from 'vitest';
import type { PortableBuildTable } from '@sittir/types';
import { portableBuilder } from '../src/portable/build.ts';

const [FILE, AMBIENT, GLOBAL, BINDING] = [1, 2, 3, 4] as const;
const KINDS: Readonly<Record<number, string>> = { [FILE]: 'file', [AMBIENT]: 'ambient', [GLOBAL]: 'ambient_global', [BINDING]: 'binding' };

const ambient = { builder: 'ambient', key: 'content', sets: { kind: AMBIENT, modifiers: ['ambient'] } } as const;
const table: PortableBuildTable = {
	builders: { file: 'spread', ambient: 'direct', 'ambient.global': 'nullary', binding: 'nullary' },
	paths: {
		file: {
			root: true,
			arms: [
				{
					kind: FILE,
					builder: 'file',
					when: [],
					slots: [
						{
							name: 'statements',
							steps: [{ key: 'statements' }],
							multiple: true,
							list: true,
							seats: [
								{ at: [FILE, 'statements'], kinds: [BINDING], many: true },
								{ at: [AMBIENT, 'content'], kinds: [BINDING, GLOBAL], within: [ambient] }
							]
						}
					],
					presets: [],
					modifiers: {}
				}
			]
		},
		'declaration.module.global': { root: true, arms: [{ kind: GLOBAL, builder: 'ambient.global', mounted: { call: 'child', key: 'content', holder: AMBIENT }, when: [], slots: [], presets: [], modifiers: {} }] },
		'declaration.variable': { root: true, arms: [{ kind: BINDING, builder: 'binding', when: [], slots: [], presets: [], modifiers: {} }] }
	}
};
const builders = {
	file: (...statements: readonly unknown[]) => ({ $type: FILE, statements }),
	ambient: Object.assign((content: unknown) => ({ $type: AMBIENT, content }), { global: () => ({ $type: AMBIENT, content: { $type: GLOBAL } }) }),
	binding: () => ({ $type: BINDING })
};
const build = portableBuilder({ language: 'g', table, builders, kindName: (kind) => KINDS[kind], readsAs: () => true });

const global = { $path: 'declaration.module.global' };
const GLOBAL_NODE = { $type: AMBIENT, content: { $type: GLOBAL } };

describe('a form built through the container that sets its modifier', () => {
	it('is built once, on its own and in a list', () => {
		const stated = { ...global, $modifiers: ['ambient'] };
		expect(build(stated)).toEqual(GLOBAL_NODE);
		expect(build({ $path: 'file', statements: [stated] })).toEqual({ $type: FILE, statements: [GLOBAL_NODE] });
	});

	it('is refused without the modifier, naming it, on its own and in a list', () => {
		const needsAmbient = /declaration\.module\.global needs ambient in its \$modifiers/;
		expect(() => build(global)).toThrow(needsAmbient);
		expect(() => build({ $path: 'file', statements: [global] })).toThrow(needsAmbient);
	});

	it('leaves a form that also builds outside the container as it was', () => {
		expect(build({ $path: 'declaration.variable' })).toEqual({ $type: BINDING });
		expect(build({ $path: 'declaration.variable', $modifiers: ['ambient'] })).toEqual({ $type: AMBIENT, content: { $type: BINDING } });
		expect(build({ $path: 'file', statements: [{ $path: 'declaration.variable' }] })).toEqual({ $type: FILE, statements: [{ $type: BINDING }] });
	});
});
