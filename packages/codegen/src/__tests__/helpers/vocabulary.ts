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

export const declaredVocabulary = (own: Readonly<Record<string, Readonly<Record<string, boolean>>>>): Vocabulary => {
	const kinds = new Map(
		Object.entries(own).map(([path, slots]) => [path, { name: path, own: new Map(Object.entries(slots).map(([name, modifier]) => [name, { optional: true, modifier }])), parent: undefined, refines: undefined }])
	);
	const built: Vocabulary = {
		...EMPTY_VOCABULARY,
		kinds,
		modifiers: new Set(Object.values(own).flatMap((slots) => Object.entries(slots).flatMap(([name, modifier]) => (modifier ? [name] : [])))),
		slots: (path) => kinds.get(path)?.own ?? new Map(),
		composedAs: () => built
	};
	return built;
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
