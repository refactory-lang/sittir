import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import rust from '../src/index.ts';

setFlagsFromString('--expose-gc');
const gc = runInNewContext('gc') as () => void;

describe('an arena builder call', () => {
	it('keeps no leaf it placed once its caller releases the parent and drops the leaf', async () => {
		using rs = await createEngine(rust, { nodeStorage: 'arena' });
		const b = rs.build;
		const placed = (() => {
			const name = b.identifier('x');
			const fn = b.functionItem({ name, parameters: b.parameters(), body: b.block() });
			fn.name().$update((draft) => {
				draft.$trivia.with({ leading: [b.blockComment(b.blockCommentRegular(' note '))] });
			});
			expect(rs.render(fn).toString()).toBe('fn /* note */ x() {}');
			rs.release(fn);
			return new WeakRef(name);
		})();
		expect(rs.render(b.expressionStatement.terminated(b.identifier('y'))).toString()).toBe('y;');
		await new Promise((resolve) => setTimeout(resolve, 0));
		gc();
		expect(placed.deref()).toBeUndefined();
	});
});
