import { describe, expect, it, vi } from 'vitest';
import { builderCountOf, counted } from '../src/engine-scope.ts';
import { listing, steps, unstepped, withModifiers } from '../src/portable/steps.ts';

describe('a structure with the modifiers of steps', () => {
	it('keeps the modifiers it states and adds the steps, each once', () => {
		expect(withModifiers({ name: 'm', $modifiers: ['override'] }, ['async', 'override'])).toEqual({ name: 'm', $modifiers: ['override', 'async'] });
		expect(withModifiers({ name: 'm' }, ['async'])).toEqual({ name: 'm', $modifiers: ['async'] });
	});

	it('leaves the given structure as it was', () => {
		const given = { name: 'm', $modifiers: ['override'] };
		withModifiers(given, ['async']);
		expect(given).toEqual({ name: 'm', $modifiers: ['override'] });
	});

	it('reads what the given structure has from its prototype, as the build does', () => {
		class Method {
			name = 'm';
			get parameters() {
				return ['a'];
			}
		}
		const given = Object.assign(new Method(), { $path: 'm.private' });
		const stepped = withModifiers(given, ['async']) as Method & { $path: string; $modifiers: readonly string[] };
		expect([stepped.name, stepped.parameters, stepped.$path, stepped.$modifiers]).toEqual(['m', ['a'], 'm.private', ['async']]);
		expect(Object.keys(stepped)).toEqual(['name', '$path', '$modifiers']);
		const frozen = Object.freeze(Object.assign(Object.create(Object.freeze({ $path: 'm.private', $modifiers: ['static'] })), { name: 'm' })) as object;
		expect(withModifiers(frozen, ['async'])).toMatchObject({ $path: 'm.private', $modifiers: ['static', 'async'], name: 'm' });
	});

	it.each([[undefined], [null], ['m'], [1.5], [true], [['a']], [{ $type: 1 }]])('is what was given, for %j, which the build itself refuses', (given) => {
		expect(withModifiers(given, ['async'])).toBe(given);
	});
});

describe('a build that lists the modifiers of steps', () => {
	it('calls the build of the path with them, and takes as many arguments', () => {
		const build = counted((input: unknown) => input, 1);
		const listed = listing(build, ['async']) as typeof build;
		expect(listed({ name: 'm' })).toEqual({ name: 'm', $modifiers: ['async'] });
		expect(builderCountOf(listed)).toEqual(builderCountOf(build));
	});

	it('is refused where the path does not take a modifier the kind has elsewhere', () => {
		expect(() => listing(() => 'built', ['override', 'static'], ['m.definite', ['static']])).toThrow('portable build: m.definite builds no modifier static');
		expect(typeof listing(() => 'built', ['override'], ['m.definite', ['static']])).toBe('function');
	});

	it('lists a modifier once that untyped code chose twice', () => {
		const listed = listing((input: unknown) => input, ['async', 'override', 'async']) as (input: unknown) => unknown;
		expect(listed({ name: 'm' })).toEqual({ name: 'm', $modifiers: ['async', 'override'] });
	});
});

describe('a value with no build of its own', () => {
	it('holds the narrower ones beneath it, whatever the steps before it listed', () => {
		const held = {};
		const listed = listing(held, ['async']);
		expect(listed).toEqual({});
		expect(listed).not.toBe(held);
	});
});

describe('values no path holds together', () => {
	const LEVELS = ['internal', 'private', 'private.protected', 'protected', 'protected.internal', 'public', 'public.internal'];
	const refused = (names: readonly string[], ...facts: readonly (readonly string[])[]) => () => unstepped('field', facts.flat().reduce((bits, name, at) => (names.includes(name) ? bits + 2 ** at : bits), 0), facts);

	it('are refused with the order that exists, where there is one', () => {
		expect(refused(['protected', 'private'], LEVELS)).toThrow('portable build: field takes protected only after private');
		expect(refused(['private', 'public'], LEVELS)).toThrow('portable build: field takes private or public, not both');
	});

	it('are refused with every value a narrower one follows', () => {
		expect(refused(['protected.internal'], LEVELS.slice(1))).toThrow('portable build: field takes internal only after protected or public');
		expect(refused(['public', 'protected.internal'], ['protected', 'protected.internal', 'public'])).toThrow('portable build: field takes internal only after protected');
	});

	it('are named by what the chain has chosen, where it had gone on to a narrower value', () => {
		expect(refused(['protected', 'protected.internal', 'private'], LEVELS)).toThrow('portable build: field takes private or protected.internal, not both');
		expect(refused(['private', 'private.protected', 'public.internal'], LEVELS)).toThrow('portable build: field takes private.protected or internal, not both');
	});

	it('are refused together, where each fact has one of them', () => {
		expect(refused(['private', 'static'], ['private', 'public'], ['static'])).toThrow('portable build: field has no form that is private and static');
	});
});

describe('the steps of a build', () => {
	it('are made when they are first read, and kept', () => {
		const make = vi.fn(() => () => 'made');
		const build = steps(() => 'own', { static: make });
		expect(make).not.toHaveBeenCalled();
		const { static: first } = build as unknown as { readonly static: () => string };
		expect(first()).toBe('made');
		expect((build as unknown as { readonly static: unknown }).static).toBe(first);
		expect(make).toHaveBeenCalledTimes(1);
	});

	it('leave a path beneath the build as it is, and are not among its keys', () => {
		const beneath = () => 'path';
		const build = steps(Object.assign(() => 'own', { static: beneath }), { static: () => () => 'step', async: () => () => 'step' });
		expect((build as unknown as { readonly static: unknown }).static).toBe(beneath);
		expect(Object.keys(build)).toEqual(['static']);
		expect(Object.hasOwn(build, 'async')).toBe(true);
	});
});
