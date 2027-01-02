import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import python from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
type Storage = (typeof STORAGES)[number];
const engines = {
	object: await sharedEngine(() => createEngine(python, { nodeStorage: 'object' })),
	arena: await sharedEngine(() => createEngine(python, { nodeStorage: 'arena' }))
};

const SOURCE = 'def f(a):\n    return a\n\nclass C:\n    pass\n';

const TREES: Record<string, (holder: (typeof engines)[Storage]) => object> = {
	parsed: (holder) => holder.parse(SOURCE),
	edited: (holder) => {
		const root = holder.parse(SOURCE) as any;
		root.$update((draft: any) => void draft.statements.push(holder.build.returnStatement('p')));
		return root;
	},
	built: (holder) => holder.build.returnStatement(holder.build.identifier('a')),
	'built around a parsed part': (holder) => holder.build.returnStatement((holder.parse('x = f(a)\n') as any).$query().$descendants.ofType(holder.kinds.Call).find() as never)
};

const shown = (hit: unknown): string => (typeof hit === 'number' ? `#${hit}` : String((hit as { $render(): unknown }).$render()));

describe.each(Object.entries(TREES))('a query of a %s tree', (_, made) => {
	const pairs = STORAGES.flatMap((holder) => STORAGES.map((asker) => ({ holder, asker })));

	it.each(pairs)('from an $holder engine, asked by an $asker one, answers as its own engine does', ({ holder, asker }) => {
		const node = made(engines[holder]);
		const walked = (engine: (typeof engines)[Storage]) => {
			const facet = engine.query(node as never) as any;
			return { children: [...facet.$children].map(shown), descendants: [...facet.$descendants].map(shown) };
		};
		expect(walked(engines[asker])).toEqual(walked(engines[holder]));
	});
});
