import { createEngine } from '@semmetree/common';
import { describe, expect, it } from 'vitest';
import { loadCorpusEntries, loadLanguageForGrammar, treeParser } from '../../src/validate/common.ts';
import { calleeOf, GRAMMARS, outcomeOf, slotsOf, written, type Builder, type Root } from './typed-calls.ts';

/** The record of a list holds one separator, so where a source mixes them, the first one is written throughout: here a line break in place of the last `;`. */
const MIXED_SEPARATORS = new Set(['typescript InterfaceBody.members', 'typescript InterfaceDeclaration.body']);

describe.each(GRAMMARS.flatMap((grammar) => (['object', 'arena'] as const).map((nodeStorage) => ({ grammar, nodeStorage }))))('a list slot set to its own value ($grammar, $nodeStorage storage)', ({ grammar, nodeStorage }) => {
	it('prints what the node prints, or what its builder makes of all its values', async () => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using engine = await createEngine(lang, { nodeStorage });
		const names = new Map(Object.entries(engine.kinds as unknown as Record<string, number>).map(([name, kind]) => [kind, name]));
		const builders = engine.build as unknown as Record<string, Builder | undefined>;
		using parser = treeParser(await loadLanguageForGrammar(grammar));
		const changed = new Map<string, string>();
		let lists = 0;
		for (const entry of loadCorpusEntries(grammar)) {
			using tree = parser.parse(entry.source);
			if (tree.root.hasError) continue;
			const root = engine.parse(entry.source) as unknown as Root;
			for (const node of [root, ...root.$query().$descendants]) {
				const name = names.get(node.$type);
				if (name === undefined) continue;
				const slots = slotsOf(node);
				for (const [key, value] of slots) {
					if (!Array.isArray(value)) continue;
					lists++;
					if (changed.has(`${name}.${key}`)) continue;
					const set = outcomeOf(() => (node.$with![key] as Builder)(value));
					if (set === written(String(node)) || set === outcomeOf(() => builders[calleeOf(name)]?.(Object.fromEntries(slots)))) continue;
					changed.set(`${name}.${key}`, `${name}.${key}: ${String(node).slice(0, 80)} becomes ${set.slice(0, 160)}`);
				}
			}
		}
		expect(lists).toBeGreaterThan(0);
		expect([...changed].flatMap(([slot, text]) => (MIXED_SEPARATORS.has(`${grammar} ${slot}`) ? [] : [text]))).toEqual([]);
	}, 240_000);
});
