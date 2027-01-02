import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hiddenTerminalNonliteralDiagnostics, unexpectableExpectEntries } from '../grammar-diagnostics.ts';
import { blockedRecords } from '@semmetree/model/grammar-diagnostics';
import type { RawGrammar } from '../../types.ts';
import { diagnoseRuleCauses, isWitnessVerified, unverifiedRuleNames } from '../rule-causes.ts';
import { reauthored, ruleCauseOf } from '../../../dsl/primitives/rule-cause.ts';
import type { StageDiagnosis } from '../../stage.ts';
import type { GrammarDiagnostic } from '@semmetree/model/diagnostics';
import type { RuleCauseDeclaration } from '../../../dsl/primitives/rule-cause.ts';
import { compileWordMatcher } from '../../../util/word-matcher.ts';
import { treeParser, type TreeParser } from '../../../engine-loader.ts';
import { grammarPackage } from '../../../grammars.ts';
import { upstreamLanguageOf } from '../../generated-metadata.ts';

function enriched(partial: Partial<StageDiagnosis>): StageDiagnosis {
	return { ruleNames: new Set(), externalNames: new Set(), diagnostics: [], ...partial };
}
function fired(code: string, ownerKind: string, canProceed = true): GrammarDiagnostic {
	return {
		scope: 'grammar',
		grammar: 'synth',
		code,
		severity: canProceed ? 'warning' : 'error',
		ownerKind,
		message: '',
		canProceed
	};
}
function diagnose(input: {
	ruleCauses?: Record<string, RuleCauseDeclaration>;
	undeclaredRules?: readonly string[];
	reservedCauses?: Record<string, RuleCauseDeclaration>;
	undeclaredReserved?: readonly string[];
	renderAs?: readonly string[];
	enriched: StageDiagnosis;
	upstreamRules?: Record<string, unknown>;
	upstreamWords?: Words;
	supertypes?: readonly string[];
	inline?: readonly string[];
	authoredRules?: Record<string, unknown>;
	authoredWords?: Words;
	upstreamParser?: TreeParser;
	authoredParser?: TreeParser;
	sentinels?: readonly string[];
}): GrammarDiagnostic[] {
	return diagnoseRuleCauses({
		grammar: 'synth',
		raw: {
			ruleCauses: input.ruleCauses,
			undeclaredRules: input.undeclaredRules,
			reservedCauses: input.reservedCauses,
			undeclaredReserved: input.undeclaredReserved,
			renderAs:
				input.renderAs === undefined
					? undefined
					: Object.fromEntries(input.renderAs.map((n) => [n, { type: 'BLANK' } as never])),
			externals: [...input.enriched.externalNames].map((name) => ({ type: 'SYMBOL' as const, name })),
			externalRoles: new Map((input.sentinels ?? []).map((name) => [name, { role: 'sentinel' as const }]))
		},
		enriched: input.enriched,
		upstream:
			input.upstreamRules === undefined
				? undefined
				: { rules: input.upstreamRules as never, supertypes: input.supertypes, inline: input.inline, word: input.upstreamWords?.word, wordMatcher: compileWordMatcher(input.upstreamWords?.word, input.upstreamRules as never), reserved: input.upstreamWords?.reserved as never },
		authored:
			input.authoredRules === undefined
				? undefined
				: { rules: input.authoredRules as never, word: input.authoredWords?.word, wordMatcher: compileWordMatcher(input.authoredWords?.word, input.authoredRules as never), reserved: input.authoredWords?.reserved as never },
		...(input.upstreamParser === undefined ? {} : { upstreamParser: input.upstreamParser }),
		...(input.authoredParser === undefined ? {} : { authoredParser: input.authoredParser })
	});
}
interface Words {
	readonly word: string;
	readonly reserved?: Record<string, readonly unknown[]>;
}
const codesOf = (ds: readonly GrammarDiagnostic[]) => ds.map((d) => `${d.code}:${d.ownerKind}`).sort();

describe('semantic-gap reauthoring witnesses', () => {
	const upstreamRules = {
		tuple: {
			type: 'SEQ',
			members: [
				{ type: 'STRING', value: '(' },
				{ type: 'SYMBOL', name: 'pattern' },
				{ type: 'STRING', value: ')' }
			]
		}
	};
	const witness = {
		text: '(x)',
		form: ['(', { symbol: 'pattern' }, ')'],
		kind: 'tuple',
		meaning: 'Binds the entire value.'
	};
	const check = (evidence: typeof witness | undefined) =>
		diagnose({
			ruleCauses: {
				tuple: { kind: 'reauthored', causes: [{ cause: 'semantic-gap', witnesses: evidence === undefined ? undefined : [evidence] }] }
			},
			enriched: enriched({ ruleNames: new Set(['tuple']) }),
			upstreamRules
		});

	it('allows a form with different language semantics within the same parser kind', () => {
		expect(check(witness)).toEqual([]);
	});
	it('rejects an absent witness', () => {
		expect(codesOf(check(undefined))).toEqual(['rule-cause-mismatch:tuple']);
	});
	it('rejects a form the upstream rule does not derive', () => {
		expect(codesOf(check({ ...witness, form: ['[', { symbol: 'pattern' }, ']'] }))).toEqual([
			'rule-cause-mismatch:tuple'
		]);
	});
	it('rejects a missing meaning or another parser kind', () => {
		expect(codesOf(check({ ...witness, meaning: '' }))).toEqual(['rule-cause-mismatch:tuple']);
		expect(codesOf(check({ ...witness, kind: 'other' }))).toEqual(['rule-cause-mismatch:tuple']);
	});
});

describe('a semantic-gap witness on a token rule', () => {
	const upstreamRules = {
		integer: {
			type: 'TOKEN',
			content: {
				type: 'CHOICE',
				members: [
					{ type: 'SEQ', members: [{ type: 'STRING', value: '0o' }, { type: 'PATTERN', value: '[0-7]+' }] },
					{ type: 'PATTERN', value: '\\d+' }
				]
			}
		},
		space: { type: 'PATTERN', value: '\\s' }
	};
	const check = (form: readonly string[], kind = 'integer') => {
		const witness = { text: form.join(''), form, kind, meaning: 'Octal 255.' };
		return diagnose({
			ruleCauses: { [kind]: { kind: 'reauthored', causes: [{ cause: 'semantic-gap', witnesses: [witness] }] } },
			enriched: enriched({ ruleNames: new Set([kind]) }),
			upstreamRules
		});
	};

	it('matches a form item against a pattern of the token', () => {
		expect(check(['0377'])).toEqual([]);
		expect(check(['0o', '17'])).toEqual([]);
	});
	it('rejects a form item no pattern of the token matches', () => {
		expect(codesOf(check(['03a']))).toEqual(['rule-cause-mismatch:integer']);
	});
	it('compiles a pattern with the classes tree-sitter lexes it with', () => {
		expect(check([' '], 'space')).toEqual([]);
		expect(codesOf(check(['\u00a0'], 'space'))).toEqual(['rule-cause-mismatch:space']);
	});
});

describe('a witnessed cause given an empty witness array', () => {
	const upstreamRules = { tuple: { type: 'SEQ', members: [{ type: 'STRING', value: '(' }, { type: 'STRING', value: ')' }] } };
	it.each(['accepts-other-kind', 'semantic-gap', 'rejects-valid-syntax', 'misreads-valid-syntax', 'accepts-invalid-syntax'] as const)(
		'%s is a mismatch',
		(cause) => {
			const ds = diagnose({
				ruleCauses: { tuple: { kind: 'reauthored', causes: [{ cause, witnesses: [] as never }] } },
				enriched: enriched({ ruleNames: new Set(['tuple']) }),
				upstreamRules,
				authoredRules: upstreamRules
			});
			expect(codesOf(ds)).toEqual(['rule-cause-mismatch:tuple']);
			expect(ds[0]!.message).toContain('declares no witness');
		}
	);
});

