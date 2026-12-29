import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import type { AnyUntypedNode, Language, PortableLanguageAPI } from '@sittir/types';
import { loadCorpusEntries } from '../../src/validate/common.ts';
import csharp from '../../../csharp/src/index.ts';
import go from '../../../go/src/index.ts';
import java from '../../../java/src/index.ts';
import python from '../../../python/src/index.ts';
import rust from '../../../rust/src/index.ts';
import typescript from '../../../typescript/src/index.ts';

type Guard = ((value: unknown) => boolean) & Readonly<Record<string, unknown>>;

function guardsUnder(tree: object, at: string): readonly (readonly [path: string, guard: Guard])[] {
	return Object.entries(tree).flatMap(([segment, guard]) => {
		const path = at === '' ? segment : `${at}.${segment}`;
		return [[path, guard as Guard] as const, ...guardsUnder(guard as object, path)];
	});
}

const nodeOf = (value: unknown): value is AnyUntypedNode => typeof value === 'object' && value !== null && typeof (value as { $type?: unknown }).$type === 'number';

async function compared(language: Language<PortableLanguageAPI>): Promise<{ readonly disagreements: readonly string[]; readonly nodes: number }> {
	using strict = await createEngine(language, { api: 'strict' });
	using engine = await createEngine(language, { api: 'portable' });
	const guards = guardsUnder(engine.is as object, '');
	const found = new Set<string>();
	let nodes = 0;
	const compare = (node: AnyUntypedNode): void => {
		const structure = engine.project(node) as unknown;
		if (typeof structure !== 'object' || structure === null || !('$path' in structure)) return;
		const answers = guards.map(([path, guard]) => [path, guard(node), guard(structure)] as const);
		if (!answers.some(([, ofNode]) => ofNode)) return;
		nodes++;
		for (const [path, ofNode, ofStructure] of answers) if (ofNode !== ofStructure) found.add(`${path} on ${(structure as { $path: string }).$path}: node ${ofNode}`);
	};
	for (const { source } of loadCorpusEntries(language.name)) {
		const root = strict.parse(source) as unknown as AnyUntypedNode & { $query(): { readonly $descendants: Iterable<unknown> } };
		compare(root);
		for (const node of root.$query().$descendants) if (nodeOf(node)) compare(node);
	}
	return { disagreements: [...found].sort(), nodes };
}

// A node no guard holds for is a wrapper, whose structure is the read of what it holds; that node is compared itself.
describe('a guard answers the same for a node and for its structure', () => {
	it.each([csharp, go, java, python, rust, typescript] as unknown as Language<PortableLanguageAPI>[])(
		'$name',
		async (language) => {
			const { disagreements, nodes } = await compared(language);
			expect(nodes).toBeGreaterThan(500);
			expect(disagreements).toEqual([]);
		},
		300_000
	);
});
