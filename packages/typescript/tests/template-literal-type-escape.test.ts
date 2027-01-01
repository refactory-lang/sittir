import { describe, expect, it } from 'vitest';
import typescript from '../src/index.ts';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';

const ts = await sharedEngine(() => createEngine(typescript));

describe('a template literal type holds an escape sequence, as the compiler reads it', () => {
	it.each([
		['an escaped backslash before a substitution', 'type A = `\\\\${string}`;\n'],
		['an escaped dollar sign', 'type A = `\\${string}`;\n'],
		['a newline escape between two substitutions', 'type A = `${string}\\n${number}`;\n'],
		['an escaped backslash alone', 'type A = `\\\\`;\n']
	])('parses %s', (_label, source) => {
		expect(() => ts.parse(source, { errors: 'throw' })).not.toThrow();
	});

	it('reads the escape as an escape sequence of the template literal type', () => {
		const root = ts.parse('type A = `\\\\${string}`;\n', { depth: Infinity, errors: 'throw' });
		const escapes = [...ts.query(root).$descendants.ofType(ts.kinds.EscapeSequence)];
		expect(escapes).toHaveLength(1);
		expect(ts.render(root).toString()).toBe('type A = `\\\\${string}`;\n');
	});
});
