import { expect, it } from 'vitest';
import typescript from '../src/index.ts';

it('takes a leaf literal another engine of its language built, such as an HTML comment, which ends its line, in a side of an object node, as it takes the text', async () => {
	using records = await typescript.createEngine();
	const comment = records.build.htmlComment('<!-- c -->');
	using objects = await typescript.createEngine({ nodeStorage: 'object' });
	const statement = objects.build.expressionStatement(objects.build.identifier('x'));
	expect(String(statement.$trivia.with({ trailing: [comment as never] }).$render())).toBe('x; <!-- c -->\n');
	const parsed = objects.parse('x;\n').statements()[0] as unknown as typeof statement;
	expect(String(parsed.$trivia.with({ trailing: [comment as never] }).$render())).toBe('x; <!-- c -->\n');
});
