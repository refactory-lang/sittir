import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { Delimiter } from '@semmetree/common/utils';
import go from '../src/index.ts';

type Settings = { readonly separator?: unknown; readonly delimiter?: unknown };
type VarSpecs = { readonly $render: () => object; $update(change: (draft: { separator: unknown; delimiter: unknown }) => void): VarSpecs };

describe.each([
	{ nodeStorage: 'object' },
	{ nodeStorage: 'arena' },
	{ nodeStorage: 'object', verifyStructure: 'runtime' },
	{ nodeStorage: 'arena', verifyStructure: 'runtime' }
] as const)("a list takes only its own settings (%o)", (options) => {
	const make = () => createEngine(go, options);
	let engine: Awaited<ReturnType<typeof make>>;
	beforeAll(async () => void (engine = await make()));
	afterAll(() => engine.dispose());
	const open = () => {
		const { build } = engine;
		const items = [build.varSpec({ names: ['a'], type: 'E' }), build.varSpec({ names: ['b'], type: 'E' })] as const;
		const varSpecs = build.varSpecs as unknown as (...args: readonly unknown[]) => VarSpecs;
		return { kinds: engine.kinds, items, made: (settings: Settings) => varSpecs(settings, items), keyed: (settings: Settings) => varSpecs({ items, ...settings }) };
	};

	it('refuses a separator the list cannot have, and names those it takes', () => {
		const { kinds, made, keyed } = open();
		const takes = 'VarSpecs.separator: takes one of kinds.SourceFileText, kinds.Semi, kinds.Null, not ';
		for (const [separator, named] of [[kinds.Dash, `${kinds.Dash} (dash)`], [12345, '12345']] as const) {
			expect(() => made({ separator })).toThrow(takes + named);
			expect(() => keyed({ separator })).toThrow(takes + named);
			expect(() => made({ separator: kinds.Semi }).$update((draft) => void (draft.separator = separator))).toThrow(takes + named);
		}
		expect(() => made({ separator: ';' })).toThrow('VarSpecs.separator: ');
	});

	it('refuses a delimiter the list cannot have, and names those it takes', () => {
		const { made, keyed } = open();
		const takes = 'VarSpecs.delimiter: takes one of Delimiter.None, Delimiter.Trailing, Delimiter.TrailingIfBroken, not ';
		for (const [delimiter, named] of [[Delimiter.Leading, '1'], [9, '9'], ['x', 'x']] as const) {
			expect(() => made({ delimiter })).toThrow(takes + named);
			expect(() => keyed({ delimiter })).toThrow(takes + named);
			expect(() => made({}).$update((draft) => void (draft.delimiter = delimiter))).toThrow(typeof delimiter === 'string' ? 'var_specs.delimiter takes ' : takes + named);
		}
	});

	it('takes every setting the list can have, and none', () => {
		const { kinds, made } = open();
		expect(String(made({ separator: kinds.Semi }).$render())).toBe('a E; b E');
		expect(String(made({ separator: kinds.Semi, delimiter: Delimiter.Trailing }).$render())).toBe('a E; b E;');
		expect(() => made({ delimiter: Delimiter.None })).not.toThrow();
		expect(() => made({})).not.toThrow();
	});
});
