import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import go from '../src/index.ts';

const engine = await sharedEngine(() => createEngine(go, { api: 'strict' }));
const runtime = await portableOn(engine);
const kinds = engine.kinds as unknown as Record<string, number>;

const arms: readonly (readonly [string, number | bigint, string])[] = [
	['literal.number.integer', 0, 'IntLiteralDecimal'],
	['literal.number.integer', 0n, 'IntLiteralDecimal']
];

describe('a Go numeric literal arm', () => {
	it.each(arms)('%s with $value %s builds %s', (path, value, kind) => {
		expect(runtime.build({ $path: path, $value: value })).toHaveProperty('$type', kinds[kind]);
	});
});

describe('a Go numeric literal arm read', () => {
	it('0 reads its value', () => {
		const parsed = engine.parse('package p\nvar a = 0\n');
		const node = [...parsed.$query().$descendants.ofType(kinds.IntLiteralDecimal as never)][0]!;
		expect(runtime.read(node as never)).toEqual({ $path: 'literal.number.integer', $value: 0 });
	});

	it('0i reads as the decimal imaginary arm, the only one the parser makes for it', () => {
		const parsed = engine.parse('package p\nvar a = 0i\n');
		const node = [...parsed.$query().$descendants.ofType(kinds.ImaginaryLiteralDecimal as never)][0]!;
		expect(runtime.read(node as never)).toEqual({ $path: 'literal.number.integer.imaginary', $value: 0 });
	});
});
