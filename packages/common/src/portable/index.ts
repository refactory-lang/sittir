import type { vocabularyPaths } from './vocabulary-paths.ts';

/** A vocabulary path: one of {@link vocabularyPaths}. */
export type VocabularyPath = (typeof vocabularyPaths)[number];

export { hasKind } from './slot-values.ts';
export { vocabularyNamespaces, vocabularyPaths } from './vocabulary-paths.ts';
