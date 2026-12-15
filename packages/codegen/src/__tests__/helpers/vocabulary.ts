import type { Vocabulary } from '../../bindings/vocabulary.ts';

export const EMPTY_VOCABULARY: Vocabulary = {
	kinds: new Map(),
	namespaces: new Set(), aliases: [],
	shortened: new Set(),
	flags: new Set(),
	synonyms: { levels: new Map(), flags: new Map() },
	slots: () => new Map(),
	featuresOf: () => new Set(),
	composedAs: () => EMPTY_VOCABULARY
};

export const flagVocabulary = (...flags: readonly string[]): Vocabulary => {
	const built: Vocabulary = {
		...EMPTY_VOCABULARY,
		flags: new Set(flags),
		slots: () => new Map(flags.map((flag) => [flag, { optional: true, flag: true }])),
		composedAs: () => built
	};
	return built;
};