describe('diagnoseRuleCauses', () => {
	it('a reauthored rule provoked by a code of its cause class is silent, whether or not that code blocks yet', () => {
		const ds = diagnose({
			ruleCauses: { a: { kind: 'reauthored', causes: [{ cause: 'alias-shape' }] } },
			enriched: enriched({ ruleNames: new Set(['a']), diagnostics: [fired('unclassifiable-shape', 'a')] })
		});
		expect(ds).toEqual([]);
	});

	describe('a visible rule over a hidden word and a choice of keywords, as C#\'s identifier is', () => {
		const word = { type: 'PATTERN', value: '@?[a-z_]+' };
		const keywords = { type: 'CHOICE', members: [{ type: 'STRING', value: 'from' }, { type: 'STRING', value: 'select' }] };
		const rules = { identifier: { type: 'CHOICE', members: [{ type: 'SYMBOL', name: '_identifier_token' }, { type: 'SYMBOL', name: '_reserved_identifier' }] }, _identifier_token: word, _reserved_identifier: keywords };
		const raised = hiddenTerminalNonliteralDiagnostics({ name: 'synth', rules, externals: [] } as unknown as RawGrammar);
		const stage = enriched({ ruleNames: new Set(Object.keys(rules)), diagnostics: raised });

		it('raises hidden-terminal-nonliteral on the rule, at the hidden word', () => {
			expect(raised.map((d) => `${d.code}:${d.ownerKind}`)).toEqual(['hidden-terminal-nonliteral:identifier']);
		});

		it('is justified reauthored as alias-shape: the code provokes that cause', () => {
			expect(diagnose({ ruleCauses: { identifier: { kind: 'reauthored', causes: [{ cause: 'alias-shape' }] } }, enriched: stage })).toEqual([]);
		});
	});

	it('a reauthored rule with no provocation is rule-reauthored-without-cause, blocking', () => {
		const ds = diagnose({
			ruleCauses: { a: { kind: 'reauthored', causes: [{ cause: 'alias-shape' }] } },
			enriched: enriched({ ruleNames: new Set(['a']), diagnostics: [fired('content-collision', 'a', false)] })
		});
		expect(codesOf(ds)).toEqual(['rule-reauthored-without-cause:a']);
		expect(ds[0]!.canProceed).toBe(false);
	});

	it('rule-reauthored-without-cause is accepted at the gate when the owner is floor-listed for that code', () => {
		const ds = diagnose({
			ruleCauses: { a: { kind: 'reauthored', causes: [{ cause: 'alias-shape' }] } },
			enriched: enriched({ ruleNames: new Set(['a']) })
		});
		expect(ds).toEqual([expect.objectContaining({ code: 'rule-reauthored-without-cause', canProceed: false })]);
		expect(blockedRecords(ds, { 'rule-reauthored-without-cause': ['a'] })).toEqual([]);
	});


	it('a reauthored declaration with a cause that is not one is rule-cause-mismatch naming the valid causes', () => {
		for (const diagnostics of [[fired('unclassifiable-shape', 'a')], []]) {
			const ds = diagnose({
				ruleCauses: { a: { kind: 'reauthored', causes: [{ cause: 'bogus' }] } as never },
				enriched: enriched({ ruleNames: new Set(['a']), diagnostics })
			});
			expect(codesOf(ds)).toEqual(['rule-cause-mismatch:a']);
			expect(ds[0]!.message).toMatch(/'alias-shape', 'accepts-other-kind'/);
		}
	});

	it('a reauthored declaration on a name upstream does not declare is rule-cause-mismatch', () => {
		const ds = diagnose({
			ruleCauses: { brand_new: { kind: 'reauthored', causes: [{ cause: 'alias-shape' }] } },
			enriched: enriched({ ruleNames: new Set(['a']) })
		});
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:brand_new']);
	});

	it('vocabulary must not shadow an upstream rule', () => {
		const ds = diagnose({
			ruleCauses: { string: { kind: 'vocabulary' }, _helper: { kind: 'vocabulary' } },
			enriched: enriched({ ruleNames: new Set(['string']) })
		});
		expect(codesOf(ds)).toEqual(['vocabulary-replaces-upstream:string']);
	});

	it('renderAs keys must name upstream externals, as the externals list spells them', () => {
		const ok = diagnose({
			renderAs: ['_template_chars'],
			enriched: enriched({ externalNames: new Set(['_template_chars']) })
		});
		expect(ok).toEqual([]);
		const bad = diagnose({
			renderAs: ['_marker'],
			enriched: enriched({ ruleNames: new Set(['_marker']), externalNames: new Set(['_template_chars']) })
		});
		expect(codesOf(bad)).toEqual(['render-only-not-external:_marker']);
		expect(bad[0]!.canProceed).toBe(false);
	});

	it('every bare body is rule-cause-missing, blocking, and names both declarations', () => {
		const ds = diagnose({
			undeclaredRules: ['string', 'helper'],
			enriched: enriched({ ruleNames: new Set(['string']) })
		});
		expect(codesOf(ds)).toEqual(['rule-cause-missing:helper', 'rule-cause-missing:string']);
		expect(ds.every((d) => d.canProceed === false)).toBe(true);
		expect(ds.find((d) => d.ownerKind === 'string')!.message).toMatch(/reauthored\(cause, body\)/);
		expect(ds.find((d) => d.ownerKind === 'helper')!.message).toMatch(/vocabulary\(body\)/);
	});
});

describe('a rule reauthored because upstream accepts a form that is always another kind', () => {
	const str = (value: string) => ({ type: 'STRING', value });
	const sym = (name: string) => ({ type: 'SYMBOL', name });
	const seq = (...members: unknown[]) => ({ type: 'SEQ', members });
	const upstreamRules = {
		tuple: seq(str('('), { type: 'OPTIONAL', content: sym('_elements') }, str(')')),
		_elements: seq(
			sym('expression'),
			{ type: 'REPEAT', content: seq(str(','), sym('expression')) },
			{ type: 'OPTIONAL', content: str(',') }
		),
		parenthesized: seq(str('('), { type: 'CHOICE', members: [sym('expression'), sym('yield')] }, str(')')),
		list: seq(str('['), { type: 'OPTIONAL', content: sym('_elements') }, str(']'))
	};
	const ruleNames = new Set(Object.keys(upstreamRules));
	const declared = (
		form: readonly (string | { symbol: string })[],
		kind: string
	): Record<string, RuleCauseDeclaration> => ({
		tuple: { kind: 'reauthored', causes: [{ cause: 'accepts-other-kind', witnesses: [{ text: '(a)', form, kind }] }] }
	});
	const parenthesizedForm = ['(', { symbol: 'expression' }, ')'];

	it("is silent when the upstream rule and the other kind's rule both derive the witness form", () => {
		const ds = diagnose({
			ruleCauses: declared(parenthesizedForm, 'parenthesized'),
			enriched: enriched({ ruleNames }),
			upstreamRules
		});
		expect(ds).toEqual([]);
	});

	it('is a mismatch when the upstream rule does not derive the form', () => {
		const ds = diagnose({
			ruleCauses: declared(['(', { symbol: 'yield' }, ')'], 'parenthesized'),
			enriched: enriched({ ruleNames }),
			upstreamRules
		});
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:tuple']);
		expect(ds[0]!.message).toContain("upstream 'tuple' does not derive");
	});

	it("is a mismatch when the other kind's rule does not derive the form", () => {
		const ds = diagnose({
			ruleCauses: declared(parenthesizedForm, 'list'),
			enriched: enriched({ ruleNames }),
			upstreamRules
		});
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:tuple']);
		expect(ds[0]!.message).toContain("upstream 'list' does not derive");
	});

	it('is a mismatch when the other kind is not an upstream rule', () => {
		const ds = diagnose({
			ruleCauses: declared(parenthesizedForm, 'absent'),
			enriched: enriched({ ruleNames }),
			upstreamRules
		});
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:tuple']);
	});

	it('is a mismatch when no witness is declared', () => {
		const ds = diagnose({
			ruleCauses: { tuple: { kind: 'reauthored', causes: [{ cause: 'accepts-other-kind' }] } },
			enriched: enriched({ ruleNames }),
			upstreamRules
		});
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:tuple']);
	});

	it('derives through a repeat: a longer form of the same rule is accepted, and one the rule cannot produce is not', () => {
		const longer = ['(', { symbol: 'expression' }, ',', { symbol: 'expression' }, ',', ')'];
		const viaRepeat = diagnose({
			ruleCauses: declared(longer, 'tuple'),
			enriched: enriched({ ruleNames }),
			upstreamRules
		});
		expect(viaRepeat).toEqual([]);
		const doubled = diagnose({
			ruleCauses: declared(['(', { symbol: 'expression' }, ',', ',', ')'], 'tuple'),
			enriched: enriched({ ruleNames }),
			upstreamRules
		});
		expect(codesOf(doubled)).toEqual(['rule-cause-mismatch:tuple']);
	});
});

