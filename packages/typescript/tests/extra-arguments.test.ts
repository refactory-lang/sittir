import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import typescript from '../src/index.ts';

describe.each(['object', 'arena'] as const)('a seated key setter given more arguments than it takes, in %s storage', (nodeStorage) => {
	let checked: any;

	beforeAll(async () => {
		checked = await createEngine(typescript, { nodeStorage, verifyStructure: 'runtime' });
	});
	afterAll(() => checked[Symbol.dispose]());

	it('is refused whether or not the group is there to write through', () => {
		const [first, second] = [checked.build.identifier('first'), checked.build.identifier('second')];
		const bare = checked.build.catchClause(checked.build.statementBlock());
		const bound = checked.build.catchClause({ catchClauseGroup: { parameter: first }, body: checked.build.statementBlock() });
		for (const clause of [bare, bound]) {
			expect(() => clause.$with.parameter(first, second)).toThrow(/^catch_clause\.\$with\.parameter: takes 1 argument, not 2$/);
		}
		expect(String(checked.render(bare.$with.parameter(second)))).toContain('(second)');
	});
});
