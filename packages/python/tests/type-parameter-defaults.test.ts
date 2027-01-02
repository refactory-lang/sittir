import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import python from '../src/index.ts';

const py = await sharedEngine(() => createEngine(python, { api: 'portable' }));
const parametersOf = (source: string): unknown => (py.parse(source).statements![0]! as unknown as { readonly typeParameters?: unknown }).typeParameters;
const rebuilt = (source: string): string => py.render(py.build.file(py.parse(source))).toString();

describe('a type parameter takes a default', () => {
	it.each([
		['def f[T = int]():\n    pass\n', [{ $path: 'declaration.type_parameter', name: 'T', default: 'int' }]],
		['class C[T: str = "x"]:\n    pass\n', [{ $path: 'declaration.type_parameter', name: 'T', bounds: ['str'], default: { $path: 'literal.string' } }]],
		['class C[*Ts = *tuple[int]]:\n    pass\n', [{ $path: 'declaration.type_parameter.variadic', name: 'Ts', default: { $path: 'type.element.spread', type: { type: 'tuple', typeArguments: ['int'] } } }]],
		['def g[**P = [int, str]]():\n    pass\n', [{ $path: 'declaration.type_parameter.parameters', name: 'P', default: { $path: 'expression.collection.list', elements: ['int', 'str'] } }]]
	])('%s', (source, parameters) => {
		expect(parametersOf(source)).toMatchObject(parameters);
		expect(rebuilt(source)).toBe(source);
	});

	it('an equals sign without a default is an error', () => {
		expect(() => py.parse('def f[T = ](): pass\n', { errors: 'throw' })).toThrow();
	});
});
