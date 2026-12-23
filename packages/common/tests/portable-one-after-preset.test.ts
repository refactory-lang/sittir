import { describe, expect, it } from 'vitest';
import type { PortableBuildTable } from '@sittir/types';
import { portableBuilder } from '../src/portable/build.ts';

const METHOD = 1;
const IDENTIFIER = 2;
const steps = [{ key: 'parameters', builder: 'parameters' }, { key: 'elements', builder: 'parametersElements' }, { key: 'items' }];
const table: PortableBuildTable = {
	builders: { method: 'config', parameters: 'forwarded', parametersElements: 'elements', identifier: 'text' },
	paths: {
		'declaration.setter': {
			root: true,
			arms: [
				{
					kind: METHOD,
					builder: 'method',
					when: [],
					presets: [{ steps, text: 'self', builder: 'identifier' }],
					slots: [{ name: 'parameter', steps: [steps[0]!, steps[1]!, { key: 'items', anchor: 'rest' }], multiple: false, seats: [{ at: [3, 'items'], kinds: [IDENTIFIER], leaf: 'identifier' }] }],
					modifiers: {}
				}
			]
		},
		identifier: { root: true, arms: [{ kind: IDENTIFIER, builder: 'identifier', when: [], slots: [], presets: [], modifiers: {} }] }
	}
};
const built = portableBuilder({
	language: 'g',
	table,
	builders: new Proxy({}, { get: (_, builder) => (...input: unknown[]) => ({ [builder as string]: input }) }),
	kindName: () => undefined,
	readsAs: () => false
});

describe('a slot that holds the one item after a preset first item', () => {
	it('builds behind the preset, in one list', () => {
		expect(built({ $path: 'declaration.setter', parameter: 'v' })).toEqual({ method: [{ parameters: { parameters: [{ parametersElements: [{ identifier: ['self'] }, { identifier: ['v'] }] }] } }] });
	});
});
