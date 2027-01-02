import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { hasKind } from '@semmetree/common/portable';
import { accessedValues, storedValues } from '@semmetree/common/portable/utils';
import { requireGrammarModule } from '../src/grammar-internals.ts';
import { languageByName } from '../src/languages.ts';
import { slotRowsOf } from '@semmetree/model/slot-rows';

describe('a stored slot read', () => {
	it.each(['object', 'arena'] as const)("gives the slots of every node it reaches again, walking from a parsed root by stored reads alone in %s storage", async (nodeStorage) => {
		const language = await requireGrammarModule('python', 'slots.ts');
		using engine = await createEngine(await languageByName('python'), { api: 'strict', nodeStorage });
		const reached: number[] = [];
		const visit = (node: unknown): void => {
			if (!hasKind(node)) return;
			reached.push(node.$type);
			for (const [accessor, , keyword, storage, , blank] of slotRowsOf(language, node.$type))
				for (const item of keyword !== undefined || blank !== undefined ? accessedValues(node, accessor) : storedValues(node, accessor, storage)) visit(item);
		};
		visit(engine.parse('import a, b\n'));
		expect(reached.length).toBeGreaterThan(3);
	});
});