describe('a rule reauthored because upstream reads valid syntax as another rule', () => {
	const str = (value: string) => ({ type: 'STRING', value });
	const sym = (name: string) => ({ type: 'SYMBOL', name });
	const seq = (...members: unknown[]) => ({ type: 'SEQ', members });
	const upstreamRules = {
		splat_type: seq(str('*'), sym('identifier')),
		subscript: seq(sym('expression'), str('['), sym('expression'), str(']')),
		generic_type: seq(sym('identifier'), str('['), sym('expression'), str(']'))
	};
	const ruleNames = new Set(Object.keys(upstreamRules));
	const form = ['*', { symbol: 'generic_type' }];
	const declared = (witness: { form: readonly (string | { symbol: string })[]; read?: string; nodeText?: string }): Record<string, RuleCauseDeclaration> => ({
		splat_type: {
			kind: 'reauthored',
			causes: [{ cause: 'misreads-valid-syntax', witnesses: [{ text: 'x: tuple[*tuple[int]]', kind: 'splat_type', ...witness } as never] }]
		}
	});
	const check = (witness: Parameters<typeof declared>[0]) => diagnose({ ruleCauses: declared(witness), enriched: enriched({ ruleNames }), upstreamRules });

	it('is silent when the upstream rule does not derive the form and the witness names the upstream rule it is read as', () => {
		expect(check({ form, read: 'subscript' })).toEqual([]);
	});

	it('is silent when the upstream rule derives the form and the witness names both readings, as a misread by precedence does', () => {
		expect(check({ form: ['*', { symbol: 'identifier' }], read: 'subscript' })).toEqual([]);
	});

	it('is silent when the witness names a kind upstream shows only by an alias', () => {
		const aliased = { ...upstreamRules, subscript: seq({ type: 'ALIAS', content: str('i32'), named: true, value: 'primitive_type' }, str(']')) };
		const read = (name: string) => diagnose({ ruleCauses: declared({ form, read: name }), enriched: enriched({ ruleNames }), upstreamRules: aliased });
		expect(read('primitive_type')).toEqual([]);
		expect(codesOf(read('primitive'))).toEqual(['rule-cause-mismatch:splat_type']);
	});

	it('is silent when the witness names the text of the node instead, as a misread that nests one kind the other way round does', () => {
		expect(check({ form, nodeText: '*tuple[int]' })).toEqual([]);
	});

	it('is a mismatch when the witness names both a read and a node, or a node its text does not hold at one place', () => {
		for (const [witness, message] of [
			[{ form, read: 'subscript', nodeText: '*tuple[int]' }, 'names both a kind upstream reads it as and the text of a node'],
			[{ form, nodeText: '*list[int]' }, "holds no '*list[int]'"],
			[{ form, nodeText: '' }, "holds no ''"],
			[{ form, nodeText: 'tuple' }, "holds 'tuple' at more than one place"]
		] as const) {
			const ds = check(witness);
			expect(codesOf(ds)).toEqual(['rule-cause-mismatch:splat_type']);
			expect(ds[0]!.message).toContain(message);
		}
	});

	it('is a mismatch when the witness names no read, its own kind, or a kind upstream does not show', () => {
		for (const [read, message] of [
			[undefined, 'names no kind upstream reads it as'],
			['splat_type', "names 'splat_type', the witness kind"],
			['absent', "upstream shows no kind 'absent'"]
		] as const) {
			const ds = check(read === undefined ? { form } : { form, read });
			expect(codesOf(ds)).toEqual(['rule-cause-mismatch:splat_type']);
			expect(ds[0]!.message).toContain(message);
		}
	});
});

describe("a rejected-syntax witness, judged by upstream's parser", () => {
	const sym = (name: string) => ({ type: 'SYMBOL', name });
	const upstreamRules = {
		member_expression: { type: 'SEQ', members: [sym('expression'), sym('optional_chain'), sym('identifier')] },
		expression: sym('identifier'),
		optional_chain: { type: 'STRING', value: '?.' },
		identifier: { type: 'PATTERN', value: '[a-z]+' }
	};
	const form = [{ symbol: 'expression' }, { symbol: 'optional_chain' }, { symbol: 'identifier' }];
	let typescriptParser: TreeParser;
	beforeAll(async () => {
		typescriptParser = treeParser(await upstreamLanguageOf(grammarPackage('typescript')));
	});
	afterAll(() => typescriptParser[Symbol.dispose]());
	const judged = (text: string, parser: TreeParser | undefined) =>
		diagnose({
			ruleCauses: { member_expression: { kind: 'reauthored', causes: [{ cause: 'rejects-valid-syntax', witnesses: [{ text, kind: 'member_expression', form } as never] }] } },
			enriched: enriched({ ruleNames: new Set(Object.keys(upstreamRules)) }),
			upstreamRules,
			authoredRules: upstreamRules,
			upstreamParser: parser
		});

	it("holds a witness upstream's parser reads with an error, though upstream's rules derive its form", () => {
		expect(judged('a?.for;', typescriptParser)).toEqual([]);
	});

	it("refuses a witness upstream's parser reads without an error", () => {
		const ds = judged('a?.b;', typescriptParser);
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:member_expression']);
		expect(ds[0]!.message).toContain("upstream's parser reads its text without an error");
	});

	it('cannot judge a witness without an upstream parser', () => {
		expect(() => judged('a?.for;', undefined)).toThrow(/upstream parser/);
	});

	it('gives a grammar no floor for a witness the parse refuses', () => {
		expect(codesOf(unexpectableExpectEntries('synth', { 'rule-cause-mismatch': ['member_expression'] }))).toEqual(['expect-diagnostics-invalid:undefined']);
	});
});

