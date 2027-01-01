import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import java from '../src/index.ts';

const portable = await sharedEngine(() => createEngine(java, { api: 'portable' }));
const rebuilt = (source: string): string => portable.render(portable.build.file(portable.parse(source))).toString();

describe('an assignment to a variable in parentheses', () => {
	it.each(['(x) = 1;\n', '((x)) += 1;\n', '(this.a) = null;\n', '(a[0]) = 1;\n'])('%s', (source) => {
		expect(portable.parse(source).statements).toMatchObject([{ left: { $path: 'expression.parenthesized' } }]);
		expect(rebuilt(source)).toBe(source);
	});

	it.each([
		'(x).y = 1;\n',
		'(x)[0] = 1;\n',
		'y = (x);\n',
		'f = (int) x;\n',
		'f = (x) -> 1;\n',
		'f = (x) + 1;\n',
		'f = (T) x;\n'
	])('%s reads as before', (source) => {
		const [statement] = portable.parse(source).statements!;
		expect(statement).toMatchObject({ $path: 'expression.assignment' });
		expect(statement).not.toMatchObject({ left: { $path: 'expression.parenthesized' } });
	});
});
