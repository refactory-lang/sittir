import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import typescript from '../src/index.ts';

type Builder = ((...args: unknown[]) => object) & Record<string, (...args: unknown[]) => object>;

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

describe.each(engines)('the bodies in braces take their members ($nodeStorage storage, $verifyStructure)', ({ loose, strict, verifyStructure }) => {
	const { build } = loose;
	const untyped = build as unknown as Record<string, Builder>;
	const member = (name: string) => build.propertySignature({ name });

	describe.each(BODIES)('%s', (kind) => {
		const body = untyped[kind]!;
		const strictBody = strict.build[kind] as unknown as Builder;
		const forms = [
			['bare', body, '{', '}', '{}'],
			['curly', body.curly!, '{', '}', '{}'],
			['flow', body.flow!, '{|', '|}', '{| |}']
		] as const;

		it.each(forms)('%s takes the members one by one, as an array, as the built content, or none', (_, form, open, close, empty) => {
			const two = `${open} a; b; ${close}`;
			expect(text(form(member('a'), member('b')))).toBe(two);
			expect(text(form([member('a'), member('b')]))).toBe(two);
			expect(text(form(membersOf(body(member('a'), member('b')))))).toBe(two);
			expect(text(form(member('a')))).toBe(`${open} a; ${close}`);
			expect(text(form())).toBe(empty);
			expect(text(form({}))).toBe(empty);
		});

		it.each(forms)('%s still takes the config where the builders take loose input', (_, form, open, close) => {
			expect(text(form({ members: [member('a')] }))).toBe(`${open} a; ${close}`);
		});

		it('takes the full config, with the fields the default sets, on the bare builder', () => {
			expect(text(body({ members: [member('a')], opening: '{|', closing: '|}' }))).toBe('{| a; |}');
			expect(text(body({ opening: '{|', closing: '|}' }))).toBe('{| |}');
		});

		it('takes the members on the strict surface', () => {
			const a = strict.build.propertySignature({ name: strict.build.identifier('a') });
			expect(text(strictBody(a))).toBe('{ a; }');
			expect(text(strictBody.flow!(a))).toBe('{| a; |}');
			expect(text(strictBody(membersOf(strictBody(a))))).toBe('{ a; }');
		});

		it.runIf(verifyStructure === 'runtime')('refuses a config that gives a field the form sets', () => {
			expect(() => untyped[kind]!.flow!({ members: [], opening: '{', closing: '}' })).toThrow(/undeclared config key 'opening'/);
		});
	});

	it('takes loose input in a form that leaves two slots', () => {
		expect(text(build.memberExpression.optional({ object: 'a', property: 'b' }))).toBe('a?.b');
		expect(text(build.memberExpression.dot({ object: 'a', property: 'b' }))).toBe('a.b');
	});
});
