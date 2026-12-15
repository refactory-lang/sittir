import type { NodeMapWithIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import { assemblePredicted } from '../../__tests__/helpers/linked.ts';
import { CHOICE, FIELD, PATTERN, SEQ, STRING, SYMBOL } from '@sittir/model/rule-types'; // @rule-type-consts
import { describe, it, expect } from 'vitest';
import type { Rule } from '@sittir/model/rule';
import type { RawGrammar } from '../../compiler/types.ts';
import { stampAutomaticVariants } from '../../dsl/automatic-variants.ts';
import { predictedSymbolSourceOf } from '../../dsl/symbol-table.ts';
import { emitTests } from '../test.ts';
import { evaluatePackage } from '../../dsl/evaluate-package.ts';
import { grammarPackage } from '../../grammars.ts';
import { FULL_PIPELINE_TIMEOUT } from '@sittir/model/timeouts';
import { tokenSeam } from '../render-body.ts';
import { slot, text } from '@sittir/model/render-body';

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
		predictedSymbolSourceOf({ rules: stamped as never, externals: [], inline: [], supertypes: [], extras: [], word: null })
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

describe('emitTests sub-factories', () => {
	it('emits a sub-factories describe block with one test per sub-factory', () => {
		const { nodeMap, generatedIdTables } = commentNodeMap();
		const text = emitTests({ grammar: 'synth', nodeMap, generatedIdTables });

		expect(text).toContain("describe('comment sub-factories'");
		expect(text).toContain('ir.comment.doc(');
		expect(text).toContain('ir.comment.plain(');
		expect(text).toContain("it('doc builds the parent'");
		expect(text).toContain('expect(node.$render!().length).toBeGreaterThan(0);');
	});

	it('pins a known-failing sub-factory case with it.skip and a reason comment', () => {
		const { nodeMap, generatedIdTables } = commentNodeMap();
		const text = emitTests({
			grammar: 'synth',
			nodeMap,
			generatedIdTables,
			expectTestFailures: { 'comment.doc': 'render omits doc marker' }
		});

		expect(text).toContain('// known-failing: render omits doc marker');
		expect(text).toContain("it.skip('doc builds the parent'");
	});

	it('asserts a non-empty render only for a kind whose render writes text', () => {
		const { nodeMap, generatedIdTables } = commentNodeMap();
		const sections = (bodies: Parameters<typeof emitTests>[0]['renderBodies']) =>
			emitTests({ grammar: 'synth', nodeMap, generatedIdTables, renderBodies: bodies }).split("describe('").filter((section) => section.startsWith('comment'));
		const layoutOnly = new Map([['comment', [...tokenSeam('\n'), ...slot('content')]], ['comment_doc', tokenSeam('\n')], ['comment_plain', tokenSeam('\n')]]);
		for (const section of sections(layoutOnly)) expect(section).not.toContain('toBeGreaterThan(0)');
		const written = new Map([['comment', [...text('//'), ...slot('content')]]]);
		expect(sections(written).join('')).toContain('expect(node.$render!().length).toBeGreaterThan(0);');
	});
});

describe('emitTests sub-factories under a choice of arms', () => {
	it("fills the slot the parent's arm needs beside the sub-factory's slot", async () => {
		const { nodeMap, generatedIdTables } = assemblePredicted(await evaluatePackage(grammarPackage('csharp')));
		const section = emitTests({ grammar: 'csharp', nodeMap, generatedIdTables })
			.split("describe('")
			.find((text) => text.startsWith('recursive_pattern sub-factories'));
		const cases = section?.split("it('").slice(1) ?? [];
		expect(cases.map((text) => text.slice(0, text.indexOf("'")))).toEqual(['discard builds the parent', 'parenthesizedVariableDesignation builds the parent']);
		for (const text of cases) expect(text).toMatch(/\b(positionalPatternClause|propertyPatternClause):/);
	}, FULL_PIPELINE_TIMEOUT);
});
