import type { DefaultForm, Vocabulary, VocabularySlot } from '../../bindings/vocabulary.ts';

export const EMPTY_VOCABULARY: Vocabulary = {
	kinds: new Map(),
	namespaces: new Set(), nestedValues: new Set(), aliases: [],
	shortened: new Set(),
	subNamespaces: new Set(),
	modifiers: new Set(),
	synonyms: { levels: new Map(), modifiers: new Map() },
	slots: () => new Map(),
	slotsOfEveryComposition: () => new Map(),
	emptyListsKeptApart: new Map(),
	featuresOf: () => new Set(),
	composedAs: () => EMPTY_VOCABULARY
};

export const declaredVocabulary = (own: Readonly<Record<string, Readonly<Record<string, boolean | Partial<VocabularySlot>>>>>, texts: readonly string[] = []): Vocabulary => {
	const slotOf = (declared: boolean | Partial<VocabularySlot>): VocabularySlot => ({ optional: true, modifier: declared === true, ...(typeof declared === 'boolean' ? {} : declared) });
	const kinds = new Map(
		Object.entries(own).map(([path, slots]) => [path, { name: path, own: new Map(Object.entries(slots).map(([name, declared]) => [name, slotOf(declared)])), parent: undefined, refines: undefined, ...(texts.includes(path) ? { text: true as const } : {}) }])
	);
	const built: Vocabulary = {
		...EMPTY_VOCABULARY,
		kinds,
		modifiers: new Set(Object.values(own).flatMap((slots) => Object.entries(slots).flatMap(([name, declared]) => (slotOf(declared).modifier ? [name] : [])))),
		slots: (path) => kinds.get(path)?.own ?? new Map(),
		slotsOfEveryComposition: (path) => kinds.get(path)?.own ?? new Map(),
		emptyListsKeptApart: new Map(),
		composedAs: () => built
	};
	return built;
};

export const modifierVocabulary = (...flags: readonly string[]): Vocabulary => {
	const built: Vocabulary = {
		...EMPTY_VOCABULARY,
		modifiers: new Set(flags),
		slots: () => new Map(flags.map((flag) => [flag, { optional: true, modifier: true }])),
		slotsOfEveryComposition: () => new Map(flags.map((flag) => [flag, { optional: true, modifier: true }])),
		emptyListsKeptApart: new Map(),
		composedAs: () => built
	};
	return built;
};

/** A vocabulary whose kind at `path` builds `defaultForm` where no slot decides. */
export const vocabularyWithDefault = (path: string, defaultForm: DefaultForm): Vocabulary => {
	const built: Vocabulary = { ...EMPTY_VOCABULARY, kinds: new Map([[path, { name: path, own: new Map(), parent: undefined, defaultForm }]]), composedAs: () => built };
	return built;
};
