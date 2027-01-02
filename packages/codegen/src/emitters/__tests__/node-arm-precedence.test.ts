import { NO_JOINS } from '@semmetree/model/join-seams';
import { ALIAS, CHOICE, FIELD, PATTERN, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { describe, expect, it } from 'vitest';
import { AssembledBranch, AssembledEnum, AssembledPattern, AssembledSupertype } from '../../compiler/model/node-map.ts';
import type { AssembledNode } from '../../compiler/model/node-map.ts';
import type { GeneratedIdTables } from '../../dsl/symbol-table.ts';
import type { ChoiceRule, SeqRule } from '@semmetree/model/rule';
import { emitRenderModule } from '../render-module.ts';
import { emittedTemplates } from './support/emitted-templates.ts';
import { slot } from '@semmetree/model/render-body';
import { makeNodeMapWith } from '../../__tests__/helpers/node-map-fixtures.ts';
import { flatten } from '../../compiler/flatten.ts';
import { nodeRsText } from './node-rs-text.ts';

const kindEntries = [
	{ id: 28, kind: 'u8', symbolName: 'primitive_type', literalText: 'u8', anon: true },
	{ id: 2, kind: 'bool', symbolName: 'primitive_type', literalText: 'bool', anon: true }
];

// param: seq(field('type', $._t)); _t is a supertype over a pattern and an
// enum-of-literals, and the pattern also wears the enum's member ids on the
// wire elsewhere (rust aliases `u8` onto `identifier` in expression position).
function makeNodeMap() {
	const paramRule: SeqRule<'link'> = {
		type: SEQ,
		members: [{ type: FIELD, name: 'type', content: { type: SYMBOL, name: '_t' } }]
	};
	const tRule: ChoiceRule = {
		type: CHOICE,
		members: [
			{ type: SYMBOL, name: 'identifier' },
			{ type: SYMBOL, name: '_prim' }
		]
	};
	const nodes = new Map<string, AssembledNode>();
	nodes.set('param', new AssembledBranch('param', flatten(paramRule), flatten(paramRule), { kindEntries }));
	nodes.set('identifier', new AssembledPattern('identifier', { type: PATTERN, value: '[a-z]+' }, { kindEntries }));
	nodes.set(
		'_prim',
		new AssembledEnum(
			'_prim',
			{ type: CHOICE, members: [{ type: STRING, value: 'u8' }, { type: STRING, value: 'bool' }] },
			{ kindEntries }
		)
	);
	nodes.set('_t', new AssembledSupertype('_t', tRule, [{ name: 'identifier' }, { name: '_prim' }], { kindEntries }));
	return { ...makeNodeMapWith(nodes), terminalAliasWireIds: new Map([['identifier', [1, 28]]]) };
}

describe('supertype node arm precedence', () => {
	it('routes an enum member id to the enum variant even when a pattern subtype also wears it', async () => {
		const generatedIdTables: GeneratedIdTables = { folds: new Map(),
			kindIds: { identifier: 1, u8: 28, bool: 2, _t: 50, _prim: 51, param: 60 },
			fieldIds: { type: 1 },
			sourceArtifact: 'test', parser: null
		};
		const emitted = await nodeRsText(emitRenderModule(
			'rust',
			emittedTemplates({ param: slot('type') }),
			makeNodeMap(),
			generatedIdTables,
			{ joins: NO_JOINS }
		));
		expect(emitted).toContain('    #[kind(kind::IDENTIFIER)]\n    Identifier(IdentifierNode),');
		expect(emitted).toContain('    #[kind(kind::_PRIM, kind::U8, kind::BOOL)]\n    Prim(PrimEnum),');
	});
});

describe('slot arm precedence', () => {
	const nameSlot = async (aliasFirst: boolean) => {
		const entries = [
			{ id: 1, kind: 'identifier', symbolName: 'identifier' },
			{ id: 3, kind: '_upper', symbolName: '_upper', hidden: true }
		];
		const shown = { type: ALIAS, content: { type: SYMBOL, name: '_upper' }, named: true, value: 'identifier', kindId: 1 } as const;
		const plain = { type: SYMBOL, name: 'identifier' } as const;
		const rule = { type: SEQ, members: [{ type: FIELD, name: 'name', content: { type: CHOICE, members: aliasFirst ? [shown, plain] : [plain, shown] } }] } as unknown as SeqRule<'link'>;
		const nodes = new Map<string, AssembledNode>([
			['named', new AssembledBranch('named', flatten(rule), flatten(rule), { kindEntries: entries })],
			['identifier', new AssembledPattern('identifier', { type: PATTERN, value: '[A-Za-z]+' }, { kindEntries: entries })],
			['_upper', new AssembledPattern('_upper', { type: PATTERN, value: '[A-Z]+' }, { kindEntries: entries })]
		]);
		const generatedIdTables: GeneratedIdTables = { folds: new Map(), kindIds: { identifier: 1, _upper: 3, named: 60 }, fieldIds: { name: 1 }, sourceArtifact: 'test', parser: null };
		const emitted = await nodeRsText(emitRenderModule('rust', emittedTemplates({ named: slot('name') }), makeNodeMapWith(nodes), generatedIdTables, { joins: NO_JOINS }));
		const at = emitted.indexOf('pub enum NamedNameNodeSlot {');
		return emitted.slice(at, emitted.indexOf('\n}', at));
	};

	it.each([true, false])('routes a kind to its own arm, and not to a token shown as it, whichever the grammar lists first (%s)', async (aliasFirst) => {
		const arms = await nameSlot(aliasFirst);
		expect(arms).toContain('#[kind(kind::IDENTIFIER)]\n    Identifier(IdentifierNode),');
		expect(arms).toContain('#[kind(kind::_UPPER)]\n    Upper(UpperNode),');
	});
});
