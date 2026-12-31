import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { Delimiter } from '@sittir/common/utils';
import go from '../src/index.ts';

type Settings = { readonly separator?: unknown; readonly delimiter?: unknown };
type VarSpecs = { readonly $render: () => object; $update(change: (draft: { separator: unknown; delimiter: unknown }) => void): VarSpecs };

describe.each(['object', 'arena'] as const)("a checked build in %s storage holds a list's settings to what the list takes", (nodeStorage) => {
	const make = () => createEngine(go, { verifyStructure: 'runtime', nodeStorage });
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
		const takes = 'VarSpecs.separator: takes a kind id of source_file_text / semi / null, not ';
		for (const [separator, named] of [[kinds.Dash, 'dash'], [12345, 'kind id 12345']] as const) {
			expect(() => made({ separator })).toThrow(takes + named);
			expect(() => keyed({ separator })).toThrow(takes + named);
			expect(() => made({ separator: kinds.Semi }).$update((draft) => void (draft.separator = separator))).toThrow(takes + named);
		}
		expect(() => made({ separator: ';' })).toThrow('VarSpecs.separator: ');
	});

	it('refuses a delimiter the list cannot have, and names those it takes', () => {
		const { made, keyed } = open();
		const takes = 'VarSpecs.delimiter: takes Delimiter.None / Delimiter.Trailing / Delimiter.TrailingIfBroken, not ';
		for (const [delimiter, named] of [[Delimiter.Leading, 'Delimiter.Leading'], [9, '9'], ['x', "the string 'x'"]] as const) {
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
