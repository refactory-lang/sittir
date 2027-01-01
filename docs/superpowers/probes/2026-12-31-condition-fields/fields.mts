// From the repo root: pnpm exec tsx docs/superpowers/probes/2026-12-31-condition-fields/fields.mts <a copy of the repo with declarations.diff applied>
// Reads the vocabulary of the copy in every language, runs the checks, and writes which field each path has into fields.json.
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
const copy = resolve(process.argv[2]!);
const { checkFields, readVocabulary } = await import(join(copy, 'packages/codegen/src/bindings/vocabulary.ts'));
const vocabulary = await readVocabulary(join(copy, 'packages/types/src/vocabulary'));
const fields: Record<string, Record<string, string>> = {};
for (const language of ['PythonFeatures', 'RustFeatures', 'TypeScriptFeatures', 'CsharpFeatures', 'GoFeatures', 'JavaFeatures']) {
	const composed = vocabulary.featuresOf(language), view = vocabulary.composedAs(language);
	let count = 0;
	for (const [path, kind] of view.kinds) {
		if (kind.feature !== undefined && !composed.has(kind.feature)) continue;
		for (const [field, slot] of view.fields(path)) { count++; (fields[path] ??= {})[field] = slot.boundTo ?? slot.nameless; }
	}
	const wrong = checkFields(view, composed);
	console.log(language.padEnd(20), `${count} fields on its paths, ${wrong.length} wrong`, ...wrong);
}
writeFileSync(new URL('./fields.json', import.meta.url), JSON.stringify(fields, null, 1) + '\n');
