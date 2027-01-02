import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import python from '../src/index.ts';

const py = await sharedEngine(() => createEngine(python, { api: 'portable' }));
const strict = await sharedEngine(() => createEngine(python, { api: 'strict' }));
const runtime = await portableOn(strict);
const basesOf = (source: string) => {
	const { extends: bases, keywords } = py.parse(`${source}\n`).statements![0]! as Record<string, unknown>;
	return { extends: bases, keywords };
};
const rebuilt = (source: string): string => py.render(py.build.file(py.parse(`${source}\n`))).toString().replace(/\s+/g, ' ').trim();
const spread = (name: string) => ({ $path: 'element.spread', expression: name });
const metaclass = { $path: 'argument.named', parameter: 'metaclass', value: 'M' };

describe('a class extends any number of classes, and hands keyword arguments to what makes it', () => {
	it.each([
		['class A(B, C, metaclass=M): pass', { extends: ['B', 'C'], keywords: [metaclass] }],
		['class A(B, *C, metaclass=M, **kw): pass', { extends: ['B', spread('C')], keywords: [metaclass, { $path: 'element.spread.map', expression: 'kw' }] }],
		['class A(m.B, C[T]): pass', { extends: [{ $path: 'expression.member' }, { $path: 'expression.subscript', object: 'C' }], keywords: [] }],
		['class A(*(B, C)): pass', { extends: [{ $path: 'element.spread', expression: { $path: 'expression.collection.tuple' } }], keywords: [] }],
		['class A(metaclass=M): pass', { extends: [], keywords: [metaclass] }],
		['class A: pass', { extends: [], keywords: [] }]
	])('%s', (source, bases) => {
		expect(basesOf(source)).toMatchObject(bases);
		expect(rebuilt(source)).toBe(source);
	});

	it('writes the bases before the keyword arguments, wherever they stood', () => {
		expect(basesOf('class A(metaclass=M, *B): pass')).toMatchObject({ extends: [spread('B')], keywords: [metaclass] });
		expect(rebuilt('class A(metaclass=M, *B): pass')).toBe('class A(*B, metaclass=M): pass');
	});

	it('leaves out the parentheses of a class that extends nothing', () => {
		expect(rebuilt('class A(): pass')).toBe('class A: pass');
	});

	it('builds from text', () => {
		const built = strict.render(runtime.build({ $path: 'declaration.type.class', name: 'A', extends: ['B', 'C'], members: ['pass'] } as never) as never).toString();
		expect(built.replace(/\s+/g, ' ').trim()).toBe('class A(B, C): pass');
	});
});
