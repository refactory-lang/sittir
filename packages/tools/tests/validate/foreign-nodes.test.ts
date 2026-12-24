import { createEngine } from '@sittir/common';
import { describe, expect, it } from 'vitest';
import { loadCorpusEntries } from '../../src/validate/common.ts';
import { calleeOf, GRAMMARS, isNode, written, type Builder, type Node, type Root } from './typed-calls.ts';

describe.each(GRAMMARS)('a builder given one node of another kind (%s)', (grammar) => {
	it.each(['compileTimeOnly', 'runtime'] as const)('holds it or throws, and never returns or drops it (%s)', async (verifyStructure) => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using engine = await createEngine(lang, { nodeStorage: 'object', verifyStructure });
		const kinds = engine.kinds as unknown as Record<string, number>;
		const names = new Map(Object.entries(kinds).map(([name, kind]) => [kind, name]));
		const builders = engine.build as unknown as Record<string, Builder | undefined>;
		const guards = engine.is as unknown as Record<string, ((node: Node) => boolean) | undefined>;
		const nodes = new Map<string, Node>();
		for (const entry of loadCorpusEntries(grammar)) {
			const root = engine.parse(entry.source) as unknown as Root;
			for (const node of [root, ...root.$query().$descendants]) {
				const name = isNode(node) ? names.get(node.$type) : undefined;
				if (name !== undefined && !nodes.has(name) && written(String(node)) !== '') nodes.set(name, node as Node);
			}
		}
		const returned = new Map<string, string>();
		const dropped = new Map<string, string>();
		for (const name of new Set(names.values())) {
			const build = builders[calleeOf(name)];
			if (typeof build !== 'function') continue;
			for (const [given, node] of nodes) {
				if (guards[calleeOf(name)]?.(node) ?? given === name) continue;
				let made: Node;
				let text: string;
				try {
					made = build(node as never) as Node;
					text = written(String(made));
				} catch {
					continue;
				}
				if (made === node) returned.set(calleeOf(name), given);
				else if (!text.includes(written(String(node)))) dropped.set(calleeOf(name), given);
			}
		}
		expect({ returned: [...returned], dropped: [...dropped] }).toEqual({ returned: [], dropped: [] });
	}, 240_000);
});
