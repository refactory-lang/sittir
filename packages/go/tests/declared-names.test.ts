import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

const engine = await sharedEngine(() => createEngine(language, { api: 'strict' }));

const errorsOf = (statement: string): number => engine.parse(`package p\n\nfunc f() {\n\t${statement}\n}\n`).$errors.length;

describe('`:=` declares names, and nothing but names', () => {
	it.each(['a.b := 1', 'a, b[0] := 1, 2', '(a) := 1', 'for a.b := range x {\n\t}', 'for a, b.c := range x {\n\t}', 'switch a.b := x.(type) {\n\t}', 'switch a, b := x.(type) {\n\t}', 'select {\n\tcase a.b := <-c:\n\t}'])('refuses %s', (statement) => {
		expect(errorsOf(statement)).toBeGreaterThan(0);
	});

	it.each([
		'a, b := 1, 2',
		'nil, true := 1, 2',
		'int, iota := 1, 2',
		'new := 1',
		'new, make := 1, 2',
		'a.b, c[0] = 1, 2',
		'a, b = b, a',
		'for i, v := range x {\n\t}',
		'for false, string := range x {\n\t}',
		'for new, make := range x {\n\t}',
		'switch new := x.(type) {\n\t}',
		'for a.b, c[0] = range x {\n\t}',
		'for i, j := 0, 1; i < j; i, j = i+1, j-1 {\n\t}',
		'if v, ok := m[k]; ok {\n\t}',
		'switch v := x.(type) {\n\t}',
		'switch a, b := f(); v := x.(type) {\n\t}',
		'select {\n\tcase v, ok := <-c:\n\tcase a.b, d[0] = <-c:\n\t}'
	])('reads %s', (statement) => {
		expect(errorsOf(statement)).toBe(0);
	});
});
