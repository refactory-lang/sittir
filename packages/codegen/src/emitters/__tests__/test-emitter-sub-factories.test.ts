import type { NodeMapWithIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import { assemblePredicted } from '../../__tests__/helpers/linked.ts';
import { CHOICE, FIELD, PATTERN, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { describe, it, expect } from 'vitest';
import type { Rule } from '@semmetree/model/rule';
import type { RawGrammar } from '../../compiler/types.ts';
import { stampAutomaticVariants } from '../../dsl/automatic-variants.ts';
import { predictedSymbolSourceOf } from '../../dsl/symbol-table.ts';
import { nodeTestsEmitInput } from '../test.ts';
import { printValueExpression } from '../value-expression.ts';
import type { NodeTestCase } from '../inputs/tests.ts';
import { evaluatePackage } from '../../dsl/evaluate-package.ts';
import { grammarPackage } from '../../grammars.ts';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';
import { tokenSeam } from '../render-body.ts';
import { slot, text } from '@semmetree/model/render-body';

// ---------------------------------------------------------------------------
// Same synthetic grammar shape as overlays/polymorphs.ts's own test fixture:
// `comment` — envelope, sole choice slot, two kind arms (residual ∅,
// positional parent) — so its sub-factories are `doc` and `plain`.
// ---------------------------------------------------------------------------

function labelArms(rules: Record<string, Rule<'evaluate'>>): Record<string, Rule<'evaluate'>> {
	const stamped = { ...rules } as Record<string, Rule>;
	stampAutomaticVariants(
		stamped,
		new Set(),
		new Set(),
		new Set(),
		predictedSymbolSourceOf({ rules: stamped as never, externals: [], inline: [], supertypes: [], extras: [], word: null }),
		new Set()
	);
	return stamped as Record<string, Rule<'evaluate'>>;
}

function buildNodeMap(rules: Record<string, Rule<'evaluate'>>): NodeMapWithIdTables {
	const raw: RawGrammar = {
		name: 'synth',
		fileTypes: [],
		rules: labelArms(rules),
		ruleCatalog: { byId: new Map(), rootsByKind: new Map(), classificationById: new Map() },
		evaluateSynthesized: new Set<string>(),
		extras: [],
		externals: [],
		supertypes: [],
		factoryInline: [],
		inline: [],
		conflicts: [],
		precedences: [],
		word: null,
		wordMatcher: undefined,
		references: []
	};
	return assemblePredicted(raw);
}

function commentNodeMap(): NodeMapWithIdTables {
	return buildNodeMap({
		comment: {
			type: CHOICE,
			members: [
				{ type: SYMBOL, name: 'comment_doc' },
				{ type: SYMBOL, name: 'comment_plain' }
			]
		},
		comment_doc: {
			type: SEQ,
			members: [
				{ type: STRING, value: '///' },
				{ type: FIELD, name: 'text', content: { type: SYMBOL, name: 'comment_text' } }
			]
		},
		comment_plain: {
			type: SEQ,
			members: [
				{ type: STRING, value: '//' },
				{ type: FIELD, name: 'text', content: { type: SYMBOL, name: 'comment_text' } }
			]
		},
		comment_text: { type: PATTERN, value: '[a-z]+' }
	});
}

const built = (each: NodeTestCase): string => {
	const [first] = each.statements;
	return first?.kind === 'boundValue' ? printValueExpression(first.value) : '';
};

const assertsText = (cases: readonly NodeTestCase[]): boolean => cases.some((each) => each.statements.some((statement) => statement.kind === 'expectation' && statement.matcher.kind === 'toBeGreaterThanZero'));

const casesOf = (config: Parameters<typeof nodeTestsEmitInput>[0], title: string): readonly NodeTestCase[] => nodeTestsEmitInput(config).blocks.find((block) => block.title === title)?.cases ?? [];

describe('node test sub-factories', () => {
	it('states one case per sub-factory in a sub-factories block', () => {
		const { nodeMap, generatedIdTables } = commentNodeMap();
		const cases = casesOf({ grammar: 'synth', nodeMap, generatedIdTables }, 'comment sub-factories');

		expect(cases.map((each) => each.title)).toEqual(['doc builds the parent', 'plain builds the parent']);
		expect(built(cases[0]!)).toContain('ir.comment.doc(');
		expect(built(cases[1]!)).toContain('ir.comment.plain(');
		expect(assertsText(cases)).toBe(true);
	});

	it('states the reason on a known-failing sub-factory case', () => {
		const { nodeMap, generatedIdTables } = commentNodeMap();
		const cases = casesOf({ grammar: 'synth', nodeMap, generatedIdTables, expectTestFailures: { 'comment.doc': 'render omits doc marker' } }, 'comment sub-factories');

		expect(cases.map((each) => each.knownFailure)).toEqual(['render omits doc marker', undefined]);
	});

	it('asserts a non-empty render only for a kind whose render writes text', () => {
		const { nodeMap, generatedIdTables } = commentNodeMap();
		const sections = (renderBodies: Parameters<typeof nodeTestsEmitInput>[0]['renderBodies']) =>
			nodeTestsEmitInput({ grammar: 'synth', nodeMap, generatedIdTables, renderBodies }).blocks.filter((block) => block.title.startsWith('comment'));
		const layoutOnly = new Map([['comment', [...tokenSeam('\n'), ...slot('content')]], ['comment_doc', tokenSeam('\n')], ['comment_plain', tokenSeam('\n')]]);
		for (const section of sections(layoutOnly)) expect(assertsText(section.cases)).toBe(false);
		const written = new Map([['comment', [...text('//'), ...slot('content')]]]);
		expect(assertsText(sections(written).flatMap((section) => section.cases))).toBe(true);
	});
});

describe('node test sub-factories under a choice of arms', () => {
	it("fills the slot the parent's arm needs beside the sub-factory's slot", async () => {
		const { nodeMap, generatedIdTables } = assemblePredicted(await evaluatePackage(grammarPackage('csharp')));
		const cases = casesOf({ grammar: 'csharp', nodeMap, generatedIdTables }, 'recursive_pattern sub-factories');

		expect(cases.map((each) => each.title)).toEqual(['discard builds the parent', 'parenthesizedVariableDesignation builds the parent', 'identifier builds the parent']);
		for (const each of cases) expect(built(each)).toMatch(/\b(positionalPatternClause|propertyPatternClause):/);
	}, FULL_PIPELINE_TIMEOUT);
});
