import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { compositionOf, composedFeatures, portableAmong, type VocabularySource, byCodepoint } from '@semmetree/codegen/bindings';
import { allGrammars, grammarPackageDir, semmetreeDirOf } from '@semmetree/codegen/grammars';
import { type GrammarName, PORTABLE_READ_TABLE_FILE, PORTABLE_TABLE_FILE } from '@semmetree/model/grammars';
import type { PortableReadTable } from '@semmetree/model/portable-read-table';
import { emptyListsKeptApart, type PortableBuildTable } from '@semmetree/model/portable-table';
import { composes, type Plan } from './plan.ts';

export interface LanguagePaths {
	readonly grammar: GrammarName;
	readonly features: ReadonlySet<string>;
	readonly built: ReadonlySet<string>;
	readonly takingText: ReadonlySet<string>;
	readonly emptyListsKeptApart: ReadonlyMap<string, readonly string[]>;
}

export interface WithheldBuild {
	readonly path: string;
	readonly lacking: readonly GrammarName[];
	readonly builtByAny: boolean;
}

export interface UnbuiltPaths {
	readonly refinedOnly: readonly string[];
	readonly unbuilt: readonly string[];
}

export interface WithheldReport {
	readonly builtByNone: UnbuiltPaths;
	readonly builtByOthers: Readonly<Record<string, UnbuiltPaths>>;
}

function functionsUnder(tree: object, at: string): (readonly [path: string, held: (value: unknown) => unknown])[] {
	return Object.entries(tree).flatMap(([segment, held]) => {
		const path = at === '' ? segment : `${at}.${segment}`;
		return [...(typeof held === 'function' ? [[path, held] as const] : []), ...functionsUnder(held as object, path)];
	});
}

export const generatedTable = <T>(grammar: GrammarName, file: string): T => JSON.parse(readFileSync(join(semmetreeDirOf({ dir: grammarPackageDir(grammar) }), file), 'utf8')) as T;

function keptApartBy(grammar: GrammarName): ReadonlyMap<string, readonly string[]> {
	const { paths } = generatedTable<PortableBuildTable>(grammar, PORTABLE_TABLE_FILE);
	return new Map(Object.entries(paths).map(([path, row]) => [path, emptyListsKeptApart(row)]));
}

function fixedTexts(grammar: GrammarName): readonly string[] {
	const table = <T>(file: string): T => generatedTable<T>(grammar, file);
	const claimed = Object.values(table<PortableBuildTable>(PORTABLE_TABLE_FILE).paths).flatMap(({ arms }) => arms.flatMap(({ text }) => (text === undefined ? [] : [text])));
	return [...new Set([...Object.values(table<PortableReadTable>(PORTABLE_READ_TABLE_FILE).fixedText), ...claimed])];
}

async function generated<T>(grammar: GrammarName, module: string): Promise<T> {
	return (await import(pathToFileURL(join(grammarPackageDir(grammar), 'src', 'portable', module)).href)) as T;
}

export const portableIn = async (source: VocabularySource): Promise<readonly GrammarName[]> => (await portableAmong(allGrammars())).filter((grammar) => source.compositions.has(compositionOf(grammar)));

export async function languagePaths(source: VocabularySource): Promise<readonly LanguagePaths[]> {
	const featuresOf = composedFeatures(source);
	const bound = await portableIn(source);
	return Promise.all(
		bound.map(async (grammar) => {
			const { portableBuild } = await generated<{ readonly portableBuild: object }>(grammar, 'build.ts');
			const { portableGuards, portableKinds } = await generated<{ readonly portableGuards: (language: object) => object; readonly portableKinds: object }>(grammar, 'is.ts');
			const { portableStructures } = await generated<{ readonly portableStructures: (is: object, kinds: object) => { readonly is: object } }>(grammar, 'structures.ts');
			const texts = fixedTexts(grammar);
			const takingText = functionsUnder(portableStructures(portableGuards({}), portableKinds).is, '').flatMap(([path, guard]) => (texts.some((text) => guard(text) === true) ? [path] : []));
			return { grammar, features: featuresOf(compositionOf(grammar)), built: new Set(functionsUnder(portableBuild, '').map(([path]) => path)), takingText: new Set(takingText), emptyListsKeptApart: keptApartBy(grammar) };
		})
	);
}

export function keptApartReport(languages: readonly LanguagePaths[]): Readonly<Record<string, readonly string[]>> {
	const found = new Map<string, Set<string>>();
	for (const language of languages)
		for (const [path, slots] of language.emptyListsKeptApart) for (const slot of slots) (found.get(path) ?? found.set(path, new Set()).get(path)!).add(slot);
	return Object.fromEntries([...found].sort(([a], [b]) => byCodepoint(a, b)).map(([path, slots]) => [path, [...slots].sort(byCodepoint)]));
}

export function withheldBuilds(p: Plan, languages: readonly LanguagePaths[]): readonly WithheldBuild[] {
	return [...p.kinds.values()]
		.sort((a, b) => byCodepoint(a.path, b.path))
		.flatMap((kind) => {
			const holding = languages.filter((language) => composes(language.features, kind));
			const lacking = holding.filter((language) => !language.built.has(kind.path)).map((language) => language.grammar);
			return lacking.length === 0 ? [] : [{ path: kind.path, lacking, builtByAny: lacking.length < holding.length }];
		});
}

export function withheldReport(withheld: readonly WithheldBuild[], languages: readonly LanguagePaths[]): WithheldReport {
	const builds = (language: LanguagePaths, path: string): boolean => [...language.built].some((built) => built.startsWith(`${path}.`));
	const split = (paths: readonly string[], refined: (path: string) => boolean): UnbuiltPaths => ({
		refinedOnly: paths.filter(refined),
		unbuilt: paths.filter((path) => !refined(path))
	});
	const byNone = withheld.filter(({ builtByAny }) => !builtByAny).map(({ path }) => path);
	return {
		builtByNone: split(byNone, (path) => languages.some((language) => builds(language, path))),
		builtByOthers: Object.fromEntries(
			languages.map((language) => {
				const lacked = withheld.filter(({ builtByAny, lacking }) => builtByAny && lacking.includes(language.grammar)).map(({ path }) => path);
				return [language.grammar, split(lacked, (path) => builds(language, path))];
			})
		)
	};
}
