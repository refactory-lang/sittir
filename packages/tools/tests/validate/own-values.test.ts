import { createEngine } from '@sittir/common';
import { describe, expect, it } from 'vitest';
import { loadCorpusEntries } from '../../src/validate/common.ts';
import { calleeOf, GRAMMARS, slotsOf, type Builder, type Root } from './typed-calls.ts';

const written = (text: string): string => text.replace(/\s+/g, '');

/** What `print` writes, without its spacing, or the error it throws. */
const outcomeOf = (print: () => unknown): string => {
	try {
		return written(String(print()));
	} catch (error) {
		return `throws: ${(error as Error).message.slice(0, 120)}`;
	}
};

describe.each(GRAMMARS.flatMap((grammar) => (['object', 'arena'] as const).map((nodeStorage) => ({ grammar, nodeStorage }))))('a list slot set to its own value ($grammar, $nodeStorage storage)', ({ grammar, nodeStorage }) => {
	it('prints what the node prints, or what its builder makes of all its values', async () => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using engine = await createEngine(lang, { nodeStorage });
		const names = new Map(Object.entries(engine.kinds as unknown as Record<string, number>).map(([name, kind]) => [kind, name]));
		const builders = engine.build as unknown as Record<string, Builder | undefined>;
		const changed = new Map<string, string>();
		let lists = 0;
		for (const entry of loadCorpusEntries(grammar)) {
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
		expect([...changed.values()]).toEqual([]);
	}, 240_000);
});
