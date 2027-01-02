// Every edit of every python block in the corpus that changes what its range of
// the source holds without writing its contents anew: a comment added on either
// side, its comments removed, the block replaced, its first statement replaced,
// and a flag of the definition around it toggled. Each prints a file with a
// built statement put at its end, which stands in column 0 only where every
// indent the print opened was closed, in both storages.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';
import python from '../../python/src/index.ts';
import { loadCorpusEntries } from '../src/validate/common.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(python, { nodeStorage })) })));

type Edit = (node: any) => void;

describe.each(engines)('a built statement behind an edited corpus block ($nodeStorage storage)', ({ engine: held }) => {
	const engine = held as any;
	const made = () => engine.build.returnStatement('p');
	const isBlock = (node: any): boolean => /block|suite/i.test(String(engine.kinds[node.$type]));
	/** The slot of `node` that holds a block with an indent of its own. */
	const blockSlot = (node: any): string | undefined =>
		['consequence', 'body'].find((name) => typeof node[name] === 'function' && engine.kinds[node[name]()?.$type] === 'SuiteBlock');
	const hasComments = (node: any): boolean => (node.$trivia.leading()?.length ?? 0) + (node.$trivia.trailing()?.length ?? 0) > 0;

	/** The edits that apply to `node`, by name. */
	const editsOf = (node: any): [string, Edit][] => {
		const edits: [string, Edit][] = [];
		if (isBlock(node)) {
			edits.push(['adds a leading comment', (it) => it.$update((draft: any) => void draft.$trivia.leading.push('# c'))]);
			edits.push(['adds a trailing comment', (it) => it.$update((draft: any) => void draft.$trivia.trailing.push('# c'))]);
			if (hasComments(node)) edits.push(['removes its comments', (it) => it.$update((draft: any) => void Object.assign(draft.$trivia, { leading: [], trailing: [] }))]);
			if (typeof node.block === 'function') edits.push(['replaces its first statement', (it) => it.$update((draft: any) => void (draft.block[0] = made()))]);
		}
		const slot = blockSlot(node);
		if (slot !== undefined) {
			edits.push(['replaces its block', (it) => it.$update((draft: any) => void (draft[slot] = engine.build.suiteBlock(made())))]);
			edits.push(['comments its block', (it) => it[slot]().$update((draft: any) => void draft.$trivia.leading.push('# c'))]);
		}
		if (typeof node.$with?.async === 'function') edits.push(['toggles async', (it) => it.$update((draft: any) => void (draft.async = !draft.async))]);
		return edits;
	};

	it(
		'stands in column 0',
		() => {
			const deep: string[] = [];
			let edited = 0;
			for (const { name, source } of loadCorpusEntries('python')) {
				const parse = () => {
					const root = engine.parse(source);
					return { root, nodes: [...root.$query().$descendants].filter((node: any) => typeof node === 'object' && typeof node.$update === 'function') };
				};
				const first = engine.parse(source);
				if (first.$errors.length > 0 || typeof first.$query !== 'function') continue;
				const planned = parse().nodes.flatMap((node: any, at: number) => editsOf(node).map(([label, edit]) => ({ at, label, edit })));
				for (const { at, label, edit } of planned) {
					const { root, nodes } = parse();
					edit(nodes[at]);
					root.$update((draft: any) => void draft.statements.push(made()));
					const printed = String(engine.render(root));
					edited++;
					if (!printed.trimEnd().split('\n').at(-1)!.startsWith('return p')) deep.push(`${name}: ${label} at node ${at}`);
				}
			}
			expect(edited).toBeGreaterThan(1000);
			expect(deep).toEqual([]);
		},
		FULL_PIPELINE_TIMEOUT
	);
});
