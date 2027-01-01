import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import type { AnyUntypedNode, Language, PortableLanguageAPI } from '@semmetree/types';
import { aliasTargets, portableKindOfPath, readVocabularySource, VOCABULARY_DIR } from '@semmetree/codegen/bindings';
import { loadCorpusEntries } from '../../src/validate/common.ts';
import { plan } from '../../src/vocabulary/plan.ts';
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

const under = (path: string, at: string): boolean => path === at || path.startsWith(`${at}.`);

async function compared(language: Language<PortableLanguageAPI>): Promise<{ readonly disagreements: readonly string[]; readonly escapes: readonly string[]; readonly nodes: number }> {
	const { aliases } = plan(await readVocabularySource(VOCABULARY_DIR));
	using strict = await createEngine(language, { api: 'strict' });
	using engine = await createEngine(language, { api: 'portable' });
	const guards = guardsUnder(engine.is as object, '');
	const found = new Set<string>();
	const escaped = new Set<string>();
	const namedExactly = guards.filter(([path]) => [path, ...aliasTargets(path, aliases)].every((at) => under(portableKindOfPath(at), path)));
	let nodes = 0;
	const compare = (node: AnyUntypedNode): void => {
		const structure = engine.project(node) as unknown;
		if (typeof structure !== 'object' || structure === null || !('$path' in structure)) return;
		const { $path } = structure as { readonly $path: string };
		for (const [path, guard] of namedExactly) if (under($path, path) && !guard(structure)) escaped.add(`${path} refuses ${$path}`);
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
	return { disagreements: [...found].sort(), escapes: [...escaped].sort(), nodes };
}

const LANGUAGES = [csharp, go, java, python, rust, typescript] as unknown as Language<PortableLanguageAPI>[];

const entryAt = (tree: unknown, path: string): { readonly $path?: string; readonly $namespace?: string } | undefined =>
	path.split('.').reduce<any>((entry, segment) => entry?.[segment], tree);

describe('a contract’s guard and kind are on every language’s surface', () => {
	it.each(LANGUAGES)(
		'$name, at every path of the contract’s tree, whether or not it reads the path',
		async (language) => {
			const { kinds, aliases } = plan(await readVocabularySource(VOCABULARY_DIR));
			const tree = new Set([...kinds.keys(), ...aliases.map((alias) => alias.path)].flatMap((path) => path.split('.').map((_, i, segments) => segments.slice(0, i + 1).join('.'))));
			using engine = await createEngine(language, { api: 'portable' });
			const guards = new Map(guardsUnder(engine.is as object, ''));
			expect([...tree].filter((path) => typeof guards.get(path) !== 'function')).toEqual([]);
			const stated = (path: string) => (kinds.has(path) ? entryAt(engine.kinds, path)?.$path : entryAt(engine.kinds, path)?.$namespace);
			expect([...tree].filter((path) => stated(path) !== path)).toEqual([]);
		},
		60_000
	);
});

// A node no guard holds for is a wrapper, whose structure is the read of what it holds; that node is compared itself.
describe('a structure answers a guard by its $path, on every surface', () => {
	it.each(LANGUAGES)('$name holds for a structure at every path of the vocabulary', async (language) => {
		const vocabulary = plan(await readVocabularySource(VOCABULARY_DIR));
		using engine = await createEngine(language, { api: 'portable' });
		const guards = guardsUnder(engine.is as object, '');
		expect(guards.filter(([path, guard]) => vocabulary.kinds.has(path) && !guard({ $path: path })).map(([path]) => path)).toEqual([]);
		expect(guards.length).toBeGreaterThan(1000);
	});

	it("takes what an alias places under a path from the guard's own language", async () => {
		using ofRust = await createEngine(rust as unknown as Language<PortableLanguageAPI>, { api: 'portable' });
		using ofPython = await createEngine(python as unknown as Language<PortableLanguageAPI>, { api: 'portable' });
		const expression = (engine: typeof ofRust): Guard => (engine.is as unknown as { readonly expression: Guard }).expression;
		expect([expression(ofRust)({ $path: 'statement.if' }), expression(ofPython)({ $path: 'statement.if' })]).toEqual([true, false]);
	});
});

describe('a guard answers the same for a node and for its structure', () => {
	it.each(LANGUAGES)(
		'$name',
		async (language) => {
			const { disagreements, escapes, nodes } = await compared(language);
			expect(nodes).toBeGreaterThan(500);
			expect(disagreements).toEqual([]);
			// A contract's types rule these structures out where the guard fails, so it has to hold for every one.
			expect(escapes).toEqual([]);
		},
		300_000
	);
});
