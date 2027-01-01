import { beforeAll, describe, expect, it } from 'vitest';
import { assemblePredicted, rawIdTablesOf, withFixtureLexicalRanks } from '../../__tests__/helpers/linked.ts';
import { claiming } from '../../__tests__/helpers/node-map-fixtures.ts';
import { emitFrom } from '../../__tests__/helpers/emit-from.ts';
import { looseModule } from '../../__tests__/helpers/loose-module.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { computeNodeSCC } from '../../compiler/scc.ts';
import { NO_JOINS } from '@semmetree/model/join-seams';
import { resolveRenderRules, whitespaceTextOf } from '../../compiler/model/render-rules.ts';
import { collectSitePreferences } from '../../compiler/model/site-preferences.ts';
import { collectKindEntries } from '../../compiler/model/kind-discriminant.ts';
import { stampStaticSpacing } from '../templates.ts';
import type { EmitFromConfig } from '../from.ts';

const upstream = {
	extras: '/\\s/',
	rules: [
		'source: ($) => repeat(choice($.hex, $.long))',
		"hex: () => token(seq(choice('0x', '0X'), /[0-9a-f]+/))",
		"long: () => token(seq(/[0-9]+/, choice('L', 'l')))"
	].join(', ')
};

const config = [
	"edits: { hex: { '0/0': field('radix_prefix') }, long: { '0/1': field('suffix') } }",
	"options: { hex: { 'radix_prefix:': preference('0x') }, long: { 'suffix:': preference('L') } }"
].join(', ');

async function modelOf(grammar: { extras: string; rules: string }, wired: string): Promise<EmitFromConfig> {
	const raw = await evaluateTempGrammar(grammar, wired);
	const { nodeMap, generatedIdTables } = assemblePredicted(raw, withFixtureLexicalRanks(rawIdTablesOf(raw)));
	claiming(
		nodeMap,
		['hex', 'long'].filter((kind) => nodeMap.nodes.has(kind)).map((kind) => [kind, 'literal.number.integer'] as const)
	);
	nodeMap.scc = computeNodeSCC(nodeMap);
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const rulesConfig = { nodeMap, kindEntries, options: raw.options, whitespaceText: whitespaceTextOf(raw.renderAs, nodeMap) };
	const renderRules = resolveRenderRules(rulesConfig, (spaced) => stampStaticSpacing(nodeMap, 'demo', spaced, kindEntries, NO_JOINS)).seamed;
	collectSitePreferences({ nodeMap, kindEntries, renderRules, options: raw.options });
	return { grammar: 'demo', nodeMap, generatedIdTables };
}

const flat = (text: string): string => text.replace(/\s+/g, ' ').replace(/([(<]) /g, '$1').replace(/ ([)>])/g, '$1').replaceAll('; }', ' }').replaceAll("'", '"');

function signaturesOf(model: EmitFromConfig, fn: string): string {
	const emitted = emitFrom(model);
	const start = emitted.indexOf(`export function ${fn}`);
	return flat(emitted.slice(start, emitted.indexOf('\n}\n', start)));
}

describe('a coercer whose kind spells a delimiter in its text', () => {
	let model: EmitFromConfig;

	beforeAll(async () => {
		model = await modelOf(upstream, config);
	});

	it('types an opening spelling from the alternative the text starts with', () => {
		const hex = signaturesOf(model, 'coerceToHex');
		expect(hex).toContain('CoercedSpelling<I, O, "radixPrefix", "0x" | "0X", "0x">>');
		const input = 'input: I & NumericInput<I, true, { "content": true }> & RefuseUndeclared<I, T.Hex.Loose>';
		const spelled = 'WithSpelling<ReturnType<typeof F.buildHex>, "radixPrefix", CoercedSpelling<I, ';
		const overloads = [
			`const O extends T.Hex.Options | undefined = T.Hex.Options | undefined>(${input}, options: O): ${spelled}O, `,
			`const _O extends T.Hex.Options | undefined = undefined>(${input}, options?: undefined): ${spelled}undefined, `,
			`const O extends T.Hex.Options | undefined = T.Hex.Options | undefined>(${input}, options?: O): ${spelled}O | undefined, `
		];
		const at = overloads.map((overload) => hex.indexOf(overload));
		expect(at.every((index) => index >= 0)).toBe(true);
		expect(at).toEqual([...at].sort((a, b) => a - b));
	});

	it('types a closing spelling from the alternative the text ends with', () => {
		const long = signaturesOf(model, 'coerceToLong');
		expect(long).toContain('CoercedSpelling<I, O, "suffix", "L" | "l", "L", "close">>');
	});
});

const longOf = (content: string | undefined, options: object | undefined) => ({ builder: 'buildLong', args: [content, options] });

