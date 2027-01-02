import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import go from '../src/index.ts';
import type * as T from '../src/types.ts';

const open = (nodeStorage: 'object' | 'arena') => createEngine(go, { nodeStorage, verifyStructure: 'runtime' });
type Engine = Awaited<ReturnType<typeof open>>;

const givenOf = ({ build: ir, kinds: { PointerType, SliceType } }: Engine) => ({
	'*T': () => ir.pointerType('T'),
	'*T as a config of its own kind': () => ir.pointerType({ $type: PointerType, type: 'T' }),
	'*[]T': () => ir.pointerType(ir.sliceType('T')),
	'*[]T, the slice a config': () => ir.pointerType({ $type: SliceType, element: 'T' }),
	'**T': () => ir.pointerType(ir.pointerType('T')),
	'**T, the inner one a config': () => ir.pointerType({ type: { $type: PointerType, type: 'T' } }),
	'**T, the inner one a node in a config': () => ir.pointerType({ type: ir.pointerType('T') })
});

const placesOf = ({ build: ir }: Engine) => ({
	embedded: (value: unknown) => ir.fieldDeclaration.embedded({ type: value as never }),
	parameter: (value: unknown) => ir.parameterDeclaration({ type: value as never })
});

interface Places {
	embedded: T.FieldDeclarationEmbedded.LooseConfig['type'];
	parameter: T.ParameterDeclaration.LooseConfig['type'];
}

type Given = ReturnType<typeof givenOf>;
type Grid = { readonly [G in keyof Given]: { readonly [P in keyof Places]: [ReturnType<Given[G]>] extends [Places[P]] ? true : false } };

const GRID: Grid = {
	'*T': { embedded: true, parameter: true },
	'*T as a config of its own kind': { embedded: true, parameter: true },
	'*[]T': { embedded: false, parameter: true },
	'*[]T, the slice a config': { embedded: false, parameter: true },
	'**T': { embedded: false, parameter: true },
	'**T, the inner one a config': { embedded: false, parameter: true },
	'**T, the inner one a node in a config': { embedded: false, parameter: true }
};

const engines = await Promise.all((['object', 'arena'] as const).map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => open(nodeStorage)) })));

describe.each(engines)('a pointer fits a place in the types exactly where it fits when it is built ($nodeStorage storage)', ({ engine }) => {
	const given = givenOf(engine);
	const places = placesOf(engine);
	const fits = (make: () => unknown, place: (value: unknown) => unknown): boolean => {
		try {
			place(make());
			return true;
		} catch (error) {
			expect(String(error)).toMatch(/: holds .+, which this \w+ is not: its /);
			return false;
		}
	};

	it.each(Object.keys(GRID) as (keyof Given)[])('%s', (name) => {
		const built = Object.fromEntries(Object.entries(places).map(([place, put]) => [place, fits(given[name], put)]));
		expect(built).toEqual(GRID[name]);
	});
});
