import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import typescript from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(typescript, { nodeStorage })) })));

describe.each(engines)("a builder given its one slot's value ($nodeStorage storage)", ({ engine }) => {
	const { build } = engine;

	it('keeps the body of a catch clause, whose group has its keys on the clause', () => {
		const clause = String(build.catchClause({ body: 'work' }));
		expect(clause).toContain('work');
		expect(String(build.catchClause('work'))).toBe(clause);
		expect(String(build.catchClause(['work']))).toBe(clause);
	});

	it('takes a name, a callee and a body', () => {
		expect(String(build.typeParameter('T'))).toBe('T');
		expect(String(build.newExpression('Foo'))).toBe('new Foo');
		expect(String(build.tryStatement(build.statementBlock('a')))).toBe(String(build.tryStatement({ body: build.statementBlock('a') })));
	});

	it('gives back a node of its own kind, also where its slot could hold one', () => {
		const made = build.newExpression('Foo');
		expect(build.newExpression(made)).toBe(made);
		expect(String(build.newExpression({ callee: made }))).not.toBe(String(made));
	});

	it('keeps a list of another kind whole, given alone or in its config: a parsed one is written as it stands, a built one refused by name', () => {
		const [parsed] = engine.parse('x = { a, b };').$query().$descendants.filter(engine.is.object);
		const built = build.object('a', 'b');
		for (const given of [(node: unknown) => build.class(node as never), (node: unknown) => build.class({ body: node as never })]) {
			expect(String(given(parsed))).toContain('{ a, b }');
			expect(() => String(given(built))).toThrow(/\(object\) in ClassBodyMember/);
		}
	});
});
