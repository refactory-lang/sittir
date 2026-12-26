import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableOn, sharedEngine } from '@sittir/common/testing';
import python from '../src/index.ts';

describe.each(['arena', 'object'] as const)('a python name read for its text, however it is given, in %s storage', async (nodeStorage) => {
	const engine = await sharedEngine(() => createEngine(python, { api: 'strict', nodeStorage }));
	const runtime = await portableOn(engine);
	const forms = [
		['text', (text: string): unknown => text],
		['structure', (text: string): unknown => ({ $path: 'identifier', $value: text })],
		['built node', (text: string): unknown => runtime.build({ $path: 'identifier', $value: text })]
	] as const;
	const cases = [
		['declaration.member.method', 'name', { parameters: [], statements: ['pass'] }, (name: string) => `def ${name}(self):\n    pass\n`],
		['expression.member', 'property', { object: 'self' }, (name: string) => `self.${name}`]
	] as const;
	const rendered = (node: unknown): string => String(engine.render(node as never));

	describe.each(cases)('%s', (path, slot, rest, written) => {
		it.each(forms)('refuses a mangled name given as %s without privateName', (_form, given) => {
			expect(() => runtime.build({ $path: path, ...rest, [slot]: given('__a') })).toThrow(/reads as privateName/);
		});

		it.each(forms)('spells __ before a name given as %s with privateName', (_form, given) => {
			expect(rendered(runtime.build({ $path: path, $modifiers: ['privateName'], ...rest, [slot]: given('a') }))).toBe(written('__a'));
		});
	});

	it.each(forms)('a special method takes its name given as %s', (_form, given) => {
		expect(rendered(runtime.build({ $path: 'declaration.member.method.special', name: given('__eq__'), parameters: [], statements: ['pass'] }))).toContain('def __eq__(');
	});
});
