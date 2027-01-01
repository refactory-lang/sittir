import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import typescript from '../src/index.ts';

type Builder = (...args: unknown[]) => object;

const engines = await Promise.all(
	(['object', 'arena'] as const).flatMap((nodeStorage) =>
		(['compileTimeOnly', 'runtime'] as const).map(async (verifyStructure) => ({
			nodeStorage,
			verifyStructure,
			loose: await sharedEngine(() => createEngine(typescript, { nodeStorage, verifyStructure })),
			strict: await sharedEngine(() => createEngine(typescript, { nodeStorage, verifyStructure, api: 'strict' }))
		}))
	)
);

const text = (node: object): string => String(node).replace(/\s+/g, ' ').trim();
const membersOf = (body: object): unknown => (body as { members(): unknown }).members();
const BODIES = ['objectType', 'interfaceBody'] as const;

describe.each(engines)('the bodies in braces take their members ($nodeStorage storage, $verifyStructure)', ({ loose, strict }) => {
	const { build } = loose;
	const untyped = build as unknown as Record<string, Builder>;
	const member = (name: string) => build.propertySignature({ name });

	describe.each(BODIES)('%s', (kind) => {
		const body = untyped[kind]!;
		const strictBody = strict.build[kind] as unknown as Builder;

		it('takes the members one by one, as an array, as the built content, or none', () => {
			expect(text(body(member('a'), member('b')))).toBe('{ a; b; }');
			expect(text(body([member('a'), member('b')]))).toBe('{ a; b; }');
			expect(text(body(membersOf(body(member('a'), member('b')))))).toBe('{ a; b; }');
			expect(text(body(member('a')))).toBe('{ a; }');
			expect(text(body())).toBe('{}');
			expect(text(body({}))).toBe('{}');
		});

		it('still takes the config where the builders take loose input', () => {
			expect(text(body({ members: [member('a')] }))).toBe('{ a; }');
		});

		it('takes the members on the strict surface', () => {
			const a = strict.build.propertySignature({ name: strict.build.identifier('a') });
			expect(text(strictBody(a))).toBe('{ a; }');
			expect(text(strictBody(membersOf(strictBody(a))))).toBe('{ a; }');
		});
	});

	it('takes loose input in a form that leaves two slots', () => {
		expect(text(build.memberExpression.optional({ object: 'a', property: 'b' }))).toBe('a?.b');
		expect(text(build.memberExpression.dot({ object: 'a', property: 'b' }))).toBe('a.b');
	});
});
