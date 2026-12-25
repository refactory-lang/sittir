import { GENERATED_HEADER, assertAsciiSource } from '../util/generated-source.ts';
import { singleQuotedLiteral } from '../util/string-literal.ts';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PACKAGES_DIR } from '../grammars.ts';
import { VOCABULARY_DIR } from './facts.ts';
import { byCodepoint, readVocabulary, type Vocabulary } from './vocabulary.ts';

export const VOCABULARY_PATHS_FILE = join(PACKAGES_DIR, 'common', 'src', 'portable', 'vocabulary-paths.ts');

export function emitVocabularyPaths(vocabulary: Vocabulary): string {
	const paths = [...vocabulary.kinds.keys()].sort(byCodepoint);
	return [
		GENERATED_HEADER,
		'',
		'export const vocabularyPaths = /* @__PURE__ */ Object.freeze([',
		paths.map((path) => `\t${singleQuotedLiteral(path)}`).join(',\n'),
		'] as const);',
		'',
		'export const vocabularyNamespaces = /* @__PURE__ */ Object.freeze([',
		[...vocabulary.namespaces].sort(byCodepoint).map((path) => `\t${singleQuotedLiteral(path)}`).join(',\n'),
		'] as const);',
		''
	].join('\n');
}

export async function writeVocabularyPaths(
	dir: string = VOCABULARY_DIR,
	file: string = VOCABULARY_PATHS_FILE
): Promise<void> {
	const source = emitVocabularyPaths(await readVocabulary(dir));
	assertAsciiSource(file, source);
	if (!existsSync(file) || readFileSync(file, 'utf8') !== source) writeFileSync(file, source);
}
