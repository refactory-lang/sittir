import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

const engines = {
	arena: await sharedEngine(() => createEngine(language, { verifyStructure: 'runtime', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { verifyStructure: 'runtime', nodeStorage: 'object' }))
};

describe.each(['arena', 'object'] as const)('a declaration with modifiers, its structure verified at run time, in %s storage', (storage) => {
	const cs = engines[storage];
	const struct = () => cs.parse('public struct F { }\n').$query().$descendants.ofType(cs.kinds.StructDeclaration).at(0)!;

	it('takes an edit of another slot', () => {
		expect(String(cs.render(struct().$with.name(cs.build.identifier('G'))))).toBe('public struct G { }');
	});

	it('takes its own modifiers back', () => {
		const node = struct();
		expect(String(cs.render(node.$with.modifiers(node.modifiers()!)))).toBe('public struct F { }');
	});

	it('refuses a list in a slot that holds one value', () => {
		const checked = cs.parse('int x = checked(y);\n').$query().$descendants.ofType(cs.kinds.CheckedExpression).at(0)!;
		expect(() => checked.$with.operator([checked.operator()] as never)).toThrow('CheckedExpression.operator: holds one value, not a list');
	});
});
