import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import python from '../src/index.ts';

const py = await sharedEngine(() => createEngine(python, { api: 'portable' }));
const valueOf = (source: string): unknown => (py.parse(source).statements![0]! as { readonly value?: unknown }).value;

describe('a tuple without parentheses on the right side holds expressions', () => {
	it.each([
		['x = *a, b\n', [{ $path: 'element.spread', expression: 'a' }, 'b']],
		['x = *a,\n', [{ $path: 'element.spread', expression: 'a' }]],
		['x = *a, *b\n', [{ $path: 'element.spread', expression: 'a' }, { $path: 'element.spread', expression: 'b' }]],
		['x = (a), (b)\n', [{ $path: 'expression.parenthesized', expression: 'a' }, { $path: 'expression.parenthesized', expression: 'b' }]],
		['x = a, b\n', ['a', 'b']]
	])('%s', (source, elements) => {
		expect(valueOf(source)).toEqual({ $path: 'expression.collection.tuple.bare', elements });
	});

	it('a line that ends with a comma ends its statement', () => {
		expect(py.parse('x = a,\ny = b\n').statements).toHaveLength(2);
	});
});
