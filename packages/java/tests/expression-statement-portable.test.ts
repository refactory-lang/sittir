import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

const withoutSpace = (text: string): string => text.replace(/\s+/g, '');

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

describe.each(Object.entries(engines))('an expression statement in %s storage', (_, engine) => {
	it.each([
		['foo();', 'expression.call'],
		['new Foo();', 'expression.call.construct'],
		['x = 1;', 'expression.assignment'],
		['x += 1;', 'expression.assignment.compound.add'],
		['i++;', 'expression.update.increment'],
		['--i;', 'expression.update.decrement']
	])('%s reads as its expression, and both the block and the expression alone build back', async (statement, path) => {
		const runtime = await portableOn(engine);
		const parsed = engine.parse(`class C { void f() { ${statement} } }`);
		const block = [...parsed.$query().$descendants.ofType(engine.kinds.Block)][0]!;
		const read = runtime.read(block) as { readonly statements: readonly { readonly $path: string }[] };
		expect(read.statements.map(({ $path }) => $path)).toEqual([path]);
		expect(withoutSpace(runtime.rebuilt(read))).toBe(withoutSpace(`{ ${statement} }`));
		expect(withoutSpace(runtime.rebuilt(read.statements[0]!))).toBe(withoutSpace(statement.slice(0, -1)));
	});
});
