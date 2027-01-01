import { createEngine } from '@semmetree/common';
import { describe, expect, it } from 'vitest';
import { loadCorpusEntries } from '../../src/validate/common.ts';
import { calleeOf, GRAMMARS, isNode, outcomeOf, refusals, written, type Builder, type Call, type Node, type Root } from './typed-calls.ts';

describe.each(GRAMMARS)('a builder given one node of another kind (%s)', (grammar) => {
	it.each(['compileTimeOnly', 'runtime'] as const)('holds it, and drops it never; what it gives back, the types refuse and the structure check throws for (%s)', async (verifyStructure) => {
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
		const returned: (readonly [builder: string, given: string])[] = [];
		const dropped: (readonly [builder: string, given: string])[] = [];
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
				if (made === node) returned.push([calleeOf(name), given]);
				else if (!text.includes(written(String(node)))) dropped.push([calleeOf(name), given]);
			}
		}
		expect(dropped).toEqual([]);
		if (verifyStructure === 'runtime') return expect(returned).toEqual([]);
		const calls = returned.map(([builder, given]): Call => ({ what: `${builder}(<${given}>)`, text: `build.${builder}(null as never as T.${given}.Bound);`, build: () => undefined }));
		const refused = refusals(grammar, calls);
		expect(calls.filter((call) => !refused.has(call)).map(({ what }) => what)).toEqual([]);
	}, 240_000);

	it.each(['object', 'arena'] as const)('takes as its own every node its guard takes, a form of a choice among them (%s storage)', async (nodeStorage) => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using engine = await createEngine(lang, { nodeStorage, verifyStructure: 'runtime' });
		const names = new Map(Object.entries(engine.kinds as unknown as Record<string, number>).map(([name, kind]) => [kind, name]));
		const builders = engine.build as unknown as Record<string, Builder | undefined>;
		const guards = Object.entries(engine.is as unknown as Record<string, ((node: Node) => boolean) | undefined>).filter(([name, guard]) => typeof guard === 'function' && typeof builders[name] === 'function');
		const refused = new Set<string>();
		let taken = 0;
		for (const entry of loadCorpusEntries(grammar)) {
			const root = engine.parse(entry.source) as unknown as Root;
			for (const node of [root, ...root.$query().$descendants]) {
				for (const [name, guard] of guards) {
					if (guard!(node) !== true) continue;
					taken++;
					const outcome = outcomeOf(() => builders[name]!(node as never));
					if (outcome.includes('a node of its own kind')) refused.add(`${name}: ${names.get(node.$type)} ${outcome}`);
				}
			}
		}
		expect(taken).toBeGreaterThan(0);
		expect([...refused]).toEqual([]);
	}, 240_000);
});
