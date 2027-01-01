import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import python from '../src/index.ts';

describe.each(['arena', 'object'] as const)('a python name read for its text, however it is given, in %s storage', async (nodeStorage) => {
	const engine = await sharedEngine(() => createEngine(python, { api: 'strict', nodeStorage }));
	const runtime = await portableOn(engine);
	const forms = [
		['text', (text: string): unknown => text],
		['structure', (text: string): unknown => ({ $path: 'identifier.simple', $value: text })],
		["structure at the family's path", (text: string): unknown => ({ $path: 'identifier', $value: text })],
		['built node', (text: string): unknown => runtime.build({ $path: 'identifier', $value: text })]
	] as const;
	const cases = [
		['declaration.member.method', 'name', { $path: 'declaration.member.method.private_name' }, /name does not read as declaration\.member\.method/, { parameters: [], statements: ['pass'] }, (name: string) => `def ${name}(self):\n    pass\n`],
		['expression.member', 'property', { $path: 'expression.member', $modifiers: ['privateName'] }, /reads as privateName/, { object: 'self' }, (name: string) => `self.${name}`]
	] as const;
	const rendered = (node: unknown): string => String(engine.render(node as never));

	describe.each(cases)('%s', (path, slot, hidden, refusal, rest, written) => {
		it.each(forms)('refuses a mangled name given as %s where nothing says it is private', (_form, given) => {
			expect(() => runtime.build({ $path: path, ...rest, [slot]: given('__a') })).toThrow(refusal);
		});

		it.each(forms)('spells __ before a private name given as %s', (_form, given) => {
			expect(rendered(runtime.build({ ...hidden, ...rest, [slot]: given('a') }))).toBe(written('__a'));
		});
	});

	it.each(forms)('a special method takes its name given as %s', (_form, given) => {
		expect(rendered(runtime.build({ $path: 'declaration.member.method.special', name: given('__eq__'), parameters: [], statements: ['pass'] }))).toContain('def __eq__(');
	});
});
