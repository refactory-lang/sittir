// An edit of one leaf changes no hit but that leaf. So a query over an edited
// tree returns what the native walk returned over the tree as it was read: the
// same kinds and texts in the same order, one text apart. Checked with the
// parts that stand as read searched natively, and with every node walked here.
import { expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { allGrammars } from '@semmetree/codegen/grammars';
import { treeOf } from '../../common/src/tree-token.ts';
import { languageByName } from '../src/languages.ts';
import { loadCorpusEntries } from '../src/validate/common.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Way = 'native parts' | 'every node here';

const lineOf = (hit: any): string => (typeof hit === 'number' ? String(hit) : `${hit.$type} ${typeof hit.$text === 'function' ? hit.$text() : ''}`);
const linesOf = (root: any): readonly string[] => Array.from(root.$query().$descendants, lineOf);

const CASES = allGrammars().flatMap((grammar) => (['object', 'arena'] as const).map((nodeStorage) => [grammar, nodeStorage] as const));

it.each(CASES)('%s, %s storage: a query over an edited tree returns the hits of the tree as read, the edited leaf apart', async (grammar, nodeStorage) => {
	using engine: any = await createEngine(await languageByName(grammar), { nodeStorage });
	const differing: string[] = [];
	let edited = 0;
	for (const { name, source } of loadCorpusEntries(grammar)) {
		const read = engine.parse(source);
		if (typeof read.$query !== 'function') continue;
		const lines = linesOf(read);
		const leaves = [...read.$query().$descendants].flatMap((hit: any, at) => (typeof hit === 'object' && typeof hit.$query !== 'function' && typeof hit.$update === 'function' && /^[a-z]+$/.test(hit.$text()) ? [at] : []));
		for (const at of new Set([leaves[0], leaves[leaves.length >> 1], leaves.at(-1)])) {
			if (at === undefined) continue;
			for (const way of ['native parts', 'every node here'] as const satisfies readonly Way[]) {
				const root = engine.parse(source);
				const { query } = treeOf(root)!;
				const { descendantsOfEach } = query!;
				Object.assign(query!, { descendantsOfEach: way === 'every node here' ? undefined : descendantsOfEach });
				const leaf = [...root.$query().$descendants][at] as any;
				const text = `${leaf.$text()}x`;
				try {
					leaf.$update((draft: any) => void (draft.text = text));
				} catch {
					continue;
				}
				edited++;
				const expected = lines.with(at, `${leaf.$type} ${text}`);
				const found = linesOf(root);
				Object.assign(query!, { descendantsOfEach });
				const apart = found.findIndex((line, i) => line !== expected[i]);
				if (apart >= 0 || found.length !== expected.length) differing.push(`${name}, ${way}, leaf ${at}: ${found.length} hits for ${expected.length}, first apart at ${apart}: ${found[apart]} for ${expected[apart]}`);
			}
		}
	}
	expect(differing.slice(0, 10)).toEqual([]);
	expect(edited).toBeGreaterThan(0);
}, 120_000);
