// A token whose text no form of its kind spells crosses to native code as its
// whole text alone, for every kind with a token interior: the text prints as it
// is, though the slots the kind requires are left out. Without the text those
// slots are still required.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { languageByName } from '../src/languages.ts';
import { loadNodeModel } from '../src/validate/common.ts';

const GRAMMARS = ['rust', 'typescript', 'python', 'java', 'csharp', 'go', 'regex', 'scm'] as const;

/** The kinds whose slots may all be left out: a raw string's end needs only its hash marks, of which there may be none, native code leaves the quotes of a string's start and end to the string that holds them, and a C# delimiter or empty text has its fixed marks alone. */
const PRINTED_WITHOUT_SLOTS: { readonly [grammar: string]: readonly (readonly [kind: string, text: string])[] } = {
	rust: [['raw_string_literal_end', '"']],
	python: [
		['string_start', ''],
		['string_end', '']
	],
	csharp: [
		['verbatim_string_literal_text', '@""'],
		['interpolation_raw_start', '$'],
		['interpolation_start_quote', '"""'],
		['interpolation_end_quote', '"""'],
		['interpolation_open_brace', '{'],
		['interpolation_close_brace', '}'],
		['raw_string_start', '"""'],
		['raw_string_end', '"""']
	]
};

describe.each(GRAMMARS)('%s', (grammar) => {
	it.each(['object', 'arena'] as const)('prints an opaque token of each kind with an interior, in %s storage', async (nodeStorage) => {
		using engine = (await createEngine(await languageByName(grammar), { nodeStorage })) as any;
		const { tokenInteriors } = await loadNodeModel(grammar);
		const kinds = Object.values(engine.kinds as Record<string, number>).filter((kind) => engine.trivia.kindName(kind) in tokenInteriors);
		expect(kinds, 'the node model has the kinds with an interior').not.toHaveLength(0);
		expect(kinds).toHaveLength(Object.keys(tokenInteriors).length);
		const printed = kinds.map((kind) => [engine.trivia.kindName(kind), String(engine.render({ $type: kind, $verbatim: '~~' })).trimEnd()]);
		expect(printed.filter(([, text]) => text !== '~~')).toEqual([]);
		const slotless = kinds.flatMap((kind) => {
			try {
				return [[engine.trivia.kindName(kind), String(engine.render({ $type: kind })).trimEnd()]];
			} catch (error) {
				expect(String(error)).toMatch(/Missing field/);
				return [];
			}
		});
		expect(slotless).toEqual(PRINTED_WITHOUT_SLOTS[grammar] ?? []);
	});
});
