import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { hasKind } from '@sittir/common/portable';
import { accessedValues, storedValues } from '@sittir/common/portable/utils';
import { REPO_ROOT } from '@sittir/codegen/grammars';
import type { PortableRows } from '@sittir/types';
import { languageByName } from '../src/languages.ts';

describe('a stored slot read', () => {
	it.each(['object', 'arena'] as const)("gives the slots of every node it reaches again, walking from a parsed root by stored reads alone in %s storage", async (nodeStorage) => {
		const { rows } = (await import(join(REPO_ROOT, 'packages/python/src/portable/index.ts'))) as { rows: PortableRows };
		using engine = await createEngine(await languageByName('python'), { api: 'strict', nodeStorage });
		const reached: number[] = [];
		const visit = (node: unknown): void => {
			if (!hasKind(node)) return;
			reached.push(node.$type);
			for (const [accessor, , keyword, storage, , blank, spellings] of rows.querySlots[node.$type] ?? [])
				for (const item of keyword !== undefined || blank !== undefined || spellings !== undefined ? accessedValues(node, accessor) : storedValues(node, accessor, storage)) visit(item);
		};
		visit(engine.parse('import a, b\n'));
		expect(reached.length).toBeGreaterThan(3);
	});
});
