import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allGrammars, grammarPackage } from '@semmetree/codegen/grammars';
import { loadNodeModel } from '../validate/common.ts';

describe('a copy that stands beside its source', () => {
	it('is there in rust, for the macro call in braces that ends a statement', async () => {
		expect((await loadNodeModel('rust')).besideSourceKindIds.size).toBeGreaterThan(0);
	});

	it.each(allGrammars())('%s: has no slots of its own in the tables a reader looks its kind up in', async (grammar) => {
		const { besideSourceKindIds } = await loadNodeModel(grammar);
		const { dir } = grammarPackage(grammar);
		const portable = join(dir, '.smtree/portable-build-table.json');
		const { slots = {} } = (existsSync(portable) ? JSON.parse(readFileSync(portable, 'utf8')) : {}) as { readonly slots?: object };
		const { querySlots } = (await import(join(dir, 'src/utils.ts'))) as { readonly querySlots: object };
		const copies = [...besideSourceKindIds].map(String);
		expect(copies.filter((id) => id in slots || id in querySlots)).toEqual([]);
	});
});