describe('a rule reauthored because upstream accepts a form the language excludes', () => {
	const str = (value: string) => ({ type: 'STRING', value });
	const sym = (name: string) => ({ type: 'SYMBOL', name });
	const seq = (...members: unknown[]) => ({ type: 'SEQ', members });
	const upstreamRules = {
		getter: seq(str('get'), sym('name'), str('('), { type: 'OPTIONAL', content: sym('parameter') }, str(')'))
	};
	const authoredRules = { getter: seq(str('get'), sym('name'), str('('), str(')')) };
	const ruleNames = new Set(Object.keys(upstreamRules));
	const witness = {
		text: 'get x(a)',
		form: ['get', { symbol: 'name' }, '(', { symbol: 'parameter' }, ')'],
		kind: 'getter',
		production: 'ECMAScript MethodDefinition: get ClassElementName ( )'
	};
	const check = (witnesses: readonly (typeof witness)[] | undefined, authored: Record<string, unknown> = authoredRules) =>
		diagnose({
			ruleCauses: {
				getter: { kind: 'reauthored', causes: [{ cause: 'accepts-invalid-syntax', witnesses: witnesses as never }] }
			},
			enriched: enriched({ ruleNames }),
			upstreamRules,
			authoredRules: authored
		});

	it('is silent when upstream derives the witness form and the authored rule does not', () => {
		expect(check([witness])).toEqual([]);
	});

	it('is a mismatch when upstream does not derive the witness form', () => {
		const ds = check([{ ...witness, form: ['get', { symbol: 'name' }, '(', ',', ')'] }]);
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:getter']);
		expect(ds[0]!.message).toContain("upstream 'getter' does not derive the witness form");
	});

	it('is a mismatch when the authored rule still derives the witness form', () => {
		const ds = check([witness], upstreamRules);
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:getter']);
		expect(ds[0]!.message).toContain('the authored rule still derives');
	});

	it('is a mismatch when the authored grammar has no rule of the witness kind', () => {
		const ds = check([witness], {});
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:getter']);
		expect(ds[0]!.message).toContain("no authored rule 'getter'");
	});

	it('is a mismatch when the authored rule still derives the form through a rule semmetree minted', () => {
		const ds = check([witness], { getter: sym('getter_accessor'), getter_accessor: upstreamRules.getter });
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:getter']);
		expect(ds[0]!.message).toContain('the authored rule still derives');
	});

	it('is a mismatch when the authored rule still derives the form through a left-recursive rule semmetree minted', () => {
		const upstream = { getter: seq(str('x'), str('x')) };
		const choice = (...members: unknown[]) => ({ type: 'CHOICE', members });
		const doubled = { text: 'x x', form: ['x', 'x'], kind: 'getter', production: 'p' };
		const ds = diagnose({
			ruleCauses: { getter: { kind: 'reauthored', causes: [{ cause: 'accepts-invalid-syntax', witnesses: [doubled] }] } },
			enriched: enriched({ ruleNames: new Set(['getter']) }),
			upstreamRules: upstream,
			authoredRules: { getter: sym('variant'), variant: choice(seq(sym('variant'), str('x')), str('x')) }
		});
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:getter']);
		expect(ds[0]!.message).toContain('the authored rule still derives');
	});

	it('reads a symbol upstream also declares as a witness item, not as its body', () => {
		const withName = { ...upstreamRules, name: str('x') };
		const ds = diagnose({
			ruleCauses: { getter: { kind: 'reauthored', causes: [{ cause: 'accepts-invalid-syntax', witnesses: [witness] }] } },
			enriched: enriched({ ruleNames: new Set(Object.keys(withName)) }),
			upstreamRules: withName,
			authoredRules: { ...authoredRules, name: str('x') }
		});
		expect(ds).toEqual([]);
	});

	it('is a mismatch when the witness cites no production', () => {
		expect(codesOf(check([{ ...witness, production: ' ' }]))).toEqual(['rule-cause-mismatch:getter']);
	});

	it('is a mismatch when no witness is declared', () => {
		expect(codesOf(check(undefined))).toEqual(['rule-cause-mismatch:getter']);
	});

	it('judges every witness and names the index of the one that fails', () => {
		const ds = check([witness, { ...witness, form: ['set', { symbol: 'name' }, '(', ')'] }]);
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:getter']);
		expect(ds[0]!.message).toContain('witness 1');
	});

	it('is a witness-verified cause', () => {
		expect(isWitnessVerified({ kind: 'reauthored', causes: [{ cause: 'accepts-invalid-syntax' }] })).toBe(true);
	});
});

describe('a witness form derived through a rule that shows as no node', () => {
	const str = (value: string) => ({ type: 'STRING', value });
	const sym = (name: string) => ({ type: 'SYMBOL', name });
	const seq = (...members: unknown[]) => ({ type: 'SEQ', members });
	const choice = (...members: unknown[]) => ({ type: 'CHOICE', members });
	const upstreamRules = {
		call: seq(sym('callee'), str('('), str(')')),
		callee: choice(sym('identifier'), sym('cast')),
		identifier: { type: 'PATTERN', value: '[a-z]+' },
		cast: seq(sym('identifier'), str('as'), sym('identifier'))
	};
	const authoredRules = { ...upstreamRules, call: seq(sym('identifier'), str('('), str(')')) };
	const witness = {
		text: 'x as F()',
		form: [{ symbol: 'cast' }, '(', ')'],
		kind: 'call',
		production: 'a callee is a left-hand-side expression'
	};
	const check = (lists: { supertypes?: readonly string[]; inline?: readonly string[] }, authored: Record<string, unknown> = authoredRules) =>
		diagnose({
			ruleCauses: { call: { kind: 'reauthored', causes: [{ cause: 'accepts-invalid-syntax', witnesses: [witness] }] } },
			enriched: enriched({ ruleNames: new Set(Object.keys(upstreamRules)) }),
			upstreamRules,
			...lists,
			authoredRules: authored
		});

	it.each([{ supertypes: ['callee'] }, { inline: ['callee'] }])('derives upstream through a visible rule the grammar lists in %o', (lists) => {
		expect(check(lists)).toEqual([]);
	});

	it('does not derive upstream through a visible rule that is neither a supertype nor inline', () => {
		const ds = check({});
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:call']);
		expect(ds[0]!.message).toContain("upstream 'call' does not derive the witness form");
	});

	it('derives the authored rule through an upstream supertype it still references', () => {
		const ds = check({ supertypes: ['callee'] }, upstreamRules);
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:call']);
		expect(ds[0]!.message).toContain('the authored rule still derives');
	});
});

describe('a reauthored declaration judges each of its causes on its own', () => {
	const str = (value: string) => ({ type: 'STRING', value });
	const sym = (name: string) => ({ type: 'SYMBOL', name });
	const seq = (...members: unknown[]) => ({ type: 'SEQ', members });
	const upstreamRules = {
		getter: seq(str('get'), sym('name'), str('('), { type: 'OPTIONAL', content: sym('parameter') }, str(')'))
	};
	const authoredRules = { getter: seq(str('get'), sym('name'), str('('), str(')')) };
	const ruleNames = new Set(Object.keys(upstreamRules));
	const witness = {
		text: 'get x(a)',
		form: ['get', { symbol: 'name' }, '(', { symbol: 'parameter' }, ')'],
		kind: 'getter',
		production: 'ECMAScript MethodDefinition: get ClassElementName ( )',
		ruling: 'the authored rule drops the optional parameter'
	};

	it('gives one mismatch for the one failing cause, and none for the cause that passes', () => {
		const ds = diagnose({
			ruleCauses: {
				getter: {
					kind: 'reauthored',
					causes: [
						{ cause: 'accepts-invalid-syntax', witnesses: [witness] },
						{ cause: 'semantic-gap', witnesses: undefined }
					]
				}
			},
			enriched: enriched({ ruleNames }),
			upstreamRules,
			authoredRules
		});
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:getter']);
	});

	it('a ruled-narrowing witness with no ruling fails, naming that it states no ruling', () => {
		const { ruling: _ruling, ...unruled } = witness;
		const ds = diagnose({
			ruleCauses: { getter: { kind: 'reauthored', causes: [{ cause: 'ruled-narrowing', witnesses: [unruled as never] }] } },
			enriched: enriched({ ruleNames }),
			upstreamRules,
			authoredRules
		});
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:getter']);
		expect(ds[0]!.message).toContain('it states no ruling');
	});

	it('a ruled-narrowing witness with a ruling passes', () => {
		const ds = diagnose({
			ruleCauses: { getter: { kind: 'reauthored', causes: [{ cause: 'ruled-narrowing', witnesses: [witness as never] }] } },
			enriched: enriched({ ruleNames }),
			upstreamRules,
			authoredRules
		});
		expect(codesOf(ds)).toEqual([]);
	});

	it('is not witness-verified when any one of its causes is unwitnessed', () => {
		expect(
			isWitnessVerified({
				kind: 'reauthored',
				causes: [{ cause: 'accepts-invalid-syntax' }, { cause: 'alias-shape' }]
			})
		).toBe(false);
	});
});

