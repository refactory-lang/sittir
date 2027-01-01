import { describe, expect, it } from 'vitest';
import { createEngine, snapshotOf } from '@semmetree/common';
import { languageByName } from '../languages.ts';
import { loadLanguageForGrammar, treeParser } from '../validate/common.ts';

async function treeOf(text: string): Promise<{ readonly sexp: string; readonly hasError: boolean }> {
	const language = await loadLanguageForGrammar('csharp');
	using parser = treeParser(language);
	using tree = parser.parse(text);
	return { sexp: tree.root.toString(), hasError: tree.root.hasError };
}

describe("C#'s interpolated string, built from its own read", () => {
	it.each([
		['a raw string with contents', 'var s = $"""a{x}b""";\n'],
		['a raw string of one space', 'var s = $""" """;\n'],
		['a verbatim string with no contents', 'var s = @$"";\n'],
		['a regular string with contents', 'var s = $"a{x}";\n']
	])('renders %s back to a text that rereads the same tree', async (_, text) => {
		const read = await treeOf(text);
		expect(read.hasError).toBe(false);
		using engine = await createEngine(await languageByName('csharp'));
		const rendered = engine.render(snapshotOf(engine.parse(text, { depth: Infinity }))).toString();
		expect(await treeOf(rendered)).toEqual(read);
	});
});
