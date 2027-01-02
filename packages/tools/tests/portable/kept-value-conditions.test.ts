import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { compositionOf, kindModifiersOf, pathValueName, readVocabulary, VOCABULARY_DIR } from '@semmetree/codegen/bindings';
import { loadCorpusEntries } from '@semmetree/codegen/corpus';
import { type GrammarName, PORTABLE_TABLE_FILE } from '@semmetree/model/grammars';
import { modifiersByPath, type PortableBuildTable } from '@semmetree/model/portable-table';
import type { Language, PortableLanguageAPI } from '@semmetree/types';
import { languageByName } from '../../src/languages.ts';
import { generatedTable } from '../../src/vocabulary/builds.ts';

const LANGUAGES: readonly GrammarName[] = ['csharp', 'go', 'java', 'python', 'rust', 'typescript'];
const STORAGES = ['object', 'arena'] as const;
const LONGEST_SOURCE = 4_000;

const FROM_THE_CONTAINER: Partial<Record<GrammarName, readonly string[]>> = {
	python: ['class', 'private_name', 'static'].map((name) => `declaration.member.method.${name}`)
};

const at = (from: any, path: string): any => path.split('.').reduce((held, name) => held?.[name], from);

const vocabulary = await readVocabulary(VOCABULARY_DIR);

describe.each(LANGUAGES.flatMap((grammar) => STORAGES.map((storage) => [grammar, storage] as const)))('a condition on a value the path keeps in %s, in %s storage', async (grammar, nodeStorage) => {
	const language = (await languageByName(grammar as string)) as Language<PortableLanguageAPI>;
	const engine: any = await createEngine(language, { nodeStorage });
	afterAll(() => engine.dispose());
	const kinds = kindModifiersOf(vocabulary.composedAs(compositionOf(grammar)), modifiersByPath(generatedTable<PortableBuildTable>(grammar, PORTABLE_TABLE_FILE)));
	const asked = [...kinds].flatMap(([kind, { values }]) => {
		const beneath = [...kinds.keys()].filter((other) => other === kind || other.startsWith(`${kind}.`));
		return values.map(pathValueName).map((name) => ({
			kind,
			name,
			guards: beneath.map((other) => at(engine.is.portable, `${other}.${name}`)).filter((guard) => typeof guard === 'function')
		}));
	});
	const where = (view: any, name: string): any[] | undefined => {
		try {
			return [...view.where((node: any) => node.is(name))];
		} catch (error) {
			if (!/depends on the node's context/.test(String(error))) throw error;
			return undefined;
		}
	};

	it('finds the nodes the guards of that value hold for, each value of each kind', () => {
		const wrong = new Set<string>();
		const [found, contextual] = [new Set<string>(), new Set<string>()];
		for (const { source } of loadCorpusEntries(grammar)) {
			if (source.length > LONGEST_SOURCE) continue;
			const nodes = engine.parse(source).$query().$descendants;
			const views = new Map<string, { readonly view: any; readonly all: readonly any[] }>();
			for (const { kind, name, guards } of asked) {
				if (!views.has(kind)) {
					const view = nodes.ofType(at(engine.kinds.portable, kind));
					views.set(kind, { view, all: [...view] });
				}
				const { view, all } = views.get(kind)!;
				if (all.length === 0) continue;
				const expected = all.filter((node) => guards.some((guard) => guard(node)));
				const taken = where(view, name);
				if (taken === undefined) contextual.add(`${kind}.${name}`);
				else if (taken.length !== expected.length || taken.some((node, i) => node.$render() !== expected[i].$render())) wrong.add(`${kind}.${name}: ${taken.length} for ${expected.length} in ${JSON.stringify(source.slice(0, 120))}`);
				else if (expected.length > 0) found.add(`${kind}.${name}`);
			}
		}
		expect([...wrong]).toEqual([]);
		expect([...contextual].sort()).toEqual(FROM_THE_CONTAINER[grammar] ?? []);
		if (FROM_THE_CONTAINER[grammar] === undefined) expect(found.size).toBeGreaterThan(3);
	});
});

interface Access {
	readonly source: string;
	readonly kind: string;
	readonly finds: Readonly<Record<string, readonly string[]>>;
}

const ACCESS: Readonly<Record<'csharp' | 'java' | 'rust' | 'typescript', Access>> = {
	csharp: {
		source: 'class C {\n  void none() {}\n  private void own() {}\n  private protected void kin() {}\n  protected void sub() {}\n  protected internal void near() {}\n  internal void here() {}\n  public static void all() {}\n}\n',
		kind: 'declaration.member.method',
		finds: {
			private: ['own', 'kin'],
			'private.protected': ['kin'],
			protected: ['sub', 'near'],
			'protected.internal': ['near'],
			public: ['here', 'all'],
			'public.internal': ['here'],
			static: ['all']
		}
	},
	java: {
		source: 'class C {\n  void none() {}\n  private void own() {}\n  protected void near() {}\n  public static void all() {}\n  public native void away();\n}\n',
		kind: 'declaration.member.method',
		finds: { private: ['own'], protected: ['near'], 'protected.internal': ['near'], public: ['all', 'away'], static: ['all'], extern: ['away'] }
	},
	rust: {
		source: 'impl C {\n  fn none(&self) {}\n  pub(self) fn own(&self) {}\n  pub(crate) fn here(&self) {}\n  pub(in crate::a) fn near(&self) {}\n  pub fn all() {}\n}\n',
		kind: 'declaration.member.method',
		finds: { private: ['own'], public: ['here', 'near', 'all'], 'public.internal': ['here'], 'public.restricted': ['near'], static: ['all'] }
	},
	typescript: {
		source: 'class C {\n  none() {}\n  private own() {}\n  protected sub() {}\n  public static all() {}\n}\n',
		kind: 'declaration.member.method',
		finds: { private: ['own'], protected: ['sub'], public: ['all'], static: ['all'] }
	}
};

describe.each(Object.entries(ACCESS).flatMap(([grammar, access]) => STORAGES.map((storage) => [grammar as GrammarName, storage, access] as const)))('the access of a member in %s, in %s storage', async (grammar, nodeStorage, { source, kind, finds }) => {
	const engine: any = await createEngine((await languageByName(grammar as string)) as Language<PortableLanguageAPI>, { nodeStorage });
	afterAll(() => engine.dispose());
	const methods = engine.parse(source).$query().$descendants.ofType(at(engine.kinds.portable, kind));
	const namesIn = (view: any): readonly string[] => [...view].map((node: any) => /(\w+)\(\)|(\w+)\(&self\)/.exec(String(node.$render()))!.slice(1).find(Boolean)!);

	it.each(Object.entries(finds))('%s finds what it says and every narrower access', (name, expected) => {
		expect(namesIn(methods.where((method: any) => method.is(name)))).toEqual(expected);
		expect(namesIn(methods.where((method: any) => method.is(name).not())).toSorted()).toEqual(namesIn(methods).filter((other) => !expected.includes(other)).toSorted());
	});
});
