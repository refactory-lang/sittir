import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import rust from '../src/index.ts';

const addon = createRequire(import.meta.url)('../native/index.cjs') as { treeMemory(): { counted: number } };

const SOURCE = 'fn f() {\n    let a = 1;\n}\n';

type Memory = { built: number | undefined; tree: number };

describe.each(['object', 'arena'] as const)('a side a read node is written again and again holds only the last write (%s storage)', (nodeStorage) => {
	it.each([1000, 5000])('holds as much after %i writes to one side as after half as many', async (writes) => {
		using rs: any = await createEngine(rust, { nodeStorage });
		const root = rs.parse(SOURCE);
		const write = (n: number) => {
			using comment = rs.build.lineComment(` w${n}`);
			root.statements()[0].body().statements()[0].$update((draft: any) => {
				draft.$trivia.with({ leading: [comment] });
			});
		};
		const memory = (): Memory => ({ built: rs.diagnostics.arenaMemory?.()?.live, tree: addon.treeMemory().counted });
		for (let n = 1; n <= writes / 2; n++) write(n);
		const half = memory();
		for (let n = writes / 2 + 1; n <= writes; n++) write(n);
		const full = memory();
		expect(full.built).toBe(half.built);
		expect(full.tree - half.tree).toBeLessThan(writes / 100);
		expect(String(root.$render())).toBe(`fn f() {\n    // w${writes}\n    let a = 1;\n}\n`);
	});
});

describe.each(['object', 'arena'] as const)('a side written again with as many entries takes no more chunk bytes (%s storage)', (nodeStorage) => {
	const origins = {
		read: (rs: any) => {
			const root = rs.parse(SOURCE);
			return { root, node: () => root.statements()[0].body().statements()[0], rendered: 'fn f() {\n    // w\n    let a = 1;\n}\n' };
		},
		built: (rs: any) => {
			const root = rs.build.functionItem({ name: 'f', parameters: rs.build.parameters(), body: rs.build.block({ statements: [rs.build.expressionStatement(rs.build.identifier('a'))] }) });
			return { root, node: () => root, rendered: '// w\nfn f() {\n    a;\n}' };
		}
	};
	it.each(Object.keys(origins) as (keyof typeof origins)[])('a %s node written one comment 20,000 times holds the records its first write took, in chunks that stop growing', async (origin) => {
		using rs: any = await createEngine(rust, { nodeStorage });
		const { root, node, rendered } = origins[origin](rs);
		const write = () =>
			node().$update((draft: any) => {
				draft.$trivia.with({ leading: [rs.build.lineComment(' w')] });
			});
		const memory = () => {
			const { live, chunks } = rs.diagnostics.arenaMemory?.() ?? {};
			return { live, chunks };
		};
		write();
		const first = memory();
		for (let n = 1; n <= 10_000; n++) write();
		const settled = memory();
		expect(settled.live).toBe(first.live);
		for (let n = 1; n <= 10_000; n++) write();
		expect(memory()).toEqual(settled);
		expect(String(root.$render())).toBe(rendered);
	});
});
