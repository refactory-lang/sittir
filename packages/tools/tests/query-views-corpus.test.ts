// A slot's view goes over what the slot's getter returns. Over every node of
// every parsed corpus entry, in both storages, each view and its getter name the
// same items. A slot that counts a repeated keyword is that keyword's kind id as
// many times as its getter counts.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { allGrammars } from '@semmetree/codegen/grammars';
import { identityOf, Labelled } from '../../common/tests/support/occurrences.ts';
import { requireGrammarModule } from '../src/grammar-internals.ts';
import { languageByName } from '../src/languages.ts';
import { loadCorpusEntries } from '../src/validate/common.ts';
import { slotRowsOf } from '@semmetree/model/slot-rows';

type Viewed = Readonly<Record<string, () => unknown>> & { readonly $type: number; $query(): Readonly<Record<string, Iterable<unknown>>> };

const isViewed = (item: unknown): item is Viewed => typeof item === 'object' && item !== null && '$query' in item;
const named = (items: Iterable<unknown>): string => [...items].map((item) => (typeof item === 'object' && item !== null ? identityOf(item) : String(item))).join(' ');

describe.each(allGrammars())("a slot's view gives what its getter gives: %s", (grammar) => {
	it.each(['arena', 'object'] as const)('every slot of the parsed corpus, in %s storage', async (nodeStorage) => {
		using engine = await createEngine(await languageByName(grammar), { nodeStorage });
		const language = await requireGrammarModule(grammar, 'slots.ts');
		const apart = new Map<string, string>();
		let slots = 0;
		for (const { name, source } of loadCorpusEntries(grammar)) {
			const root = engine.parse(source) as object;
			const labelled = new Labelled({ kinds: engine.kinds as Record<string, number>, slots: language, root });
			for (const node of [root, ...labelled.under(root)]) {
				if (!isViewed(node)) continue;
				const views = node.$query();
				for (const [accessor, , keyword] of slotRowsOf(language, node.$type)) {
					if (typeof node[accessor] !== 'function') continue;
					const value = node[accessor]();
					const given = Array.isArray(value) ? value : value === undefined ? [] : [value];
					const listed = keyword !== undefined && typeof value === 'number' ? Array.from({ length: value }, () => undefined) : given;
					const viewed = [...views[accessor]!];
					slots++;
					if (keyword !== undefined && typeof value === 'number' ? viewed.length !== listed.length : named(viewed) !== named(listed))
						apart.set(`${labelled.kindOf(node)}.${accessor}`, `${name}: view ${named(viewed)}, getter ${named(listed)}`);
				}
			}
		}
		expect([...apart]).toEqual([]);
		expect(slots).toBeGreaterThan(100);
	}, 60_000);
});
