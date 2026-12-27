import { beforeAll, describe, expect, it } from 'vitest';
import { assembleUnsurfaced, rawIdTablesOf, withFixtureLexicalRanks } from '../../__tests__/helpers/linked.ts';
import { emitFactories } from '../../__tests__/helpers/emit-factories.ts';
import { emitFrom } from '../../__tests__/helpers/emit-from.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { hydrateSlotRefs } from '../../compiler/assemble.ts';
import { collectKindEntries } from '../../compiler/model/kind-discriminant.ts';
import { storageNodeOf } from '../../compiler/model/node-map.ts';
import { deriveSurface } from '../../compiler/model/surface.ts';
import { compoundStructureRow } from '../factories.ts';
import { defaultArrayKind } from '../../compiler/model/from.ts';
import { emitTypes } from '../types.ts';

const RULES = [
	'source: ($) => repeat(choice($.method, $.record, $.quote))',
	"method: ($) => seq('method', field('parameters', $.wrapped))",
	"record: ($) => seq('record', field('parameters', $.wrapped))",
	"wrapped: ($) => seq('(', optional(field('elements', choice($.names, $.lead))), ')')",
	"names: ($) => seq(field('item', choice($.word, $.num)), repeat(seq(',', field('item', choice($.word, $.num)))))",
	"lead: ($) => seq('self', field('own', $.word))",
	"quote: ($) => seq('quote', field('text', choice($.quoted, $.word)))",
	"quoted: ($) => seq('<', field('part', $.num), repeat(seq(',', field('part', $.num))), '>')",
	'word: () => /[a-z]+/',
	'num: () => /[0-9]+/'
].join(', ');

const EDITS = `edits: {
	wrapped: { 'elements:/(names)': arm.default },
	quote: { 'text:/(quoted)': arm.default },
	record: { 'parameters:': ($) => edit(copy('wrapped', { name: '_wrapped_names' }), { 'elements:': $.names }) }
}`;

async function compiled() {
	const raw = await evaluateTempGrammar({ extras: '/\\s/', rules: RULES }, EDITS);
	const assembled = assembleUnsurfaced(raw, withFixtureLexicalRanks(rawIdTablesOf(raw)));
	hydrateSlotRefs(assembled.nodeMap);
	deriveSurface(assembled);
	const { nodeMap, generatedIdTables } = assembled;
	return { nodeMap, generatedIdTables, kindEntries: collectKindEntries(nodeMap, generatedIdTables) };
}

describe('a separated list without a trailing separator, the default beside a form with a lead', () => {
	let grammar: Awaited<ReturnType<typeof compiled>>;
	beforeAll(async () => {
		grammar = await compiled();
	});
	const slotOf = (kind: string, name: string) => storageNodeOf(grammar.nodeMap.nodes.get(kind)!).slots.find((slot) => slot.name === name)!;
	const idOf = (kind: string) => grammar.nodeMap.nodes.get(kind)!.kindId!;
	const setterOf = (kind: string): string => {
		const text = emitFactories({ grammar: 'demo', nodeMap: grammar.nodeMap, generatedIdTables: grammar.generatedIdTables }).replace(/\s+/g, ' ');
		return new RegExp(`function build${kind}\\$with\\(.*?case "parameters": (.*?TSKindId\\.Wrapped)`).exec(text)![1]!;
	};

	it('is what an array builds there', () => {
		expect(defaultArrayKind(slotOf('wrapped', 'elements'), grammar.nodeMap)?.kind).toBe('names');
	});

	it("is typed there by the list's own slot, which its row does not name", () => {
		const { nodeMap, generatedIdTables } = grammar;
		expect(emitTypes({ grammar: 'demo', nodeMap, generatedIdTables }).replace(/\s+/g, ' ')).toContain('elements?: BareArray<Names, "item"> | readonly []');
	});

	it('is what an array builds there too, where the default writes text of its own around the list', () => {
		expect(defaultArrayKind(slotOf('quote', 'text'), grammar.nodeMap)?.kind).toBe('quoted');
	});

	it.each(['method', 'record'])("lets the %s's slot take the items when the structure is verified", (holder) => {
		const row = compoundStructureRow(grammar.nodeMap.nodes.get(holder) as Parameters<typeof compoundStructureRow>[0], grammar.nodeMap, grammar.kindEntries)!;
		const [, , , kinds] = row.hoisted!.find(([name]) => name === 'parameters')!;
		expect(kinds).toEqual(expect.arrayContaining([idOf('wrapped'), idOf('names'), idOf('word'), idOf('num')]));
	});

	it("builds the list before the wrapper's setter, which takes one value, also where the copy at the slot holds only the list", () => {
		expect(setterOf('Method')).toContain('forms: (kind) => kind === TSKindId.Lead,');
		expect(setterOf('Record')).toContain('forms: () => false');
	});

	it('tells its kind to the wrapper, which holds several, where the copy at the slot holds only the list', () => {
		const text = emitFrom({ grammar: 'demo', nodeMap: grammar.nodeMap, generatedIdTables: grammar.generatedIdTables }).replace(/\s+/g, ' ');
		const builtBy = (factory: string): string => new RegExp(`return F\\.${factory}\\((.*?)\\);`).exec(text)![1]!;
		expect(builtBy('buildRecord')).toMatch(/^_resolve_\w+\(taggedContent\(configFieldOr\(input, "parameters", .*\), "elements", TSKindId\.Wrapped, TSKindId\.Names\)/);
		expect(builtBy('buildMethod')).not.toContain('taggedContent');
	});
});