describe('unverifiedRuleNames counts a vocabulary helper only when every rule reaching it is verified', () => {
	const verified = {
		kind: 'reauthored' as const,
		causes: [{ cause: 'accepts-invalid-syntax' as const, witnesses: [] as never }]
	};
	const raw = (
		ruleCauses: Record<string, unknown>,
		references: { from: string; to: string }[],
		upstream: string[] = [],
		splitFrom: Record<string, string> = {}
	) =>
		({
			ruleCauses,
			undeclaredRules: [],
			references,
			stages: { raw: { grammar: { rules: Object.fromEntries(upstream.map((name) => [name, {}])) } } },
			splitFrom,
			externals: []
		}) as never;

	it('does not count a helper reached only through verified rules', () => {
		expect(
			unverifiedRuleNames(raw({ verified, helper: { kind: 'vocabulary' } }, [{ from: 'verified', to: 'helper' }]))
		).toEqual([]);
	});

	it('counts a helper reached by an upstream rule', () => {
		expect(unverifiedRuleNames(raw({ helper: { kind: 'vocabulary' } }, [{ from: 'root', to: 'helper' }], ['root']))).toEqual(['helper']);
	});

	it('counts a helper reached by an unverified declaration, and that declaration too', () => {
		const loose = { kind: 'reauthored' as const, causes: [{ cause: 'alias-shape' as const }] };
		expect(
			unverifiedRuleNames(raw({ loose, helper: { kind: 'vocabulary' } }, [{ from: 'loose', to: 'helper' }]))
		).toEqual(['helper', 'loose']);
	});

	it('counts a helper that nothing reaches', () => {
		expect(unverifiedRuleNames(raw({ helper: { kind: 'vocabulary' } }, []))).toEqual(['helper']);
	});

	it('walks through a minted rule to the verified rule above it', () => {
		expect(
			unverifiedRuleNames(
				raw(
					{ verified, helper: { kind: 'vocabulary' } },
					[
						{ from: 'verified', to: 'minted' },
						{ from: 'minted', to: 'helper' }
					]
				)
			)
		).toEqual([]);
	});

	it('reads a hidden copy on the way up as the rule it copies, not as a minted rule to walk past', () => {
		const references = [
			{ from: 'verified', to: 'helper' },
			{ from: '_verified_copy', to: 'helper' },
			{ from: 'root', to: '_verified_copy' }
		];
		const causes = { verified, helper: { kind: 'vocabulary' } };
		expect(unverifiedRuleNames(raw(causes, references, ['root'], { _verified_copy: 'verified' }))).toEqual([]);
		expect(unverifiedRuleNames(raw(causes, references, ['root']))).toEqual(['helper']);
	});

	it('reads a named copy that is its own rules: entry as itself on the way up, not as the rule it copies', () => {
		const causes = { verified, _named_copy: { kind: 'vocabulary' }, helper: { kind: 'vocabulary' } };
		const references = [
			{ from: 'verified', to: '_named_copy' },
			{ from: '_named_copy', to: 'helper' }
		];
		expect(unverifiedRuleNames(raw(causes, references, ['source'], { _named_copy: 'source' }))).toEqual([]);
	});

	it('asks the rules that reach a copy about a reference its source does not make, and the source about one it does', () => {
		const causes = { verified, helper: { kind: 'vocabulary' } };
		const edited = [
			{ from: 'verified', to: '_source_copy' },
			{ from: '_source_copy', to: 'helper' }
		];
		expect(unverifiedRuleNames(raw(causes, edited, ['source'], { _source_copy: 'source' }))).toEqual([]);
		expect(unverifiedRuleNames(raw(causes, [...edited, { from: 'source', to: 'helper' }], ['source'], { _source_copy: 'source' }))).toEqual(['helper']);
	});

	it('does not count a helper reached only through helpers that verified rules reach', () => {
		const causes = { verified, outer: { kind: 'vocabulary' }, inner: { kind: 'vocabulary' } };
		const references = [
			{ from: 'verified', to: 'outer' },
			{ from: 'outer', to: 'inner' }
		];
		expect(unverifiedRuleNames(raw(causes, references))).toEqual([]);
	});

	it('counts a nested helper whose outer helper an upstream rule or an unverified declaration also reaches', () => {
		const loose = { kind: 'reauthored' as const, causes: [{ cause: 'alias-shape' as const }] };
		const causes = { verified, loose, outer: { kind: 'vocabulary' }, inner: { kind: 'vocabulary' } };
		const nested = [
			{ from: 'verified', to: 'outer' },
			{ from: 'outer', to: 'inner' }
		];
		expect(unverifiedRuleNames(raw(causes, [...nested, { from: 'root', to: 'outer' }], ['root']))).toEqual(['inner', 'loose', 'outer']);
		expect(unverifiedRuleNames(raw(causes, [...nested, { from: 'loose', to: 'outer' }]))).toEqual(['inner', 'loose', 'outer']);
	});

	it('does not count a helper cycle that only verified rules reach, and terminates', () => {
		const causes = { verified, a: { kind: 'vocabulary' }, b: { kind: 'vocabulary' } };
		const references = [
			{ from: 'verified', to: 'a' },
			{ from: 'a', to: 'b' },
			{ from: 'b', to: 'a' }
		];
		expect(unverifiedRuleNames(raw(causes, references))).toEqual([]);
	});

	it('counts the same helper cycle when an upstream root also reaches it', () => {
		const causes = { verified, a: { kind: 'vocabulary' }, b: { kind: 'vocabulary' } };
		const references = [
			{ from: 'verified', to: 'a' },
			{ from: 'a', to: 'b' },
			{ from: 'b', to: 'a' },
			{ from: 'root', to: 'b' }
		];
		expect(unverifiedRuleNames(raw(causes, references, ['root']))).toEqual(['a', 'b']);
	});

	it('counts a helper that is itself a root: the start rule, an extra, an external or the word', () => {
		const causes = { verified, start: { kind: 'vocabulary' }, extra: { kind: 'vocabulary' }, external: { kind: 'vocabulary' }, word: { kind: 'vocabulary' } };
		const references = ['start', 'extra', 'external', 'word'].map((to) => ({ from: 'verified', to }));
		const rooted = {
			...(raw(causes, references) as object),
			rules: { start: {}, verified: {} },
			extras: [{ type: 'SYMBOL', name: 'extra' }],
			externals: [{ type: 'SYMBOL', name: 'external' }],
			word: 'word'
		} as never;
		expect(unverifiedRuleNames(rooted)).toEqual(['external', 'extra', 'start', 'word']);
	});
});

