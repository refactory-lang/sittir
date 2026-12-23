import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime, scopeBuilders } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import python from '../src/index.ts';
import { portableBuild } from '../src/portable/build.ts';

type Build = (structure: object) => unknown;

describe.each(['arena', 'object'] as const)('a python name read for its text, however it is given, in %s storage', async (nodeStorage) => {
	const engine = await sharedEngine(() => createEngine(python, { api: 'strict', nodeStorage }));
	const runtime = await portableRuntime(engine);
	const generated = scopeBuilders(engine, portableBuild) as unknown as {
		readonly declaration: { readonly member: { readonly method: Build & { readonly special: Build } } };
		readonly expression: { readonly member: Build };
	};
	const interpreted: Build = (structure) => runtime.build(structure as never);
	const forms = [
		['text', (text: string): unknown => text],
		['structure', (text: string): unknown => ({ $path: 'identifier', $value: text })],
		['built node', (text: string): unknown => interpreted({ $path: 'identifier', $value: text })]
	] as const;
	const cases = [
		['declaration.member.method', 'name', generated.declaration.member.method, { statements: ['pass'] }, (name: string) => `def ${name}(self):\n    pass\n`],
		['expression.member', 'property', generated.expression.member, { object: 'self' }, (name: string) => `self.${name}`]
	] as const;
	const rendered = (node: unknown): string => String(engine.render(node as never));

	describe.each(cases)('%s', (path, slot, own, rest, written) => {
		describe.each([
			['runtime.build', interpreted],
			['the generated build', own]
		] as const)('through %s', (_, build) => {
			it.each(forms)('refuses a mangled name given as %s without privateName', (_form, given) => {
				expect(() => build({ $path: path, ...rest, [slot]: given('__a') })).toThrow(/reads as privateName/);
			});

			it.each(forms)('spells __ before a name given as %s with privateName', (_form, given) => {
				expect(rendered(build({ $path: path, $modifiers: ['privateName'], ...rest, [slot]: given('a') }))).toBe(written('__a'));
			});
		});
	});

	describe.each([
		['runtime.build', interpreted],
		['the generated build', generated.declaration.member.method.special]
	] as const)('a special method through %s', (_, build) => {
		it.each(forms)('takes its name given as %s', (_form, given) => {
			expect(rendered(build({ $path: 'declaration.member.method.special', name: given('__eq__'), statements: ['pass'] }))).toContain('def __eq__(');
		});
	});
});
