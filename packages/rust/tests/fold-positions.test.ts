import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import rust from '../src/index.ts';
import type * as T from '../src/types.ts';

const open = (nodeStorage: 'object' | 'arena') => createEngine(rust, { nodeStorage, verifyStructure: 'runtime' });
type Engine = Awaited<ReturnType<typeof open>>;

const pathsOf = ({ build: ir, kinds: { QualifiedIdentifier: $type } }: Engine) => {
	const generic = ir.genericType({ type: 'Vec', typeArguments: ir.typeArguments(ir.identifier('T')) });
	const bracketed = ir.bracketedType({ type: 'T' });
	return {
		'x::Y': () => ir.qualifiedIdentifier({ qualifier: 'x', name: 'Y' }),
		'x::super': () => ir.qualifiedIdentifier({ qualifier: 'x', name: 'super' }),
		'Vec<T>::Y': () => ir.qualifiedIdentifier({ qualifier: generic, name: 'Y' }),
		'<T>::Y': () => ir.qualifiedIdentifier({ qualifier: bracketed, name: 'Y' }),
		'<T>::super': () => ir.qualifiedIdentifier({ qualifier: bracketed, name: 'super' }),
		'node x::y, ::Y': () => ir.qualifiedIdentifier({ qualifier: ir.qualifiedIdentifier({ qualifier: 'x', name: 'y' }), name: 'Y' }),
		'config x::y, ::Y': () => ir.qualifiedIdentifier({ qualifier: { $type, qualifier: 'x', name: 'y' }, name: 'Y' }),
		'config x::super, ::Y': () => ir.qualifiedIdentifier({ qualifier: { $type, qualifier: 'x', name: 'super' }, name: 'Y' }),
		'config <Vec<T>>::I, ::Y': () => ir.qualifiedIdentifier({ qualifier: { $type, qualifier: ir.bracketedType({ type: generic }), name: 'I' }, name: 'Y' }),
		'configs four deep over x': () =>
			ir.qualifiedIdentifier({
				qualifier: { $type, qualifier: { $type, qualifier: { $type, qualifier: { $type, qualifier: 'x', name: 'a' }, name: 'b' }, name: 'c' }, name: 'd' },
				name: 'Y'
			}),
		'configs six deep over x': () =>
			ir.qualifiedIdentifier({
				qualifier: {
					$type,
					qualifier: { $type, qualifier: { $type, qualifier: { $type, qualifier: { $type, qualifier: { $type, qualifier: 'x', name: 'a' }, name: 'b' }, name: 'c' }, name: 'd' }, name: 'e' },
					name: 'f'
				},
				name: 'Y'
			}),
		'config of its own kind over Vec<T>': () => ir.qualifiedIdentifier({ $type, qualifier: generic, name: 'Y' })
	};
};

const pathsNoPathContinues = ({ build: ir, kinds: { QualifiedIdentifier: $type } }: Engine) => {
	const generic = ir.genericType({ type: 'Vec', typeArguments: ir.typeArguments(ir.identifier('T')) });
	return {
		// @ts-expect-error a path does not continue a path over a generic type
		'a node': () => ir.qualifiedIdentifier({ qualifier: ir.qualifiedIdentifier({ qualifier: generic, name: 'I' }), name: 'Y' }),
		// @ts-expect-error nor one given as a config
		'a config': () => ir.qualifiedIdentifier({ qualifier: { $type, qualifier: generic, name: 'I' }, name: 'Y' }),
		'a config over a node': () =>
			// @ts-expect-error nor a config over such a node
			ir.qualifiedIdentifier({ qualifier: { $type, qualifier: ir.qualifiedIdentifier({ qualifier: generic, name: 'I' }), name: 'J' }, name: 'Y' }),
		'configs four deep': () =>
			ir.qualifiedIdentifier({
				// @ts-expect-error nor however deep it lies
				qualifier: { $type, qualifier: { $type, qualifier: { $type, qualifier: { $type, qualifier: generic, name: 'a' }, name: 'b' }, name: 'c' }, name: 'd' },
				name: 'Y'
			}),
		'configs six deep': () =>
			ir.qualifiedIdentifier({
				// @ts-expect-error nor deeper than the types read
				qualifier: {
					$type,
					qualifier: { $type, qualifier: { $type, qualifier: { $type, qualifier: { $type, qualifier: { $type, qualifier: generic, name: 'a' }, name: 'b' }, name: 'c' }, name: 'd' }, name: 'e' },
					name: 'f'
				},
				name: 'Y'
			}),
		// @ts-expect-error nor as the argument of a use
		'a use of a config': () => ir.useDeclaration({ argument: { $type, qualifier: { $type, qualifier: generic, name: 'I' }, name: 'Y' } })
	};
};

const placesOf = ({ build: ir }: Engine) => ({
	use: (path: unknown) => ir.useDeclaration({ argument: path as never }),
	call: (path: unknown) => ir.callExpression({ function: path as never, arguments: ir.arguments() }),
	field: (path: unknown) => ir.fieldDeclaration({ name: 'a', type: path as never }),
	struct: (path: unknown) => ir.structExpression({ type: path as never, body: ir.fieldInitializerList() })
});

interface Places {
	use: T.UseDeclaration.LooseConfig['argument'];
	call: T.CallExpression.LooseConfig['function'];
	field: T.FieldDeclaration.LooseConfig['type'];
	struct: T.StructExpression.LooseConfig['type'];
}
type Paths = ReturnType<typeof pathsOf>;
type Grid = { readonly [G in keyof Paths]: { readonly [P in keyof Places]: [ReturnType<Paths[G]>] extends [Places[P]] ? true : false } };

const ANYWHERE = { use: true, call: true, field: true, struct: true } as const;
const GRID: Grid = {
	'x::Y': ANYWHERE,
	'x::super': { use: true, call: true, field: false, struct: false },
	'Vec<T>::Y': { use: false, call: false, field: true, struct: false },
	'<T>::Y': { use: true, call: true, field: true, struct: false },
	'<T>::super': { use: true, call: true, field: false, struct: false },
	'node x::y, ::Y': ANYWHERE,
	'config x::y, ::Y': ANYWHERE,
	'config x::super, ::Y': ANYWHERE,
	'config <Vec<T>>::I, ::Y': ANYWHERE,
	'configs four deep over x': ANYWHERE,
	'configs six deep over x': ANYWHERE,
	'config of its own kind over Vec<T>': { use: false, call: false, field: true, struct: false }
};

const engines = await Promise.all((['object', 'arena'] as const).map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => open(nodeStorage)) })));

describe.each(engines)('a path fits a place in the types exactly where it fits when it is built ($nodeStorage storage)', ({ engine }) => {
	const paths = pathsOf(engine);
	const places = placesOf(engine);
	const fits = (path: () => unknown, place: (value: unknown) => unknown): boolean => {
		try {
			place(path());
			return true;
		} catch (error) {
			expect(String(error)).toMatch(/: holds .+, which this \w+ is not: its /);
			return false;
		}
	};

	it.each(Object.keys(GRID) as (keyof Paths)[])('%s', (name) => {
		const built = Object.fromEntries(Object.entries(places).map(([place, put]) => [place, fits(paths[name], put)]));
		expect(built).toEqual(GRID[name]);
	});
});

describe.each(engines)('a path over a generic type is no qualifier, in the types and when it is built ($nodeStorage storage)', ({ engine }) => {
	it.each(Object.entries(pathsNoPathContinues(engine)))('%s', (_name, make) => {
		expect(make).toThrow(/holds scoped_identifier, which this qualified_identifier is not: its qualifier holds generic_type/);
	});
});
