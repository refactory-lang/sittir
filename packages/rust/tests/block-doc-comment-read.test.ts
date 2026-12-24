// A block doc comment's marker is a named node the parser issues (`/**`'s
// `*`, `/*!`'s `!`), spelled by the kind's own template: the read skips it as
// layout, so the comment reads whole at any depth and renders its source.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { treeOf } from '@sittir/common/utils';
import { coordinateOf } from '../../common/src/node-data.ts';
import { readNode } from '../../common/src/read.ts';
import rust from '../src/index.ts';

const rs = await createEngine(rust);

describe('a block doc comment read', () => {
	for (const source of ['/** x */\nfn f() {}\n', '/*! x */\nfn f() {}\n']) {
		it(`reads ${JSON.stringify(source)} whole at every depth and round-trips it`, () => {
			const root = rs.parse(source, { depth: Infinity });
			const [fn] = root.statements();
			if (fn === undefined || typeof fn === 'number') throw new Error('expected an item');
			const comments = fn.$trivia.leading().filter((entry) => typeof entry !== 'number' && entry.$type === rs.kinds.BlockComment);
			expect(comments).toHaveLength(1);
			const at = coordinateOf(comments[0]!);
			const tree = treeOf(comments[0]!);
			if (at === undefined || tree === undefined) throw new Error('expected the comment to name its source');
			expect(readNode(tree, at, Infinity)).toMatchObject({ $type: rs.kinds.BlockComment });
			expect(root.$render()).toBe(source);
		});
	}
});

describe("a block doc comment's text", async () => {
	const { portableRuntime, scopeBuilders } = await import('@sittir/common/engine');
	const { build: table } = await import('../src/portable/table.ts');
	const { portableBuild } = (await import('../src/portable/build.ts')) as { readonly portableBuild: object };
	const generatedAt = (path: string, build: object = portableBuild) =>
		path.split('.').reduce<unknown>((at, key) => (at as Record<string, unknown>)[key], build) as (structure: object) => unknown;
	const engines = { object: await createEngine(rust, { api: 'strict', nodeStorage: 'object' }), arena: await createEngine(rust, { api: 'strict', nodeStorage: 'arena' }) };

	it.each(['comment.block.doc', 'comment.block.doc.inner'])('%s requires its $value: the read gives the text, an empty string where the comment holds none', (path) => {
		expect(table.paths[path]!.arms.flatMap((arm) => arm.when.flatMap((test) => ('absent' in test ? test.required : [])))).toContain('$value');
		expect(() => generatedAt(path)({ $path: path })).toThrow('text must be a string');
	});

	describe.each(Object.entries(engines))('in %s storage', (_, engine) => {
		it("reads `/*!*/` as an empty $value and builds it back", async () => {
			const runtime = await portableRuntime(engine);
			const [fn] = engine.parse('/*!*/\nfn f() {}\n').statements();
			if (fn === undefined || typeof fn === 'number') throw new Error('expected an item');
			const [comment] = fn.$trivia.leading().filter((entry) => typeof entry !== 'number' && entry.$type === engine.kinds.BlockComment);
			const read = runtime.read(comment as never);
			expect(read).toEqual({ $path: 'comment.block.doc.inner', $value: '' });
			expect(String(engine.render(runtime.build(read as never) as never))).toBe('/*!*/');
			expect(String(engine.render(generatedAt('comment.block.doc.inner', scopeBuilders(engine, portableBuild))(read as object) as never))).toBe('/*!*/');
		});

		it.each(['comment.block.doc', 'comment.block.doc.inner'])('refuses %s with no $value, naming it', async (path) => {
			const runtime = await portableRuntime(engine);
			expect(() => runtime.build({ $path: path } as never)).toThrow(`portable build: no rust form of ${path} builds this structure (no slots); it needs $value`);
		});
	});
});
