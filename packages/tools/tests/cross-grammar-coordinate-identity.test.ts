// Every grammar's addon is its own linked image, so tree ids must come from
// the one owner every addon shares — the engine library's counter — or a rust
// engine and a typescript engine would both mint tree 0 and a coordinate
// read by one could slice the other's unrelated tree. A node read by one
// grammar's engine is refused by another grammar's, naming both languages,
// whether it is rendered or handed to a builder.
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { AnyUntypedNode, TriviaEntry } from '@semmetree/types';
import { createEngine } from '@semmetree/common';
import { writeTrivia } from '../../common/src/sides.ts';
import { languageByName } from '../src/languages.ts';
import { treeIdCounter } from '../src/tree-id-counter.ts';
import { releaseTrackedEngines } from './helpers/track-engines.ts';

vi.mock('@semmetree/common', async (importOriginal) => (await import('./helpers/track-engines.ts')).trackingEngines(await importOriginal<typeof import('@semmetree/common')>()));
afterAll(releaseTrackedEngines);

describe('a coordinate names its tree across grammars', () => {
	it('is refused by an engine of another grammar, naming both, instead of resolved against its own tree', async () => {
		const typescript = await createEngine(await languageByName('typescript'));
		typescript.parse('let decoy = 1;\n');
		const rust = await createEngine(await languageByName('rust'));
		const item = (rust.parse('fn real() {}\n') as unknown as { statements(): AnyUntypedNode[] }).statements()[0]!;
		// @ts-expect-error a rust node is not a typescript node; the engine refuses it at runtime as well
		expect(() => typescript.render(item).toString()).toThrow('cannot render a rust node through a typescript engine');
	});

	it('refuses a parsed node of another grammar as a builder child, naming both languages, the kind and the slot', async () => {
		const typescript = await createEngine(await languageByName('typescript'));
		const rust = await createEngine(await languageByName('rust'));
		const item = rust.parse('fn real() {}\n').statements()[0]!;
		const refusal = 'cannot build a typescript program with a rust node in its statements';
		// @ts-expect-error a rust node is not a typescript statement; the builder refuses it at runtime as well
		expect(() => typescript.build.program({ statements: [item] })).toThrow(refusal);
		const root = typescript.parse('a;\n') as unknown as { $with: { statements(...items: unknown[]): unknown } };
		expect(() => root.$with.statements(item)).toThrow(refusal);
	});

	it('refuses a node another grammar built in a side, naming both languages', async () => {
		const recordEngine = async (grammar: 'rust' | 'typescript') => {
			const engine = await createEngine(await languageByName(grammar), { nodeStorage: 'arena' });
			return engine as unknown as { build: Record<string, (...args: unknown[]) => object> };
		};
		const [rust, typescript] = [await recordEngine('rust'), await recordEngine('typescript')];
		const statement = rust.build.expressionStatement!(rust.build.identifier!('x'));
		const foreign = typescript.build.expressionStatement!(typescript.build.identifier!('y')) as TriviaEntry;
		expect(() => writeTrivia(statement, { trailing: [foreign] })).toThrow('cannot write a typescript node into a side of a rust node');
	});

	it.each(['object', 'arena'] as const)('refuses a comment another grammar parsed in a side, naming both languages: %s', async (storage) => {
		type Sided = { readonly $trivia: { trailing(): readonly unknown[]; with(sides: { readonly trailing: readonly unknown[] }): unknown } };
		type Engine = { parse(source: string): { statements(): readonly unknown[] }; build: Record<string, (...args: unknown[]) => object> };
		const engineOf = async (grammar: 'rust' | 'typescript'): Promise<Engine> => {
			const engine = await createEngine(await languageByName(grammar), { nodeStorage: storage });
			return engine as unknown as Engine;
		};
		const [rust, typescript] = [await engineOf('rust'), await engineOf('typescript')];
		const comment = (typescript.parse('x; /* t */\n').statements()[0] as Sided).$trivia.trailing()[0];
		const built = rust.build.expressionStatement!(rust.build.identifier!('y')) as Sided;
		const parsed = (rust.parse('fn g() {\n    z();\n}\n').statements()[0] as { body(): { statements(): readonly Sided[] } }).body().statements()[0]!;
		const refusal = 'cannot write a typescript node into a side of a rust node';
		expect(() => built.$trivia.with({ trailing: [comment] })).toThrow(refusal);
		expect(() => parsed.$trivia.with({ trailing: [comment] })).toThrow(refusal);
	});

	it('mints every tree id from one counter, whichever grammar parses, and keeps none on globalThis', async () => {
		const sources: Readonly<Record<string, string>> = { python: 'x = 1\n', rust: 'fn a() {}\n' };
		const samples = await Promise.all(Object.entries(sources).map(async ([grammar, source]) => ({ language: await languageByName(grammar), source })));
		expect(await treeIdCounter(samples)).toEqual({ outOfOrder: [] });
	});
});
