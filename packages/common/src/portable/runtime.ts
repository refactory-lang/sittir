import type { Engine, LanguageAPI, PortableStructure, TriviaFacts } from '@sittir/types';
import { inLanguage } from '../language.ts';
import { portableBuilder } from './build.ts';
import { builtReadsAs, classifierOf, factsOf, modifierHolders, modifierHolds, otherTested, portableTextOf, readSlots, readsAs, slotsOf } from './classify.ts';
import { languageGuardOf, type PortableLanguage } from './language-guard.ts';
import { portableReader, type PortableCarried } from './read.ts';
import { portableTrees, type LanguageGuard, type PortableGuardTree } from './tree.ts';
import { vocabularyAliasPaths, vocabularyModifiers, vocabularyNamespaces, vocabularyPaths } from './vocabulary-paths.ts';

const flagOf = new Map<string, readonly [path: string, flag: string]>(vocabularyModifiers.map(([path, segment, flag]) => [`${path}.${segment}`, [path, flag]]));

const runtimeTrees = new WeakMap<PortableLanguage, PortableGuardTree<string, LanguageGuard>>();

export function portableRuntimeTree(language: PortableLanguage): PortableGuardTree<string, LanguageGuard> {
	let tree = runtimeTrees.get(language);
	if (tree === undefined) {
		const ofLanguage = inLanguage(language);
		const guardOf = (leaf: string): LanguageGuard => {
			const flagged = flagOf.get(leaf);
			if (flagged === undefined) return languageGuardOf(language, ofLanguage, (rows, value) => readsAs(rows, leaf, value));
			const [path, flag] = flagged;
			return languageGuardOf(language, ofLanguage, (rows, value) => readsAs(rows, path, value) && modifierHolds(rows, value, flag));
		};
		runtimeTrees.set(language, (tree = portableTrees<string, LanguageGuard, string>([...vocabularyPaths, ...flagOf.keys()], vocabularyNamespaces, vocabularyAliasPaths, guardOf).is));
	}
	return tree;
}

export interface PortableRuntime<API extends LanguageAPI> {
	readonly engine: Engine<API, 'strict'>;
	readonly is: PortableGuardTree<string, LanguageGuard>;
	readonly build: (structure: PortableStructure) => unknown;
	readonly read: (node: { readonly $type: number } | number, carried?: PortableCarried) => unknown;
}

export async function portableRuntime<API extends LanguageAPI>(engine: Engine<API, 'strict'>): Promise<PortableRuntime<API>> {
	const { language, portable: rows } = engine;
	const trivia: TriviaFacts = engine.trivia;
	const hooks = await language.load();
	if (rows === undefined || hooks.portableBuild === undefined) throw new Error(`language "${language.name}" has no portable surface: its grammar has no bindings`);
	const table = await hooks.portableBuild();
	const build = portableBuilder({
		language: language.name,
		table,
		builders: engine.build,
		kindName: (kind) => trivia.kindName(kind),
		readsAs: (path, node) => builtReadsAs(rows, path, node)
	});
	const read = portableReader({
		language: language.name,
		table,
		kindName: (kind) => trivia.kindName(kind),
		classify: classifierOf(rows),
		factsOf: (node, container) => factsOf(rows, node, container),
		modifierHolds: (value, flag) => modifierHolds(rows, value, flag),
		modifiersOf: (kind) => Object.keys(rows.modifiers[kind] ?? {}),
		textOf: (value) => portableTextOf(rows, value),
		slotsOf: (node) => slotsOf(rows, node),
		readSlots: (node, path, flags) => readSlots(rows, node, path, flags),
		otherTested: (node, path) => otherTested(rows, node, path),
		modifierHolders: (node, flags) => modifierHolders(rows, node, flags)
	});
	return Object.freeze({ engine, is: portableRuntimeTree(language), build, read });
}
