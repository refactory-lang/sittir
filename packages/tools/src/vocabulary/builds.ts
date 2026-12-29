import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { bindingsPath, compositionOf, composedFeatures, type VocabularySource, byCodepoint } from '@sittir/codegen/bindings';
import { allGrammars, grammarPackageDir } from '@sittir/codegen/grammars';
import type { GrammarName } from '@sittir/model/grammars';
import { composes, type Plan } from './plan.ts';

export interface LanguageBuilds {
	readonly grammar: GrammarName;
	readonly features: ReadonlySet<string>;
	readonly paths: ReadonlySet<string>;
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

function pathsBuilt(tree: object, at: string): string[] {
	return Object.entries(tree).flatMap(([segment, held]) => {
		const path = at === '' ? segment : `${at}.${segment}`;
		return [...(typeof held === 'function' ? [path] : []), ...pathsBuilt(held as object, path)];
	});
}

export async function languageBuilds(source: VocabularySource): Promise<readonly LanguageBuilds[]> {
	const featuresOf = composedFeatures(source);
	const bound = allGrammars().filter((grammar) => existsSync(bindingsPath(grammar)) && source.compositions.has(compositionOf(grammar)));
	return Promise.all(
		bound.map(async (grammar) => {
			const module = (await import(pathToFileURL(join(grammarPackageDir(grammar), 'src', 'portable', 'build.ts')).href)) as { readonly portableBuild: object };
			return { grammar, features: featuresOf(compositionOf(grammar)), paths: new Set(pathsBuilt(module.portableBuild, '')) };
		})
	);
}

export function withheldBuilds(p: Plan, languages: readonly LanguageBuilds[]): readonly WithheldBuild[] {
	return [...p.kinds.values()]
		.sort((a, b) => byCodepoint(a.path, b.path))
		.flatMap((kind) => {
			const holding = languages.filter((language) => composes(language.features, kind));
			const lacking = holding.filter((language) => !language.paths.has(kind.path)).map((language) => language.grammar);
			return lacking.length === 0 ? [] : [{ path: kind.path, lacking, builtByAny: lacking.length < holding.length }];
		});
}

export function withheldReport(withheld: readonly WithheldBuild[], languages: readonly LanguageBuilds[]): WithheldReport {
	const builds = (language: LanguageBuilds, path: string): boolean => [...language.paths].some((built) => built.startsWith(`${path}.`));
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
