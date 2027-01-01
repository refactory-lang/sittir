import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import rust from '../src/index.ts';

setFlagsFromString('--expose-gc');
const gc = runInNewContext('gc') as () => void;

// A collection may leave an object the stack still seems to name, so each
// further one runs in a later turn: only an object something holds outlives them.
async function outliving(objects: readonly WeakRef<object>[], collections = 5): Promise<readonly WeakRef<object>[]> {
	let left = objects;
	for (let round = 0; round < collections && left.length > 0; round++) {
		await new Promise((resolve) => setTimeout(resolve, 0));
		gc();
		left = left.filter((object) => object.deref() !== undefined);
	}
	return left;
}

describe('the first node an arena engine builds of each kind', () => {
	it('is refused as an input once the tree it went into is released', async () => {
		const rs = await createEngine(rust, { nodeStorage: 'arena' });
		const awaited = rs.build.awaitExpression(rs.build.identifier('futures'));
		const root = rs.build.sourceFile({ statements: [rs.build.expressionStatement.terminated(awaited)] });
		expect(rs.render(root).toString()).toBe('futures.await;\n');
		rs.release(root);
		expect(() => rs.build.expressionStatement.terminated(awaited)).toThrow(/was released/);
		rs.dispose();
	});

	it('is refused as an input once released itself', async () => {
		const rs = await createEngine(rust, { nodeStorage: 'arena' });
		const awaited = rs.build.awaitExpression(rs.build.identifier('futures'));
		rs.release(awaited);
		expect(() => rs.build.expressionStatement.terminated(awaited)).toThrow(/was released/);
		rs.dispose();
	});

	it.each([true, false])('is not kept, nor the parsed nodes it was built from, once its builder drops it (released: %s)', async (released) => {
		const rs = await createEngine(rust, { nodeStorage: 'arena' });
		const firsts = (() => {
			const parsed = rs.parse('x;\n').statements();
			const root = rs.build.sourceFile({ statements: [...parsed] });
			const read = root.statements();
			expect(rs.render(root).toString()).toBe('x;\n');
			const refs = [new WeakRef(parsed[0] as object), new WeakRef(root), new WeakRef(read[0] as object)];
			if (released) rs.release(root);
			return refs;
		})();
		expect(await outliving(firsts)).toEqual([]);
		rs.dispose();
	});
});

describe('the first node an object engine builds of each kind', () => {
	it('is not kept once its builder drops it', async () => {
		const rs = await createEngine(rust, { nodeStorage: 'object' });
		const firsts = (() => {
			const statement = rs.build.expressionStatement.terminated(rs.build.awaitExpression(rs.build.identifier('futures')));
			const root = rs.build.sourceFile({ statements: [statement] });
			expect(root.$render()).toBe('futures.await;\n');
			return [new WeakRef(statement), new WeakRef(root)];
		})();
		expect(await outliving(firsts)).toEqual([]);
		rs.dispose();
	});
});
