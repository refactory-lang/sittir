// A word a node holds as its kind number is a hit of a query only where its
// slot shows that kind as named. The generator answers that for each slot
// (`namedUnitsAt`), and on every node of every parsed corpus entry the native
// walk gives the same answer.
import { expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { allGrammars } from '@semmetree/codegen/grammars';
import { collectKindEntries } from '../../codegen/src/compiler/model/kind-discriminant.ts';
import { storageNodeOf } from '../../codegen/src/compiler/model/node-map.ts';
import { namedUnitsAt } from '../../codegen/src/emitters/client-utils.ts';
import { Labelled } from '../../common/tests/support/occurrences.ts';
import { compileGrammarOf } from '../src/codegen-surface.ts';
import { requireGrammarModule } from '../src/grammar-internals.ts';
import { languageByName } from '../src/languages.ts';
import { loadCorpusEntries } from '../src/validate/common.ts';
import { slotRowsOf } from '@semmetree/model/slot-rows';

const isHolder = (item: unknown): item is { readonly $type: number; $query(): { readonly $children: Iterable<unknown>; readonly $descendants: Iterable<unknown> } } =>
	typeof item === 'object' && item !== null && '$query' in item;

it.each(allGrammars())('%s: each slot names the words the native walk returns from it', async (grammar) => {
	const { nodeMap, generatedIdTables } = await compileGrammarOf(grammar);
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const named = new Map<string, Set<number>>();
	for (const node of nodeMap.nodes.values()) {
		if (node.kindId === undefined) continue;
		for (const slot of storageNodeOf(node).slots) {
			const key = `${node.kindId}.${slot.propertyName}`;
			named.set(key, new Set([...(named.get(key) ?? []), ...namedUnitsAt(slot, nodeMap, kindEntries)]));
		}
	}
	using engine = await createEngine(await languageByName(grammar));
	const language = await requireGrammarModule(grammar, 'slots.ts');
	const differing: string[] = [];
	let words = 0;
	for (const { name, source } of loadCorpusEntries(grammar)) {
		const root: unknown = engine.parse(source);
		if (!isHolder(root)) continue;
		const labelled = new Labelled({ kinds: engine.kinds as Readonly<Record<string, number>>, slots: language, root });
		for (const holder of [root, ...root.$query().$descendants].filter(isHolder)) {
			const walked = Array.from(holder.$query().$children).filter((child) => typeof child === 'number');
			const expected = slotRowsOf(language, holder.$type).flatMap(([slot]) => {
				const units = labelled.valuesIn(holder, slot).filter((value) => typeof value === 'number');
				words += units.length;
				return units.filter((unit) => named.get(`${holder.$type}.${slot}`)?.has(unit));
			});
			if (JSON.stringify(walked) !== JSON.stringify(expected)) differing.push(`${name}: ${labelled.kindOf(holder)} walks ${walked.map((unit) => labelled.kindOf(unit))}, its slots name ${expected.map((unit) => labelled.kindOf(unit))}`);
		}
	}
	expect(words).toBeGreaterThan(0);
	expect(differing).toEqual([]);
}, 120_000);
