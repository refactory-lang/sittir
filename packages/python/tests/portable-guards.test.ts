import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import python from '../src/index.ts';

type Guard = (node: unknown) => boolean;
const guard = (path: string): Guard =>
	path
		.split('.')
		.reduce<Record<string, unknown>>(
			(node, segment) => node[segment] as Record<string, unknown>,
			python.is.portable as never
		) as unknown as Guard;

describe('the portable guards read a python node', () => {
	it("pass a function_definition as a function and not as a class", async () => {
		const py = await createEngine(python);
		const definition = py.parse('def f():\n    pass\n').statements()[0];
		expect(guard('declaration.function')(definition)).toBe(true);
		expect(guard('declaration.type.class')(definition)).toBe(false);
	});
});
