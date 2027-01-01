import { createEngine } from '@semmetree/common';
import { describe, expect, it } from 'vitest';
import { loadCorpusEntries } from '../../src/validate/common.ts';

const GRAMMARS = ['python', 'rust', 'typescript', 'go', 'java', 'csharp', 'scm', 'regex'] as const;

type Setter = (...items: unknown[]) => unknown;
type Node = Record<string, unknown> & { readonly $type: number; readonly $with?: Record<string, Setter> };
const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && typeof (value as Node).$type === 'number';

interface ListSetter {
	readonly name: string;
	readonly key: string;
	readonly node: Node;
}

function listSetters(roots: readonly Node[], kindName: (kind: number) => string): readonly ListSetter[] {
	const found = new Map<string, ListSetter>();
	const visit = (value: unknown): void => {
		if (Array.isArray(value)) return value.forEach(visit);
		if (!isNode(value)) return;
		for (const key of Object.keys(value.$with ?? {})) {
			if (typeof value.$with![key] !== 'function' || typeof value[key] !== 'function') continue;
			const held = (value[key] as () => unknown)();
			const name = `${kindName(value.$type)}.${key}`;
			if (Array.isArray(held) && held.length > 0 && !found.has(name)) found.set(name, { name, key, node: value });
			visit(held);
		}
	};
	roots.forEach(visit);
	return [...found.values()];
}

describe.each(GRAMMARS)('a setter of a slot that holds many (%s)', (grammar) => {
	it.each(['object', 'arena'] as const)('does with an array what it does with its items, on a parsed and on a built node (%s storage)', async (nodeStorage) => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using engine = await createEngine(lang, { nodeStorage });
		const names = new Map(Object.entries(engine.kinds as unknown as Record<string, number>).map(([name, kind]) => [kind, name]));
		const setters = listSetters(
			loadCorpusEntries(grammar).map((entry) => engine.parse(entry.source) as unknown as Node),
			(kind) => names.get(kind) ?? String(kind)
		);
		const outcome = (set: () => unknown): string => {
			try {
				return String(engine.render(set() as never));
			} catch {
				return 'refused';
			}
		};
		const differing: string[] = [];
		for (const { name, key, node } of setters) {
			const items = (node[key] as () => readonly unknown[])();
			const built = node.$with![key]!(...items) as Node;
			for (const [origin, target] of [['parsed', node], ['built', built]] as const) {
				for (const given of [items, []]) {
					const spread = outcome(() => target.$with![key]!(...given));
					const array = outcome(() => target.$with![key]!(given));
					if (array !== spread) differing.push(`${name}, ${origin}, ${given.length === 0 ? 'none' : 'its own'}: spread ${JSON.stringify(spread)}, array ${JSON.stringify(array)}`);
				}
			}
		}
		expect(setters.length).toBeGreaterThan(0);
		expect(differing).toEqual([]);
	}, 120_000);
});
