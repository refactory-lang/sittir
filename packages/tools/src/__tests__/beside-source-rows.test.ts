import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allGrammars, grammarPackage } from '@semmetree/codegen/grammars';
import { loadNodeModel } from '../validate/common.ts';
import { slotRowsOf } from '@semmetree/model/slot-rows';
import type { LanguageSlots } from '@semmetree/types';

describe('a copy that stands beside its source', () => {
	it('is there in rust, for the macro call in braces that ends a statement', async () => {
		expect((await loadNodeModel('rust')).besideSourceKindIds.size).toBeGreaterThan(0);
	});

	it.each(allGrammars())('%s: has no slots of its own where a reader asks for those of its kind', async (grammar) => {
		const { besideSourceKindIds } = await loadNodeModel(grammar);
		const { dir } = grammarPackage(grammar);
		const portable = join(dir, '.smtree/portable-build-table.json');
		const { slots = {} } = (existsSync(portable) ? JSON.parse(readFileSync(portable, 'utf8')) : {}) as { readonly slots?: object };
		const language = (await import(join(dir, 'src/slots.ts'))) as LanguageSlots;
		const copies = [...besideSourceKindIds].map(String);
		expect(copies.filter((id) => id in slots || slotRowsOf(language, Number(id)).length > 0)).toEqual([]);
	});
});
