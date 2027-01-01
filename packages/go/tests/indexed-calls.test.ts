import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import go from '../src/index.ts';

const engine = await sharedEngine(() => createEngine(go, { api: 'portable' }));

type Held = { readonly statements: readonly { readonly values: readonly unknown[] }[] };
const file = (value: string): string => `package p\n\nfunc g() {\n\tx := ${value}\n}\n`;
const valueOf = (value: string): unknown => (engine.parse(file(value)).statements![0]! as unknown as Held).statements[0]!.values[0];
const rebuilt = (value: string): string => engine.render(engine.build.file(engine.parse(file(value)))).toString();

describe('`x[y](…)` is a call with type arguments wherever the brackets can hold a type', () => {
	it.each([
		['TypeFor[int]()', { $path: 'expression.call', callee: 'TypeFor', typeArguments: ['int'], arguments: [] }],
		['f[E](err)', { $path: 'expression.call', callee: 'f', typeArguments: ['E'], arguments: ['err'] }],
		['f[E](a, b)', { $path: 'expression.call', callee: 'f', typeArguments: ['E'], arguments: ['a', 'b'] }],
		['f[int, string](a)', { $path: 'expression.call', callee: 'f', typeArguments: ['int', 'string'], arguments: ['a'] }],
		['errors.AsType[*fs.PathError](err)', { $path: 'expression.call.member', arguments: ['err'] }]
	])('%s', (value, call) => {
		expect(valueOf(value)).toMatchObject(call);
		expect(rebuilt(value)).toBe(file(value));
	});

	it.each(['handlers[0](x)', 'handlers[i+1](x)', 'handlers["a"]()'])('%s calls an element', (value) => {
		expect(valueOf(value)).toMatchObject({ $path: 'expression.call', callee: { $path: 'expression.subscript', object: 'handlers' } });
	});
});

describe('a type in parentheses converts, and a dereferenced call stays a call', () => {
	it('(*int)(nil)', () => {
		expect(valueOf('(*int)(nil)')).toMatchObject({ $path: 'expression.cast.conversion' });
	});

	it('*a[b](c)', () => {
		expect(valueOf('*a[b](c)')).toMatchObject({ $path: 'expression.unary.deref', argument: { $path: 'expression.call', callee: 'a', typeArguments: ['b'], arguments: ['c'] } });
	});
});
