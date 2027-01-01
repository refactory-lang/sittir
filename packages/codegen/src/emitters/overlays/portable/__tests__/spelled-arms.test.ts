import { describe, expect, it } from 'vitest';
import { CHOICE, FIELD, PATTERN, REPEAT, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types';
import { bootstrapDir, isBootstrapped } from '../../../../bootstrap/bootstrap.ts';
import { buildNodeMap } from '../../../../__tests__/helpers/synth-node-map.ts';
import { declaredVocabulary } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitThroughPin } from '../../../pinned/__tests__/support.ts';
import { emitPortable } from '../index.ts';

const sym = (name: string) => ({ type: SYMBOL, name });
const str = (value: string) => ({ type: STRING, value });
const seq = (...members: readonly unknown[]) => ({ type: SEQ, members });
const field = (name: string, content: unknown) => ({ type: FIELD, name, content });
const choice = (...members: readonly unknown[]) => ({ type: CHOICE, members });
const repeat = (content: unknown) => ({ type: REPEAT, content });
const memberOf = (dot: string, name: string) => seq(field('object', sym('identifier')), str(dot), field('field', sym(name)));

const RULES = {
	program: repeat(choice(sym('lets'), sym('vars'), sym('calls'))),
	lets: seq(str('let'), field('item', choice(sym('identifier'), sym('member'), sym('super_member'), sym('self_member')))),
	vars: seq(str('var'), field('item', choice(sym('identifier'), sym('super_member'), sym('self_member')))),
	calls: seq(str('call'), field('item', sym('super_callee'))),
	member: memberOf('.', 'identifier'),
	super_member: memberOf('.', 'super'),
	self_member: memberOf('.', 'self'),
	super_callee: memberOf('::', 'super'),
	super: str('super'),
	self: str('self'),
	identifier: { type: PATTERN, value: '[a-z]+' }
} as never;

const PATH = 'expression.member';
const HOLDERS = ['lets', 'vars', 'calls'];
const CLAIMS = [
	...HOLDERS.flatMap((holder) => [`(${holder}) @statement.${holder}`, `(${holder} item: (_) @item)`]),
	...['member', 'super_member', 'self_member', 'super_callee'].flatMap((kind) => [`(${kind}) @${PATH}`, `(${kind} object: (_) @object)`]),
	'(member field: (_) @property)',
	'(super_member field: (super) @property)',
	'(self_member field: (self) @property)',
	'(super_callee field: (super) @property)'
];
const VOCABULARY = declaredVocabulary({ ...Object.fromEntries(HOLDERS.map((holder) => [`statement.${holder}`, { item: false }])), [PATH]: { object: false, property: false } });

describe('a path several of whose arms each fix a text for one slot', () => {
	it('picks each by its text, and two that fix the same text by their holders', async () => {
		const { nodeMap, generatedIdTables } = buildNodeMap(RULES);
		const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), { rules: RULES, supertypes: [] });
		const input = { grammar: 'g', bindings: await readBindings(CLAIMS.join('\n')), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary: VOCABULARY };
		const { pickDiagnostics, emit } = emitPortable(input, nodeMap, collectKindEntries(nodeMap, generatedIdTables), new Map());
		const { arms } = emit.table.paths[PATH]!;
		const holdersOf = (...kinds: readonly string[]) => kinds.map((kind) => [nodeMap.nodes.get(kind)!.kindId, 'item']);
		expect(pickDiagnostics.filter(({ path }) => path === PATH)).toEqual([]);
		expect(arms.map(({ builder, when, holders }) => [builder, when.filter((test) => 'spelled' in test), holders])).toEqual([
			['superMember', [{ spelled: 'property', value: 'super' }], holdersOf('lets', 'vars')],
			['superCallee', [{ spelled: 'property', value: 'super' }], holdersOf('calls')],
			['selfMember', [{ spelled: 'property', value: 'self' }], holdersOf('lets', 'vars')],
			['member', [], holdersOf('lets')]
		]);
	});

	it.skipIf(!isBootstrapped(bootstrapDir()))('refuses in a slot only the texts that no arm fitting there takes', async () => {
		const { nodeMap, generatedIdTables } = buildNodeMap(RULES);
		const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), { rules: RULES, supertypes: [] });
		const input = { grammar: 'g', bindings: await readBindings(CLAIMS.join('\n')), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary: VOCABULARY };
		const { text, diagnostics } = emitThroughPin('src/portable/build.ts', emitPortable(input, nodeMap, collectKindEntries(nodeMap, generatedIdTables), new Map()).emit);
		expect(diagnostics).toEqual([]);
		const refusedIn = (holder: string): readonly string[] => {
			const start = text!.indexOf(`const statement_${holder}$${nodeMap.nodes.get(holder)!.kindId}_item = `);
			return [...text!.slice(start, text!.indexOf('\n};', start)).matchAll(/property "(\w+)" builds only in/g)].map(([, value]) => value!);
		};
		expect(refusedIn('lets')).toEqual([]);
		expect(refusedIn('calls')).toEqual(['self']);
	}, 150_000);
});

