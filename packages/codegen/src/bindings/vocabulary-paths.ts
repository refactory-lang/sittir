import { GENERATED_HEADER, assertAsciiSource } from '../util/generated-source.ts';
import { singleQuotedLiteral } from '../util/string-literal.ts';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PACKAGES_DIR } from '../grammars.ts';
import { VOCABULARY_DIR } from './facts.ts';
import { snake } from './names.ts';
import { byCodepoint, declaredModifiers, readVocabulary, type Vocabulary } from './vocabulary.ts';

export const VOCABULARY_PATHS_FILE = join(PACKAGES_DIR, 'common', 'src', 'portable', 'vocabulary-paths.ts');

export function vocabularyModifierPaths(vocabulary: Vocabulary): readonly (readonly [path: string, segment: string, flag: string])[] {
	return [...vocabulary.kinds.keys()]
		.flatMap((path) => declaredModifiers(vocabulary, path).map((name) => [path, snake(name), name] as const))
		.sort(([a, f], [b, g]) => byCodepoint(`${a}.${f}`, `${b}.${g}`));
}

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
		'',
		'export const vocabularyAliases = /* @__PURE__ */ Object.freeze([',
		vocabulary.aliases.map(({ path, target, feature }) => `\t[${singleQuotedLiteral(path)}, ${singleQuotedLiteral(target)}, ${feature === undefined ? 'null' : singleQuotedLiteral(feature)}]`).join(',\n'),
		'] as const);',
		'',
		'export const vocabularyAliasPaths = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ vocabularyAliases.map(([path]) => path));',
		'',
		'export const vocabularyPathFeatures: Readonly<Record<string, string>> = /* @__PURE__ */ Object.freeze({',
		[...vocabulary.kinds].flatMap(([path, kind]) => (kind.feature === undefined ? [] : [[path, kind.feature] as const])).sort(([a], [b]) => byCodepoint(a, b)).map(([path, feature]) => `\t${singleQuotedLiteral(path)}: ${singleQuotedLiteral(feature)}`).join(',\n'),
		'});',
		'',
		'export const vocabularyModifiers = /* @__PURE__ */ Object.freeze([',
		vocabularyModifierPaths(vocabulary).map(([path, segment, flag]) => `\t[${singleQuotedLiteral(path)}, ${singleQuotedLiteral(segment)}, ${singleQuotedLiteral(flag)}]`).join(',\n'),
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