describe('a reauthored declaration with an empty cause list', () => {
	const str = (value: string) => ({ type: 'STRING', value });
	const sym = (name: string) => ({ type: 'SYMBOL', name });
	const seq = (...members: unknown[]) => ({ type: 'SEQ', members });
	const upstreamRules = { getter: seq(str('get'), sym('name'), str('('), { type: 'OPTIONAL', content: sym('parameter') }, str(')')) };
	const authoredRules = { getter: seq(str('get'), sym('name'), str('('), str(')')) };

	it('is a blocking rule-cause-missing record', () => {
		const ds = diagnose({
			ruleCauses: { getter: { kind: 'reauthored', causes: [] } as never },
			enriched: enriched({ ruleNames: new Set(Object.keys(upstreamRules)) }),
			upstreamRules,
			authoredRules
		});
		expect(ds).toEqual([
			expect.objectContaining({
				code: 'rule-cause-missing',
				canProceed: false,
				message: expect.stringMatching(/^rules: 'getter' is declared reauthored with no cause/)
			})
		]);
	});

	it('is not witness-verified', () => {
		expect(isWitnessVerified({ kind: 'reauthored', causes: [] } as never)).toBe(false);
	});

	it('a sparse one-hole declaration is a blocking rule-cause-missing, unverified', () => {
		const declaration = ruleCauseOf(reauthored(Array(1) as never, () => 1))!;
		const ds = diagnose({
			ruleCauses: { getter: declaration },
			enriched: enriched({ ruleNames: new Set(Object.keys(upstreamRules)) }),
			upstreamRules,
			authoredRules
		});
		expect(ds).toEqual([expect.objectContaining({ code: 'rule-cause-missing', canProceed: false })]);
		expect(isWitnessVerified(declaration)).toBe(false);
	});

	it('is counted as unverified', () => {
		const raw = {
			ruleCauses: { getter: { kind: 'reauthored', causes: [] } },
			undeclaredRules: [],
			references: [],
			stages: { raw: { grammar: { rules: {} } } }
		} as never;
		expect(unverifiedRuleNames(raw)).toContain('getter');
	});
});

describe('a ruled-narrowing ruling is stated in words', () => {
	const str = (value: string) => ({ type: 'STRING', value });
	const sym = (name: string) => ({ type: 'SYMBOL', name });
	const seq = (...members: unknown[]) => ({ type: 'SEQ', members });
	const upstreamRules = { getter: seq(str('get'), sym('name'), str('('), { type: 'OPTIONAL', content: sym('parameter') }, str(')')) };
	const authoredRules = { getter: seq(str('get'), sym('name'), str('('), str(')')) };
	const ruleNames = new Set(Object.keys(upstreamRules));
	const withRuling = (ruling: string) => ({
		text: 'get x(a)',
		form: ['get', { symbol: 'name' }, '(', { symbol: 'parameter' }, ')'],
		kind: 'getter',
		ruling
	});
	const judge = (ruling: string) =>
		diagnose({
			ruleCauses: { getter: { kind: 'reauthored', causes: [{ cause: 'ruled-narrowing', witnesses: [withRuling(ruling) as never] }] } },
			enriched: enriched({ ruleNames }),
			upstreamRules,
			authoredRules
		});
	const reason = 'its ruling cites a PR, spec or task number or holds no word, where it must state the constraint in words';

	it.each(['PR-137', 'ADR-0009', 'spec 026', 'R11', 'task 8', '#916', '42', 'plan 3', 'PR: 916', 'spec: 026', 'task: 8'])('refuses a ruling that is only %s', (ruling) => {
		const ds = judge(ruling);
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:getter']);
		expect(ds[0]!.message).toContain(reason);
	});

	it('refuses a bare requirement id in prose', () => {
		const ds = judge('the identifier R11 is reserved');
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:getter']);
		expect(ds[0]!.message).toContain(reason);
	});

	it('accepts a requirement id quoted as code in backticks', () => {
		expect(judge('the identifier `R11` is reserved')).toEqual([]);
	});

	it.each(['uses `PR-137`', 'see `#916`'])('refuses a planning reference quoted as code: %s', (ruling) => {
		const ds = judge(ruling);
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:getter']);
		expect(ds[0]!.message).toContain(reason);
	});

	it.each([
		'See tasks 8 and 9',
		'per specs 026',
		'PRs 12 and 13',
		'pull-request 9',
		'the parser plans 3 passes',
		'See pull request 916',
		'See specification 026',
		'Per task no. 8',
		'A backreference to capture group #1 is forbidden unless that group precedes it'
	])('refuses a planning reference in words: %s', (ruling) => {
		const ds = judge(ruling);
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:getter']);
		expect(ds[0]!.message).toContain(reason);
	});

	it.each([
		'A backreference to capture group 1 is forbidden unless that group precedes it',
		'the specification forbids 2 adjacent commas',
		'Apr 2 release',
		'the parser makes 3 passes'
	])('accepts a ruling that names no planning reference: %s', (ruling) => {
		expect(judge(ruling)).toEqual([]);
	});

	it('refuses a ruling that is only code', () => {
		const ds = judge('`R11`');
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:getter']);
		expect(ds[0]!.message).toContain(reason);
	});

	it('accepts a ruling that states the constraint in words', () => {
		expect(judge('the authored rule drops the optional parameter')).toEqual([]);
	});
});


describe('a helper that serves a witnessed reauthoring', () => {
	const verified = { kind: 'reauthored' as const, causes: [{ cause: 'accepts-invalid-syntax' as const, witnesses: [] as never }] };
	const loose = { kind: 'reauthored' as const, causes: [{ cause: 'alias-shape' as const }] };
	const serving = (serves: string) => ({ kind: 'vocabulary' as const, serves });
	const raw = (ruleCauses: Record<string, unknown>, references: { from: string; to: string }[], upstream: string[] = [], splitFrom: Record<string, string> = {}) =>
		({
			ruleCauses,
			undeclaredRules: [],
			references,
			stages: { raw: { grammar: { rules: Object.fromEntries(upstream.map((name) => [name, {}])) } } },
			splitFrom,
			externals: []
		}) as never;
	const judged = (input: never) =>
		codesOf(diagnoseRuleCauses({ grammar: 'synth', raw: input, enriched: enriched({ ruleNames: new Set(['block']) }) })).filter((code) => code.startsWith('vocabulary-serves-'));

	it('leaves the count even when an upstream rule reaches it', () => {
		const input = raw({ block: verified, labelled: serving('block') }, [
			{ from: 'labelled', to: 'block' },
			{ from: 'root', to: 'labelled' }
		], ['root', 'block']);
		expect(unverifiedRuleNames(input)).toEqual([]);
		expect(judged(input)).toEqual([]);
	});

	it('is linked through another helper that serves the same rule', () => {
		const input = raw({ block: verified, labelled: serving('block'), either: serving('block') }, [
			{ from: 'either', to: 'labelled' },
			{ from: 'labelled', to: 'block' },
			{ from: 'root', to: 'either' }
		], ['root', 'block']);
		expect(unverifiedRuleNames(input)).toEqual([]);
		expect(judged(input)).toEqual([]);
	});

	it('is unrelated when only the served rule references it: the link runs from the helper', () => {
		const input = raw({ block: verified, labelled: serving('block') }, [
			{ from: 'block', to: 'labelled' },
			{ from: 'root', to: 'labelled' }
		], ['root', 'block']);
		expect(unverifiedRuleNames(input)).toEqual(['labelled']);
		expect(judged(input)).toEqual(['vocabulary-serves-unrelated:labelled']);
	});

	it('is unrelated when it reaches only a copy of the served rule whose body does not reach the served rule', () => {
		const input = raw({ block: verified, labelled: serving('block') }, [{ from: 'labelled', to: '_block_labelled' }], ['block'], { _block_labelled: 'block' });
		expect(unverifiedRuleNames(input)).toEqual(['labelled']);
		expect(judged(input)).toEqual(['vocabulary-serves-unrelated:labelled']);
	});

	it('is linked through a copy whose body references the served rule', () => {
		const input = raw({ block: verified, labelled: serving('block') }, [
			{ from: 'labelled', to: '_inner_labelled' },
			{ from: '_inner_labelled', to: 'block' }
		], ['block', 'inner'], { _inner_labelled: 'inner' });
		expect(unverifiedRuleNames(input)).toEqual([]);
		expect(judged(input)).toEqual([]);
	});

	it('is unwitnessed when the served rule is not witness-verified', () => {
		const input = raw({ block: loose, labelled: serving('block') }, [{ from: 'labelled', to: 'block' }], ['block']);
		expect(unverifiedRuleNames(input)).toEqual(['block', 'labelled']);
		expect(judged(input)).toEqual(['vocabulary-serves-unwitnessed:labelled']);
	});

	it('does not explain a plain helper that an unverified rule also reaches', () => {
		const input = raw({ block: verified, loose, labelled: serving('block'), plain: { kind: 'vocabulary' } }, [
			{ from: 'labelled', to: 'block' },
			{ from: 'labelled', to: 'plain' },
			{ from: 'loose', to: 'plain' }
		], ['block', 'loose']);
		expect(unverifiedRuleNames(input)).toEqual(['loose', 'plain']);
	});

	it('stays counted when its serving fails, though a verified rule reaches it, and so does a plain helper it reaches', () => {
		const input = raw({ ok: verified, block: loose, labelled: serving('block'), plain: { kind: 'vocabulary' } }, [
			{ from: 'ok', to: 'labelled' },
			{ from: 'labelled', to: 'block' },
			{ from: 'labelled', to: 'plain' }
		], ['ok', 'block']);
		expect(unverifiedRuleNames(input)).toEqual(['block', 'labelled', 'plain']);
		expect(judged(input)).toEqual(['vocabulary-serves-unwitnessed:labelled']);
	});

	it('stays counted when it is unrelated to what it serves, though a verified rule reaches it', () => {
		const input = raw({ ok: verified, block: verified, labelled: serving('block') }, [{ from: 'ok', to: 'labelled' }], ['ok', 'block']);
		expect(unverifiedRuleNames(input)).toEqual(['labelled']);
		expect(judged(input)).toEqual(['vocabulary-serves-unrelated:labelled']);
	});
});