describe('a path whose arms the kind of a slot tells apart, one of them taking there only a structure with a fixed text', () => {
	const CALL = 'expression.call';
	const RULES = {
		program: repeat(choice(sym('lets'), sym('dos'))),
		lets: seq(str('let'), field('item', sym('call'))),
		dos: seq(str('do'), field('item', sym('super_call'))),
		call: seq(field('callee', sym('member')), str('('), str(')')),
		super_call: seq(field('callee', sym('super_member')), str('('), str(')')),
		member: memberOf('.', 'identifier'),
		super_member: memberOf('.', 'super'),
		super: str('super'),
		identifier: { type: PATTERN, value: '[a-z]+' }
	} as never;
	const HOLDERS = ['lets', 'dos'];
	const CLAIMS = [
		...HOLDERS.flatMap((holder) => [`(${holder}) @statement.${holder}`, `(${holder} item: (_) @item)`]),
		...['call', 'super_call'].flatMap((kind) => [`(${kind}) @${CALL}`, `(${kind} callee: (_) @callee)`]),
		...['member', 'super_member'].flatMap((kind) => [`(${kind}) @${PATH}`, `(${kind} object: (_) @object)`]),
		'(member field: (_) @property)',
		'(super_member field: (super) @property)'
	];
	const VOCABULARY = declaredVocabulary({ ...Object.fromEntries(HOLDERS.map((holder) => [`statement.${holder}`, { item: false }])), [CALL]: { callee: false }, [PATH]: { object: false, property: false } });

	it.skipIf(!isBootstrapped(bootstrapDir()))('passes such a structure on to the arm that takes it, instead of refusing it at the first', async () => {
		const { nodeMap, generatedIdTables } = buildNodeMap(RULES);
		const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), { rules: RULES, supertypes: [] });
		const input = { grammar: 'g', bindings: await readBindings(CLAIMS.join('\n')), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary: VOCABULARY };
		const { emit } = emitPortable(input, nodeMap, collectKindEntries(nodeMap, generatedIdTables), new Map());
		const id = (kind: string) => nodeMap.nodes.get(kind)!.kindId!;
		expect(emit.table.paths[CALL]!.arms.map(({ kind, when }) => [kind, when.filter((test) => 'kinds' in test)])).toEqual([
			[id('call'), [{ slot: 'callee', kinds: [id('member')] }]],
			[id('super_call'), [{ slot: 'callee', kinds: [id('super_member')] }]]
		]);
		const { text, diagnostics } = emitThroughPin('src/portable/build.ts', emit);
		expect(diagnostics).toEqual([]);
		const start = text!.indexOf(`const expression_call$${id('call')}_callee$kind = `);
		const kindOf = text!.slice(start, text!.indexOf('\n};', start));
		expect(kindOf).toContain("if (spelledValueIs(value.property, 'super', false)) return undefined;");
		expect(kindOf).toContain(`return ${id('member')};`);
		expect(kindOf).not.toContain('throw');
	}, 150_000);
});
