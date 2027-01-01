// From the repo root: pnpm exec tsx docs/superpowers/probes/2026-12-31-condition-fields/mistakes.mts <a copy of the repo with declarations.diff applied>
// Puts one mistake at a time into the vocabulary of the copy, in a folder of its own, and prints what the checks say.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const copy = resolve(process.argv[2]!);
const { checkFields, readVocabulary } = await import(join(copy, 'packages/codegen/src/bindings/vocabulary.ts'));
const languages = ['PythonFeatures', 'RustFeatures', 'TypeScriptFeatures', 'CsharpFeatures', 'GoFeatures', 'JavaFeatures'];
const mistakes: [what: string, file: string, from: string, to: string][] = [
	['a misspelled slot', 'expression.ts', "BoundTo<'property.name'>", "BoundTo<'proprety.name'>"],
	['a list', 'features/type-annotations/function-return-types/declaration.ts', "BoundTo<'returnType'>", "BoundTo<'parameters'>"],
	['a field nothing there has', 'expression.ts', "readonly left?: BoundTo<'operand'>", "readonly left?: BoundTo<'operand.label'>"],
	['a slot given a new meaning, nothing said', 'features/type-annotations/nullable-types/type.ts', '\t\t\t\treadonly genericTarget?: never;\n\t\t\t\treadonly name?: never;\n', ''],
	['a slot of another feature', 'expression.ts', "readonly name?: BoundTo<'property.name'>", "readonly name?: BoundTo<'returnType'>"],
	['no string', 'expression.ts', "readonly left?: BoundTo<'operand'>", 'readonly left?: BoundTo<operand>']
];
for (const [what, file, from, to] of mistakes) {
	const work = mkdtempSync(join(tmpdir(), 'condition-fields-'));
	try {
		cpSync(join(copy, 'packages/types/src/vocabulary'), work, { recursive: true });
		const text = readFileSync(join(work, file), 'utf8');
		if (!text.includes(from)) throw new Error(`${file} has no ${from}`);
		writeFileSync(join(work, file), text.replace(from, to).replace(to === '' ? "'genericTarget' | 'name' | " : /$^/, ''));
		const vocabulary = await readVocabulary(work);
		const wrong = new Set(languages.flatMap((language) => checkFields(vocabulary.composedAs(language), vocabulary.featuresOf(language))));
		console.log(what, `\n   ${[...wrong].slice(0, 2).join('\n   ') || 'NOTHING FOUND'}`);
	} catch (error) {
		console.log(what, `\n   ${(error as Error).message}`);
	} finally {
		rmSync(work, { recursive: true, force: true });
	}
}
