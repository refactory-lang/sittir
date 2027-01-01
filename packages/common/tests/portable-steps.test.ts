import { describe, expect, it, vi } from 'vitest';
import { builderCountOf, counted } from '../src/engine-scope.ts';
import { listing, steps, withModifiers } from '../src/portable/steps.ts';

describe('a structure with the modifiers of steps', () => {
	it('keeps the modifiers it states and adds the steps, each once', () => {
		expect(withModifiers({ name: 'm', $modifiers: ['override'] }, ['async', 'override'])).toEqual({ name: 'm', $modifiers: ['override', 'async'] });
		expect(withModifiers({ name: 'm' }, ['async'])).toEqual({ name: 'm', $modifiers: ['async'] });
	});

	it('is one of the value, where the build is given only that, and one of the modifiers, where it is given nothing', () => {
		expect(withModifiers(1.5, ['imaginary'])).toEqual({ $value: 1.5, $modifiers: ['imaginary'] });
		expect(withModifiers(undefined, ['terminated'])).toEqual({ $modifiers: ['terminated'] });
	});

	it('leaves the given structure as it was', () => {
		const given = { name: 'm', $modifiers: ['override'] };
		withModifiers(given, ['async']);
		expect(given).toEqual({ name: 'm', $modifiers: ['override'] });
	});

	it.each([[null], [['a']], [{ $type: 1 }]])('is what was given, for %j, which the build itself refuses', (given) => {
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

	it('lists a modifier once that untyped code chose twice', () => {
		const listed = listing((input: unknown) => input, ['async', 'override', 'async']) as (input: unknown) => unknown;
		expect(listed({ name: 'm' })).toEqual({ name: 'm', $modifiers: ['async', 'override'] });
		expect(listed(1.5)).toEqual({ $value: 1.5, $modifiers: ['async', 'override'] });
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
