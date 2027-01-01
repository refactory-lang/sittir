import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

const forms = ['new int[3]', 'new int[3][]', 'new int[3][4]', 'new int[]{1, 2}', 'new int[]{}', 'new int[][]{{1}, {2}}', 'new @A int[3]', 'new Foo[n]'];

const withoutSpace = (text: string): string => text.replace(/\s+/g, '');

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

describe.each(Object.entries(engines))('an array creation in %s storage', (_, engine) => {
	it.each(forms)('%s reads as a list, and builds back in a return', async (form) => {
		const runtime = await portableOn(engine);
		const statement = `return ${form};`;
		const parsed = engine.parse(`class C { Object f() { ${statement} } }`);
		const holder = [...parsed.$query().$descendants.ofType(engine.kinds.ReturnStatement)][0]!;
		const read = runtime.read(holder) as { readonly expression: { readonly $path: string } };
		expect(read.expression.$path).toBe('expression.collection.list');
		expect(withoutSpace(runtime.rebuilt(read))).toBe(withoutSpace(statement));
	});

	it('asks for its elements or its lengths, and an empty list is given', async () => {
		const runtime = await portableOn(engine);
		const list = { $path: 'expression.collection.list', type: 'int', dimensions: [{ $path: 'type.element.dimension', attributes: [] }] };
		const returned = (expression: object): string => runtime.rebuilt({ $path: 'statement.return', expression });
		expect(withoutSpace(returned({ ...list, elements: [] }))).toBe('returnnewint[]{};');
		expect(returned(list)).toBe('statement.return.expression takes no expression.collection.list');
	});
});
