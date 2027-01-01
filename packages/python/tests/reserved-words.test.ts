import { describe, expect, it } from 'vitest';
import python from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const py = await createEngine(python);

function memberNames(node: object): string[] {
	const names = new Set<string>();
	for (let o: object | null = node; o !== null && o !== Object.prototype && o !== Array.prototype; o = Object.getPrototypeOf(o)) {
		for (const name of Object.getOwnPropertyNames(o)) if (/^[a-z]/.test(name) && !(name in Array.prototype)) names.add(name);
	}
	return [...names];
}

function findParsed(node: unknown, kind: number): Record<string, unknown> | undefined {
	if (node === null || typeof node !== 'object') return undefined;
	if ((node as { $type?: unknown }).$type === kind) return node as Record<string, unknown>;
	for (const name of memberNames(node)) {
		const member = (node as Record<string, unknown>)[name];
		if (typeof member !== 'function' || member.length !== 0) continue;
		const held: unknown = member.call(node);
		for (const child of Array.isArray(held) ? held : [held]) {
			const found = findParsed(child, kind);
			if (found !== undefined) return found;
		}
	}
	return undefined;
}

function readName(text: string): { $type: number; $text?: string } {
	const named = findParsed(py.parse(text), py.kinds.NamedExpression) as { left(): unknown } | undefined;
	const name = named?.left();
	return typeof name === 'number' ? { $type: name } : (name as { $type: number; $text?: string });
}

describe('the grammar reserved wordset', () => {
	it.each(['class', 'import', 'yield', 'async', 'await'])('the identifier builder rejects %j', (word) => {
		expect(() => py.build.identifier(word)).toThrow(`identifier: '${word}' is a reserved word`);
	});

	it.each(['x = async', 'x = await', 'async(1)', 'await = 1', 'f(async=1)'])('parses %j with an error', (src) => {
		expect(py.parse(src).$errors).not.toEqual([]);
	});

	it.each(['async def f():\n    await g()\n', 'async for x in y:\n    pass\n'])('keeps async and await as keywords: %j', (src) => {
		expect(py.parse(src).$errors).toEqual([]);
	});

	it('the identifier builder admits a contextual keyword the grammar does not reserve', () => {
		expect(py.build.identifier('print').$text()).toBe('print');
	});

	it('refuses a reserved literal at compile time, and a wide string at run time', () => {
		// @ts-expect-error 'class' is in the grammar's reserved wordset
		expect(() => py.build.identifier('class')).toThrow("identifier: 'class' is a reserved word");
		// @ts-expect-error so is 'import'
		expect(() => py.build.identifier('import')).toThrow("identifier: 'import' is a reserved word");
		const wide: string = 'yield';
		expect(() => py.build.identifier(wide)).toThrow("identifier: 'yield' is a reserved word");
	});
});

describe('a relaxed keyword at a slot the grammar relaxes it in', () => {
	it.each(['print', 'exec', 'match', 'type'])('loose %j builds the identifier the parser reads', (word) => {
		const built = py.build.namedExpression({ left: word, right: py.build.integer('1') });
		const text = `(${built.$render().toString()})`;
		expect(text).toBe(`(${word} := 1)`);
		expect(built.left().$type).toBe(py.kinds.Identifier);
		expect(built.left().$text()).toBe(word);
		expect(readName(text).$type).toBe(py.kinds.Identifier);
	});

	it('accepts an identifier spelled as the relaxed keyword', () => {
		const built = py.build.namedExpression({ left: py.build.identifier('print'), right: py.build.integer('1') });
		expect(built.$render().toString()).toBe('print := 1');
	});

	it('still refuses a word the grammar reserves and does not relax', () => {
		expect(() => py.build.identifier('class' as never)).toThrow("identifier: 'class' is a reserved word");
	});
});

describe('text a slot reserves', () => {
	it.each(['class', 'yield'])('refuses %j where it becomes a word, naming the slot', (word) => {
		expect(() => py.build.namedExpression({ left: word, right: py.build.integer('1') } as never)).toThrow(`NamedExpression.left: '${word}' is a reserved word`);
	});
});
