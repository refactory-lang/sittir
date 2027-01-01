import { describe, expect, it } from 'vitest';
import { assemblePredicted, rawIdTablesOf, withFixtureLexicalRanks } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { collectKindEntries, emitTypesModules, foldPlaceDiagnostics, printTypesInput } from '../types.ts';

const RULES = [
	'source: ($) => repeat(choice($.call, $.typed))',
	"call: ($) => seq('f', field('function', $.scoped))",
	"typed: ($) => seq('t', field('type', $.scoped_type))",
	"scoped: ($) => seq(field('qualifier', $.word), '::', field('name', choice($.word, $.super)))",
	"scoped_type: ($) => seq(field('qualifier', $.word), '::', field('name', $.word))",
	"super: () => 'super'",
	"word: () => /[a-z]+/"
].join(', ');

async function emitted(places: string) {
	const raw = await evaluateTempGrammar({ extras: '/\\s/', word: 'word', rules: RULES }, '', { bindings: `edits: { scoped: [{ '.': merge('path', ['scoped', 'scoped_type']${places}) }] }` });
	const { nodeMap, generatedIdTables } = assemblePredicted(raw, withFixtureLexicalRanks(rawIdTablesOf(raw)));
	const modules = emitTypesModules({ grammar: 'demo', nodeMap, generatedIdTables });
	return {
		types: printTypesInput(modules.types),
		internal: printTypesInput(modules.internal),
		kinds: collectKindEntries(nodeMap, generatedIdTables).map(({ member }) => member),
		diagnostics: foldPlaceDiagnostics(nodeMap, 'demo', collectKindEntries(nodeMap, generatedIdTables)).map(({ code, ownerKind, canProceed }) => [code, ownerKind, canProceed])
	};
}

describe('the type of a kind that reads narrower than the kind it shows as', () => {
	it('is named by that kind and the place its claim states, and the types export it', async () => {
		const { types, internal, diagnostics } = await emitted(", { scoped_type: 'TypePath' }");
		expect(types).toMatch(/export namespace Path \{\s*export interface TypePath \{/);
		expect(types).toContain('Path.TypePath');
		expect(types).not.toContain('PathInType');
		expect(internal).toContain('export type ScopedType = Path.TypePath;');
		expect(diagnostics).toEqual([]);
	});

	it('refuses a narrowing that would replace an existing member of its kind', async () => {
		await expect(emitted(", { scoped_type: 'Bound' }")).rejects.toThrow(/Path.Bound/);
	});

	it("refuses a narrowing with its kind's own name, which would hide the kind inside its namespace", async () => {
		await expect(emitted(", { scoped_type: 'Path' }")).rejects.toThrow(/'Path\.Path' has the name of its own kind/);
	});

	it("leaves the kind's id under the kind's own name", async () => {
		const { kinds } = await emitted(", { scoped: 'Call', scoped_type: 'TypePath' }");
		expect(kinds.filter((name) => /^(Path|Scoped)/.test(name))).toEqual((await emitted('')).kinds.filter((name) => /^(Path|Scoped)/.test(name)));
		expect(kinds).toContain('ScopedType');
	});

	it('is a failure without a place, and a place on a kind that reads no narrower adds no type', async () => {
		expect((await emitted('')).diagnostics).toEqual([['fold-place-missing', 'scoped_type', false]]);
		const both = await emitted(", { scoped: 'Call', scoped_type: 'TypePath' }");
		expect(both.diagnostics).toEqual([]);
		expect(both.types).toBe((await emitted(", { scoped_type: 'TypePath' }")).types);
	});
});
