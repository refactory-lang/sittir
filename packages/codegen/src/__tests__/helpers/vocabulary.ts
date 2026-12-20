import type { Vocabulary } from '../../bindings/vocabulary.ts';

export const EMPTY_VOCABULARY: Vocabulary = {
	kinds: new Map(),
	namespaces: new Set(), aliases: [],
	shortened: new Set(),
	subNamespaces: new Set(),
	modifiers: new Set(),
	synonyms: { levels: new Map(), modifiers: new Map() },
	slots: () => new Map(),
	featuresOf: () => new Set(),
	composedAs: () => EMPTY_VOCABULARY
};

export const modifierVocabulary = (...flags: readonly string[]): Vocabulary => {
	const built: Vocabulary = {
		...EMPTY_VOCABULARY,
		modifiers: new Set(flags),
		slots: () => new Map(flags.map((flag) => [flag, { optional: true, modifier: true }])),
		composedAs: () => built
	};
	return built;
};
