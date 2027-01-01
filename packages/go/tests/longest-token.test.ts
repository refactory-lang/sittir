import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

const engine = await sharedEngine(() => createEngine(language, { api: 'strict' }));

const errorsOf = (statement: string): number => engine.parse(`package p\n\nfunc f() {\n\t${statement}\n}\n`).$errors.length;

describe('the next token is the longest one the characters form', () => {
	it.each(['x := --y', '++y', '&&y', '&^y', 'x := a--b', 'x := a++b', 'x := a<-b'])('refuses %s', (statement) => {
		expect(errorsOf(statement)).toBeGreaterThan(0);
	});

	it.each(['x := - -y', 'x := a - -b', 'x := a &^b', 'x := a&^b', 'x := a &&&b', 'a * b--', 'select {\n\tcase a<-b:\n\t}'])('reads %s', (statement) => {
		expect(errorsOf(statement)).toBe(0);
	});
});