describe('a reserved set reauthored because upstream accepts a word the language reserves', () => {
	const str = (value: string) => ({ type: 'STRING', value });
	const sym = (name: string) => ({ type: 'SYMBOL', name });
	const seq = (...members: unknown[]) => ({ type: 'SEQ', members });
	const reserved = (context_name: string, content: unknown) => ({ type: 'RESERVED', context_name, content });
	const rules = {
		let_declaration: seq(str('let'), sym('identifier'), str('='), sym('integer_literal'), str(';')),
		function_item: seq(str('fn'), sym('identifier')),
		identifier: { type: 'PATTERN', value: '[a-z]+' },
		integer_literal: { type: 'PATTERN', value: '[0-9]+' }
	};
	const keywords = { global: [str('fn'), str('let')] };
	const witness = {
		text: 'fn f() { let fn = 1; }',
		form: ['let', 'fn', '=', { symbol: 'integer_literal' }, ';'],
		kind: 'let_declaration',
		production: 'Rust reference IDENTIFIER_OR_KEYWORD: a strict keyword is no identifier'
	};
	const judge = ({
		witnesses = [witness],
		declaration = { kind: 'reauthored', causes: [{ cause: 'accepts-invalid-syntax', witnesses: witnesses as never }] },
		authoredRules = rules,
		authoredReserved = keywords,
		upstreamReserved,
		set = 'global'
	}: {
		witnesses?: readonly (typeof witness)[];
		declaration?: RuleCauseDeclaration;
		authoredRules?: Record<string, unknown>;
		authoredReserved?: Record<string, readonly unknown[]>;
		upstreamReserved?: Record<string, readonly unknown[]>;
		set?: string;
	} = {}) =>
		diagnose({
			reservedCauses: { [set]: declaration },
			enriched: enriched({ ruleNames: new Set(Object.keys(rules)) }),
			upstreamRules: rules,
			upstreamWords: { word: 'identifier', ...(upstreamReserved === undefined ? {} : { reserved: upstreamReserved }) },
			authoredRules,
			authoredWords: { word: 'identifier', reserved: authoredReserved }
		});

	it("verifies rust's `let fn = 1;` witness: upstream reads `fn` as the word, and the authored global set refuses it", () => {
		expect(judge()).toEqual([]);
	});

	it('is a mismatch when the set does not hold the word the witness spells', () => {
		const ds = judge({ witnesses: [{ ...witness, text: 'fn f() { let x = 1; }', form: ['let', 'x', '=', { symbol: 'integer_literal' }, ';'] }] });
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:global']);
		expect(ds[0]!.message).toContain("reserved: 'global'");
		expect(ds[0]!.message).toContain('the authored rule still derives');
	});

	it('is a mismatch when another set refuses the word, not the set judged', () => {
		const ds = judge({ set: 'unrelated', authoredReserved: { ...keywords, unrelated: [str('unused')] } });
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:unrelated']);
		expect(ds[0]!.message).toContain("reserved: 'unrelated'");
		expect(ds[0]!.message).toContain('the authored rule still derives the witness form');
	});

	it('is a mismatch when the authored rule refuses the form with every set as upstream has it', () => {
		const changed = { ...rules, let_declaration: seq(str('let'), str('mut'), sym('identifier'), str('='), sym('integer_literal'), str(';')) };
		const ds = judge({ authoredRules: changed });
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:global']);
		expect(ds[0]!.message).toContain('the authored rule refuses the witness form without the set');
	});

	it('verifies each of two sets that both refuse the word', () => {
		const loose = { ...rules, let_declaration: seq(str('let'), reserved('loose', sym('identifier')), str('='), sym('integer_literal'), str(';')) };
		expect(judge({ set: 'loose', authoredRules: loose, authoredReserved: { ...keywords, loose: [str('fn')] } })).toEqual([]);
	});

	it("is a mismatch when upstream's own set already refuses the word", () => {
		const ds = judge({ upstreamReserved: keywords });
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:global']);
		expect(ds[0]!.message).toContain("upstream 'let_declaration' does not derive the witness form");
	});

	it("reads a word inside a `reserved()` wrapper against the wrapper's set", () => {
		const loose = { ...rules, let_declaration: seq(str('let'), reserved('loose', sym('identifier')), str('='), sym('integer_literal'), str(';')) };
		const ds = judge({ authoredRules: loose, authoredReserved: { ...keywords, loose: [str('let')] } });
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:global']);
		expect(ds[0]!.message).toContain('the authored rule still derives');
	});

	it("reads a word inside another rule against the global set, even when a wrapper holds that rule's reference", () => {
		const nested = {
			...rules,
			let_declaration: seq(str('let'), reserved('loose', sym('_binding')), str('='), sym('integer_literal'), str(';')),
			_binding: sym('identifier')
		};
		expect(judge({ authoredRules: nested, authoredReserved: { ...keywords, loose: [str('let')] } })).toEqual([]);
	});

	it('reads the word, judged as the witness kind itself, against the global set', () => {
		expect(judge({ witnesses: [{ ...witness, form: ['fn'], kind: 'identifier' }] })).toEqual([]);
	});

	const bare = (authoredReserved: Record<string, readonly unknown[]>, upstreamReserved: Record<string, readonly unknown[]>) =>
		diagnose({
			undeclaredReserved: Object.keys(authoredReserved),
			enriched: enriched({ ruleNames: new Set(Object.keys(rules)) }),
			upstreamRules: rules,
			upstreamWords: { word: 'identifier', reserved: upstreamReserved },
			authoredRules: rules,
			authoredWords: { word: 'identifier', reserved: authoredReserved }
		});

	it("passes python's global restated bare, its words as upstream's", () => {
		const global = [str('print'), str('exec')];
		expect(bare({ global }, { global })).toEqual([]);
	});

	it("passes typescript's properties restated bare beside the global set, its words as upstream's in another order", () => {
		expect(bare({ properties: [str('get'), str('set')] }, { global: [str('class')], properties: [str('set'), str('get')] })).toEqual([]);
	});

	it("passes rust's tokens declared bare and empty, where upstream has no set of that name", () => {
		expect(bare({ tokens: [] }, { global: [str('fn')] })).toEqual([]);
	});

	it("passes a bare set that repeats the grammar's own global words, which its global declares, and refuses one with other words", () => {
		const global = [str('class'), str('if')];
		expect(codesOf(bare({ global, class_name: [str('if'), str('class'), sym('_upper')] }, {}))).toEqual(['rule-cause-missing:global']);
		expect(codesOf(bare({ global, class_name: [str('if')] }, {}))).toEqual(['rule-cause-missing:class_name', 'rule-cause-missing:global']);
	});

	it('refuses a bare set with one word added to upstream’s', () => {
		const ds = bare({ global: [str('print'), str('exec'), str('async')] }, { global: [str('print'), str('exec')] });
		expect(codesOf(ds)).toEqual(['rule-cause-missing:global']);
		expect(ds[0]!.message).toContain("reserved: 'global'");
	});

	it('refuses a bare set with words where upstream has no set of that name', () => {
		expect(codesOf(bare({ tokens: [str('macro_rules')] }, { global: [str('fn')] }))).toEqual(['rule-cause-missing:tokens']);
	});

	it('refuses a cause that does not narrow the word', () => {
		const ds = judge({ declaration: { kind: 'reauthored', causes: [{ cause: 'alias-shape' }] } });
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:global']);
		expect(ds[0]!.message).toContain("reserved: 'global'");
	});

	it('refuses a set declared as vocabulary', () => {
		const ds = judge({ declaration: { kind: 'vocabulary' } });
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:global']);
		expect(ds[0]!.message).toContain("reserved: 'global'");
	});
});