describe('a loose builder that reads a spelled delimiter', () => {
	let model: EmitFromConfig;

	beforeAll(async () => {
		model = await modelOf(upstream, config);
	});

	it('builds the content beside the spelling, with the spelling as its option, or the bare content with none', () => {
		const { loose } = looseModule(model);
		expect(loose.coerceToLong!('10l')).toEqual(longOf('10', { suffix: 'l' }));
		expect(loose.coerceToLong!('10L')).toEqual(longOf('10', { suffix: 'L' }));
		expect(loose.coerceToLong!('10')).toEqual(longOf('10', undefined));
		expect(loose.coerceToHex!('0Xff')).toEqual({ builder: 'buildHex', args: ['ff', { radixPrefix: '0X' }] });
		expect(loose.coerceToHex!('ff')).toEqual({ builder: 'buildHex', args: ['ff', undefined] });
	});

	it('lets a given spelling option win over the text, and an absent one keep it', () => {
		const { loose } = looseModule(model);
		expect(loose.coerceToLong!('7L', { suffix: 'l' })).toEqual(longOf('7', { suffix: 'l' }));
		expect(loose.coerceToLong!('7l', { suffix: undefined })).toEqual(longOf('7', { suffix: 'l' }));
		expect(loose.coerceToLong!('7l', { other: 1 })).toEqual(longOf('7', { other: 1, suffix: 'l' }));
	});

	it('takes the spelling in a config beside the content, once', () => {
		const { loose } = looseModule(model);
		expect(loose.coerceToLong!({ content: '7', suffix: 'l' })).toEqual(longOf('7', { suffix: 'l' }));
		expect(() => loose.coerceToLong!({ content: '7', suffix: 'l' }, { suffix: 'L' })).toThrow('long: suffix given twice, in the options and in the config');
	});

	it('returns a passed node as it is, whatever spelling the options give', () => {
		const { loose, node } = looseModule(model);
		const long = node('Long');
		expect(loose.coerceToLong!(long, { suffix: 'L' })).toBe(long);
	});

	it('gives a node of another kind back, after an engine that checks has seen it', () => {
		const seen: unknown[] = [];
		const foreign = looseModule(model).node('Hex');
		expect(looseModule(model).loose.coerceToLong!(foreign)).toBe(foreign);
		const { loose, kinds } = looseModule(model, { handle: { admitOwn: (kind: number, input: unknown) => void seen.push([kind, input]) } });
		loose.coerceToLong!(foreign);
		expect(seen).toEqual([[kinds.Long, foreign]]);
	});

	it('builds absent optional content from a text that is only the spelling', async () => {
		const optional = { extras: '/\\s/', rules: ["source: ($) => repeat($.long)", "long: () => token(seq(optional(/[0-9]+/), choice('L', 'l')))"].join(', ') };
		const optionalModel = await modelOf(optional, "edits: { long: { '0/0': field('content'), '0/1': field('suffix') } }, options: { long: { 'suffix:': preference('L') } }");
		const long = signaturesOf(optionalModel, 'coerceToLong');
		const input = 'I & NumericInput<I, true, { "content": true }>';
		expect(long).toContain(flat(`(...input: [input?: ${input}, options?: undefined] & RefuseUndeclared<I, T.Long.Loose>): `));
		expect(long).toContain(flat(`(...input: [input: ${input} | undefined, options: O] & RefuseUndeclared<I, T.Long.Loose>): `));
		expect(long).toContain(flat(`(...input: [input?: ${input}, options?: O] & RefuseUndeclared<I, T.Long.Loose>): `));
		const { loose } = looseModule(optionalModel);
		expect(loose.coerceToLong!('l')).toEqual(longOf(undefined, { suffix: 'l' }));
		expect(loose.coerceToLong!('L')).toEqual(longOf(undefined, { suffix: 'L' }));
		expect(loose.coerceToLong!('7L')).toEqual(longOf('7', { suffix: 'L' }));
	});
});

describe('a spelled delimiter its text cannot always tell', () => {
	const suffixed = (content: string, suffixes: readonly string[]) => ({
		extras: '/\\s/',
		rules: ['source: ($) => repeat($.long)', `long: () => token(seq(${content}, choice(${suffixes.map((text) => `'${text}'`).join(', ')})))`].join(', ')
	});
	const spelled = (preference: string) => `edits: { long: { '0/1': field('suffix') } }, options: { long: { 'suffix:': preference('${preference}') } }`;

	it('is refused when one spelling ends another', async () => {
		await expect(modelOf(suffixed('/[0-9]+/', ['L', 'LL']), spelled('L')).then(emitFrom)).rejects.toThrow(/spelled-affix-undecided: 'long' spells 'suffix' as "L" \| "LL"/);
	});

	it('is refused when the content can end with a spelling', async () => {
		await expect(modelOf(suffixed('/[0-9a-f]+/', ['F', 'f']), spelled('F')).then(emitFrom)).rejects.toThrow(/spelled-affix-undecided: 'long'/);
	});
});
