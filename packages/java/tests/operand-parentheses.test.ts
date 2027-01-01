import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

type Build = (config: Record<string, unknown>) => { $render(): string };
type Read = Record<string, () => unknown>;

const engines = {
	arena: await sharedEngine(() => createEngine(language, { nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { nodeStorage: 'object' }))
};

const LOOSER = [
	'a ? b : c',
	'a = b',
	'a instanceof T',
	'a || b',
	'a && b',
	'a | b',
	'a == b',
	'a < b',
	'a << b',
	'a + b',
	'a * b'
];
const FITS = ['a', '1', '(a)', 'a.b', 'a[b]', 'f(a)', 'new T(a)'];
const FITS_A_POSTFIX = [...FITS, 'a++'];
const FITS_A_CAST = [...FITS_A_POSTFIX, '!a', '~a', '(U) a', 'switch (a) { default -> b; }', 'v -> b'];

describe.each(Object.entries(engines))('an operand reads back as it was built, in %s storage', (_, engine) => {
	const reads = (text: string, kind: number): readonly Read[] => {
		const root = engine.parse(`class C { void m() { q = ${text}; } }`);
		expect(root.$errors).toHaveLength(0);
		return [...root.$query().$descendants.ofType(kind as never)] as unknown as Read[];
	};
	const operand = (text: string): unknown => reads(text, engine.kinds.AssignmentExpression)[0]!.right!();
	const textOf = (node: unknown): string => String(engine.render(node as never)).replace(/\s+/g, '');
	const spaceless = (text: string): string => text.replace(/\s+/g, '');

	const slots = {
		cast: {
			fits: FITS_A_CAST,
			kind: engine.kinds.CastExpression,
			slot: 'expression',
			build: (expression: unknown) => (engine.build.castExpression as unknown as Build)({ type: 'T', expression }),
			text: (value: string) => `(T) ${value}`
		},
		'cast to several types': {
			fits: FITS_A_CAST,
			kind: engine.kinds.CastExpression,
			slot: 'expression',
			build: (expression: unknown) => (engine.build.castExpression as unknown as Build)({ type: engine.build.intersectionType('A', 'B'), expression }),
			text: (value: string) => `(A & B) ${value}`
		},
		postfix: {
			fits: FITS_A_POSTFIX,
			kind: engine.kinds.UpdateExpressionPostfix,
			slot: 'argument',
			build: (argument: unknown) => (engine.build.updateExpression.postfix as unknown as Build)({ argument, operator: '++' }),
			text: (value: string) => `${value}++`
		}
	};

	describe.each(Object.entries(slots))('%s', (_name, { fits, kind, slot, build, text }) => {
		it.each([...fits.map((value) => [value, value]), ...LOOSER.map((value) => [value, `(${value})`])])(
			'takes %s as %s',
			(value, written) => {
				const built = textOf(build(operand(value!)));
				expect(built).toBe(spaceless(text(written!)));
				const [read] = reads(text(written!), kind);
				expect(textOf(read)).toBe(built);
				expect(textOf(read![slot]!())).toBe(spaceless(written!));
			}
		);
	});

	it('takes a signed operand after a primitive type', () => {
		const built = (engine.build.castExpression as unknown as Build)({
			type: engine.kinds.IntKeyword,
			expression: operand('-a')
		});
		expect(textOf(built)).toBe('(int)-a');
		expect(textOf(reads('(int) -a', engine.kinds.CastExpression)[0]!.expression!())).toBe('-a');
	});
});