describe("python's `{**_}`: a reserved context the rules carry on the node it wraps", () => {
	const str = (value: string) => ({ type: 'STRING', value });
	const sym = (name: string) => ({ type: 'SYMBOL', name });
	const seq = (...members: unknown[]) => ({ type: 'SEQ', members });
	const rules = {
		splat_pattern_dictionary: seq(str('**'), sym('identifier')),
		identifier: { type: 'PATTERN', value: '[_a-z]+' }
	};
	const authoredRules = { ...rules, splat_pattern_dictionary: seq(str('**'), { ...sym('identifier'), reservedWordsets: ['pattern_capture_target'] }) };
	const witness = {
		text: 'match x:\n    case {**_}: pass\n',
		form: ['**', '_'],
		kind: 'splat_pattern_dictionary',
		production: "CPython double_star_pattern: '**' pattern_capture_target, and a capture target is a NAME other than '_'"
	};
	const declared: RuleCauseDeclaration = { kind: 'reauthored', causes: [{ cause: 'accepts-invalid-syntax', witnesses: [witness] as never }] };
	const judged = (on: { rule?: boolean; set?: boolean }) =>
		diagnose({
			...(on.rule ? { ruleCauses: { splat_pattern_dictionary: declared } } : {}),
			...(on.set ? { reservedCauses: { pattern_capture_target: declared } } : {}),
			enriched: enriched({ ruleNames: new Set(Object.keys(rules)) }),
			upstreamRules: rules,
			upstreamWords: { word: 'identifier', reserved: { global: [str('match')] } },
			authoredRules,
			authoredWords: { word: 'identifier', reserved: { global: [str('match')], pattern_capture_target: [str('_')] } }
		});

	it('verifies the rule: the identifier reads under its own context, which refuses `_`', () => {
		expect(judged({ rule: true })).toEqual([]);
	});

	it('verifies the set: without it the authored rule derives `{**_}`, and with it the rule refuses it', () => {
		expect(judged({ set: true })).toEqual([]);
	});
});

describe("typescript's `let enum = 1;`: the word reads every text its matcher accepts", () => {
	const str = (value: string) => ({ type: 'STRING', value });
	const sym = (name: string) => ({ type: 'SYMBOL', name });
	const seq = (...members: unknown[]) => ({ type: 'SEQ', members });
	const rules = {
		lexical_declaration: seq(str('let'), sym('identifier'), str('='), sym('number'), str(';')),
		identifier: { type: 'TOKEN', content: seq({ type: 'PATTERN', value: '[a-z]' }, { type: 'REPEAT', content: { type: 'PATTERN', value: '[a-z0-9]' } }) },
		number: { type: 'PATTERN', value: '[0-9]+' }
	};
	const witness = {
		text: 'let enum = 1;',
		form: ['let', 'enum', '=', { symbol: 'number' }, ';'],
		kind: 'lexical_declaration',
		production: 'ECMAScript ReservedWord: `enum` is reserved, so a BindingIdentifier is never `enum`'
	};
	const declared: RuleCauseDeclaration = { kind: 'reauthored', causes: [{ cause: 'accepts-invalid-syntax', witnesses: [witness] as never }] };

	it('verifies a global set that adds `enum`, though no one pattern of the word spans it', () => {
		expect(
			diagnose({
				reservedCauses: { global: declared },
				enriched: enriched({ ruleNames: new Set(Object.keys(rules)) }),
				upstreamRules: rules,
				upstreamWords: { word: 'identifier', reserved: { global: [str('let')] } },
				authoredRules: rules,
				authoredWords: { word: 'identifier', reserved: { global: [str('let'), str('enum')] } }
			})
		).toEqual([]);
	});
});

describe('a narrowing the derivation cannot see, because the lexer makes it', () => {
	const str = (value: string) => ({ type: 'STRING', value });
	const sym = (name: string) => ({ type: 'SYMBOL', name });
	const upstreamRules = { unary: { type: 'SEQ', members: [str('-'), sym('operand')] } };
	const authoredRules = {
		unary: { type: 'CHOICE', members: [{ type: 'SEQ', members: [str('-'), sym('operand')] }, { type: 'SEQ', members: [str('--'), sym('_never')] }] }
	};
	const witness = { text: '--x', counterpart: '- -x', form: ['-', { symbol: 'operand' }], kind: 'unary', production: 'the next token is the longest one' };
	const parserRefusing = (...refused: string[]): TreeParser => ({
		parse: (text) => {
			const bad = refused.includes(text);
			return { root: { isError: bad, isMissing: false, hasError: bad, children: [] } as never, [Symbol.dispose]: () => {} };
		},
		[Symbol.dispose]: () => {}
	});
	const judged = (over: { witness?: object; upstream?: TreeParser; ours?: TreeParser; sentinels?: readonly string[] } = {}) =>
		diagnose({
			ruleCauses: { unary: { kind: 'reauthored', causes: [{ cause: 'accepts-invalid-syntax', witnesses: [{ ...witness, ...over.witness } as never] }] } },
			enriched: enriched({ ruleNames: new Set(['unary']) }),
			upstreamRules,
			authoredRules,
			sentinels: over.sentinels ?? ['_never'],
			upstreamParser: 'upstream' in over ? over.upstream : parserRefusing(),
			authoredParser: 'ours' in over ? over.ours : parserRefusing('--x')
		});

	it("holds when upstream's parser reads the text and ours refuses it, and both read the counterpart", () => {
		expect(judged()).toEqual([]);
	});

	it.each([
		['our parser reads the text', { ours: parserRefusing() }, 'our parser reads its text without an error'],
		["upstream's parser refuses the text", { upstream: parserRefusing('--x') }, "upstream's parser reads its text with an error"],
		['our parser refuses the counterpart', { ours: parserRefusing('--x', '- -x') }, 'our parser reads its counterpart with an error'],
		['no counterpart is given', { witness: { counterpart: undefined } }, 'it gives no counterpart'],
		['the counterpart is not the text with its tokens kept apart', { witness: { counterpart: 'x' } }, 'differs from its text in more than white space'],
		['the rule holds no arm that needs a sentinel', { sentinels: [] }, 'the authored rule still derives the witness form']
	])('fails when %s', (_, over, reason) => {
		const ds = judged(over as never);
		expect(codesOf(ds)).toEqual(['rule-cause-mismatch:unary']);
		expect(ds[0]!.message).toContain(reason);
	});

	it('cannot judge without our parser', () => {
		expect(() => judged({ ours: undefined })).toThrow(/our parser/);
	});
});
