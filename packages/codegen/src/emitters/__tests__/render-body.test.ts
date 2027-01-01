import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { doubledFlanks, ADJACENT, DEDENT, DYNAMIC_EDGE, INDENT, MARKER_EDGE, SPACE, bodyEdgeParts, bodySlotOrder, branches, duplicateSlots, edgeChar, equalBodies, gateKeywordSlotSeams, gateOptionalSlotSeams, WORD_SEAM, isExpression, liftGates, mentions, refersTo, references, renderStatements, repeat, seam, sharedBody, slotsPickingTokens, templateOf, tokenSeam, weight, withJoinArm, writesDepth } from '../render-body.ts';
import { EMPTY, concat, gate, slot, text } from '@semmetree/model/render-body';
import type { Body, IfNode, JoinArm } from '@semmetree/model/render-body';
import { DEDENT_TEXT, INDENT_TEXT } from '@semmetree/model/spacing';

const bodyOf = (grammar: string, kind: string): Body => {
	const bodies = JSON.parse(readFileSync(new URL(`../../../../${grammar}/.smtree/render-bodies.json`, import.meta.url), 'utf8')) as Record<string, Body>;
	return bodies[kind]!;
};

const NAMED = { field: (name: string) => name, site: (name: string) => `SITE_${name.toUpperCase()}`, kindIds: (names: readonly string[]) => names.map((name) => name.length) };

describe('bodySlotOrder', () => {
	it('lists each slot where the body first writes it', () => {
		expect(bodySlotOrder(bodyOf('rust', 'reference_type'))).toEqual(['lifetime', 'exclusive', 'type']);
		expect(bodySlotOrder(bodyOf('typescript', 'subscript_expression'))).toEqual(['object', 'optional_chain', 'index']);
	});

	it('lists a slot two arms share once', () => {
		expect(bodySlotOrder(branches([{ test: 'a', body: concat(slot('a'), slot('b')) }], slot('b')))).toEqual(['a', 'b']);
	});

	it('refuses two arms that order two slots both ways', () => {
		const body = branches([{ test: 'x', body: concat(slot('x'), slot('y')) }], concat(slot('y'), slot('x')));
		expect(() => bodySlotOrder(body)).toThrow(/writes slots .* in both orders/);
	});
});

describe('slotsPickingTokens', () => {
	it('lists a slot whose kind decides whether a token beside it is written, before it or after', () => {
		expect(slotsPickingTokens(bodyOf('csharp', 'property_declaration'))).toEqual(['content']);
		expect(slotsPickingTokens(bodyOf('csharp', 'method_declaration'))).toEqual(['body']);
		expect(slotsPickingTokens(bodyOf('typescript', 'for_statement'))).toEqual(['initializer', 'condition']);
	});

	it('leaves out a slot whose presence alone decides, and one whose kind picks no more than a gap', () => {
		expect(slotsPickingTokens(gate('s', concat(text('='), slot('s'))))).toEqual([]);
		expect(slotsPickingTokens([{ kind: 'if', arms: [{ test: 's', kinds: ['a'], body: concat(seam('a_before'), text(' '), slot('s')) }], fallback: slot('s') }])).toEqual([]);
		expect(slotsPickingTokens(bodyOf('rust', 'function_item'))).toEqual([]);
	});
});

describe('writesDepth', () => {
	it('finds a depth part at any level of a body', () => {
		expect(writesDepth(concat(text('a'), INDENT))).toBe(true);
		expect(writesDepth(gate('s', DEDENT))).toBe(true);
		expect(writesDepth(concat(text('a'), slot('b')))).toBe(false);
	});
});

describe('bodyEdgeParts', () => {
	it('stops at an unconditional token', () => {
		expect(bodyEdgeParts(bodyOf('rust', 'let_declaration'), 'before')).toEqual([{ token: 'let' }]);
		expect(bodyEdgeParts(bodyOf('rust', 'let_declaration'), 'after')).toEqual([{ token: ';' }]);
	});

	it('reads past a gated slot to the part after it', () => {
		expect(bodyEdgeParts(bodyOf('typescript', 'function_declaration'), 'before')).toEqual([{ cell: 'async' }, { token: 'function' }]);
	});

	it('stops at a required slot and reads past an optional one', () => {
		const body = concat(slot('a'), text(';'));
		expect(bodyEdgeParts(body, 'before')).toEqual([{ cell: 'a' }]);
		expect(bodyEdgeParts(body, 'before', (name) => name === 'a')).toEqual([{ cell: 'a' }, { token: ';' }]);
	});

	it('names a token inside an arm by the slot that guards it', () => {
		expect(bodyEdgeParts(gate('s', concat(text('='), slot('s'))), 'before')).toEqual([{ guarded: 's', token: '=' }]);
	});

	it('takes nothing from a seam', () => {
		expect(bodyEdgeParts(seam('a'), 'before')).toEqual([]);
		expect(bodyEdgeParts(concat(seam('a'), text('x'), seam('b')), 'after')).toEqual([{ token: 'x' }]);
	});

	it('passes over whitespace-only text, which is no fixed token', () => {
		expect(bodyEdgeParts(concat(slot('a'), text(' ')), 'after')).toEqual([{ cell: 'a' }]);
		expect(bodyEdgeParts(concat(text('\n'), slot('a')), 'before')).toEqual([{ cell: 'a' }]);
		expect(bodyEdgeParts(concat(text('x'), SPACE, text(' ')), 'after')).toEqual([{ token: 'x' }]);
	});

	it('names a depth part as its token', () => {
		expect(bodyEdgeParts(concat(INDENT, slot('a'), DEDENT), 'before')).toEqual([{ token: INDENT_TEXT }]);
		expect(bodyEdgeParts(concat(INDENT, slot('a'), DEDENT), 'after')).toEqual([{ token: DEDENT_TEXT }]);
	});

	it('refuses a fallback token beside an arm that writes nothing at the edge', () => {
		expect(() => bodyEdgeParts(branches([{ test: 'a', body: seam('s') }], text('x')), 'before')).toThrow(/an arm that writes nothing/);
	});

	it("reads a slot under an arm picked by the slot's kind as the edge only for those kinds", () => {
		const body = branches(
			[
				{ test: 'body', kinds: ['block'], body: gate('body', slot('body')) },
				{ test: 'body', body: concat(gate('body', slot('body')), text(';')) }
			],
			text(';')
		);
		expect(bodyEdgeParts(body, 'after')).toEqual([{ cell: 'body', kinds: ['block'] }, { guarded: 'body', token: ';' }, { token: ';' }]);
	});

	it("guards a token under an arm picked by a slot's kind by that slot and its kinds", () => {
		const body = concat(branches([{ test: 'content', kinds: ['expression'], body: text('assert') }], undefined), slot('content'));
		expect(bodyEdgeParts(body, 'before')).toEqual([{ guarded: 'content', token: 'assert', kinds: ['expression'] }, { cell: 'content' }]);
	});

	it("refuses another slot at the edge under an arm picked by a slot's kind", () => {
		expect(() => bodyEdgeParts(branches([{ test: 'a', kinds: ['k'], body: slot('b') }], undefined), 'before')).toThrow(/'b'.*'a''s kind/);
	});
});

describe('concat', () => {
	it('merges adjacent literal text but never a depth node', () => {
		expect(concat(text('a'), text('b'))).toEqual([{ kind: 'text', text: 'ab' }]);
		expect(concat(text(':'), INDENT)).toEqual([
			{ kind: 'text', text: ':' },
			{ kind: 'indent' }
		]);
	});

	it('drops empty text', () => {
		expect(text('')).toBe(EMPTY);
		expect(concat(EMPTY, slot('x'), EMPTY)).toEqual(slot('x'));
	});
});

describe('edgeChar and isExpression', () => {
	it('reads literal edges from the text, dynamic edges from slot/gate, and marker edges from structural whitespace', () => {
		expect(edgeChar(text('fn'), 'starts')).toBe('f');
		expect(edgeChar(text('fn'), 'ends')).toBe('n');
		expect(edgeChar(slot('x'), 'starts')).toBe(DYNAMIC_EDGE);
		expect(edgeChar(gate('x', slot('x')), 'ends')).toBe(DYNAMIC_EDGE);
		expect(edgeChar(INDENT, 'starts')).toBe(MARKER_EDGE);
		expect(edgeChar(tokenSeam('\n'), 'starts')).toBe(MARKER_EDGE);
		expect(edgeChar(text(' '), 'starts')).toBe(' ');
		expect(edgeChar(EMPTY, 'ends')).toBe('');
	});

	it('treats a body that opens and closes on expressions as an expression', () => {
		expect(isExpression(slot('x'))).toBe(true);
		expect(isExpression(concat(slot('x'), text(','), slot('y')))).toBe(true);
		expect(isExpression(concat(text('a'), slot('x')))).toBe(false);
		expect(isExpression(gate('x', slot('x')))).toBe(false);
	});
});

describe('refersTo and mentions', () => {
	it('finds slot references at any depth', () => {
		const body = concat(text('x'), gate('a', concat(text('y'), slot('b'))));
		expect(refersTo(body, 'b')).toBe(true);
		expect(refersTo(body, 'a')).toBe(false);
		expect(mentions(body, 'a')).toBe(true);
		expect(mentions(body, 'x')).toBe(true);
		expect(mentions(body, 'z')).toBe(false);
	});
});

describe('weight', () => {
	it('weighs text by length and every construct by a fixed overhead, so the arm ordering is stable', () => {
		const body = concat(
			text('let '),
			slot('name'),
			SPACE,
			gate('type', concat(text(': '), slot('type'))),
			ADJACENT,
			branches([{ test: 'a', body: slot('a') }], text('none')),
			INDENT,
			slot('block'),
			DEDENT
		);
		expect(weight(body)).toBe(132);
		expect(weight(gate('a', slot('a')))).toBeGreaterThan(weight(slot('a')));
	});
});

describe('references', () => {
	it('lists gate tests and slot references in document order at any depth', () => {
		const body = concat(slot('a'), gate('b', concat(slot('b'), gate('c', slot('d')))));
		expect(references(body)).toEqual({ tests: ['b', 'c'], slots: ['a', 'b', 'd'], seams: [] });
	});
});

describe('liftGates', () => {
	const kinds: Record<string, 'single' | 'optional' | 'list' | 'text'> = { name: 'single', type: 'optional', items: 'list', text: 'text' };
	const viewOf = (name: string) => kinds[name] ?? 'optional';

	it('drops a gate that only guards its own slot', () => {
		const lifted = liftGates(concat(text('('), gate('items', slot('items')), text(')')), viewOf);
		expect(lifted.body).toEqual(concat(text('('), slot('items'), text(')')));
		expect(lifted.flanks.size).toBe(0);
	});

	it('moves literal flanks of an optional or list slot onto the view, through a doubled gate', () => {
		const body = concat(slot('name'), gate('type', concat(text('->'), gate('type', slot('type')))));
		const lifted = liftGates(body, viewOf);
		expect(lifted.body).toEqual(concat(slot('name'), slot('type')));
		expect(lifted.flanks.get('type')).toEqual({ prefix: '->', suffix: '' });
	});

	it('does not lift a gate whose only-arm literal edge carries an adjacency call: a flank is a plain string, with no sink call of its own', () => {
		const body = concat(slot('name'), gate('type', concat(text('->'), ADJACENT, gate('type', slot('type')))));
		const lifted = liftGates(body, viewOf);
		expect(lifted.flanks.size).toBe(0);
		expect(lifted.body[1]!.kind).toBe('if');
	});

	it('inlines the flanks of a required slot as text', () => {
		const lifted = liftGates(gate('name', concat(text('fn '), slot('name'))), viewOf);
		expect(lifted.body).toEqual(concat(text('fn '), slot('name')));
	});

	it('keeps a gate whose arm holds another slot, and a chain', () => {
		const multi = gate('type', concat(slot('type'), text('='), slot('value')));
		expect(liftGates(multi, viewOf).body).toEqual(multi);
		const chain = branches([{ test: 'type', body: slot('type') }, { test: 'value', body: slot('value') }], text('_'));
		expect(liftGates(chain, viewOf).body).toEqual(chain);
	});

	it('keeps the join arms of the slot it lifts', () => {
		const next = { previous: false, next: true };
		expect(liftGates(gate('type', withJoinArm(slot('type'), next)), viewOf).body).toEqual(withJoinArm(slot('type'), next));
		expect(liftGates(gate('name', concat(text('fn '), withJoinArm(slot('name'), next))), viewOf).body).toEqual(concat(text('fn '), withJoinArm(slot('name'), next)));
	});

	it('keeps a gate whose flank text carries join arms: a flank is a plain string, with no arms of its own', () => {
		const lifted = liftGates(gate('type', concat(withJoinArm(text('->'), { previous: true, next: true }), slot('type'))), viewOf);
		expect(lifted.flanks.size).toBe(0);
		expect(lifted.body[0]!.kind).toBe('if');
	});

	it('refuses two different flank sets for one slot', () => {
		const body = concat(gate('type', concat(text(':'), slot('type'))), gate('type', concat(text('='), slot('type'))));
		expect(() => liftGates(body, viewOf)).toThrow(/two different flanks/);
	});
});

describe('renderStatements', () => {
	const facts = { field: (name: string) => (name === 'type' ? 'type_' : name), site: (name: string) => `SITE_CALL_${name.toUpperCase()}`, kindIds: (names: readonly string[]) => names.map((name) => name.length) };

	it('gives each run of text as one text write and each slot as its own render', () => {
		const body = concat(text('fn '), slot('name'), text('('), ADJACENT, slot('parameters'), SPACE, tokenSeam('\n'), text('{}'));
		expect(renderStatements(body, facts)).toEqual([
			{ tag: 'text', text: 'fn ' },
			{ tag: 'slot', field: 'name' },
			{ tag: 'text', text: '(' },
			{ tag: 'seam', kinds: { member: 'TIGHT' } },
			{ tag: 'slot', field: 'parameters' },
			{ tag: 'text', text: ' ' },
			{ tag: 'seam', kinds: { member: 'NEWLINE' } },
			{ tag: 'text', text: '{}' }
		]);
	});

	it('gives whitespace a lexed token spells as a lexeme seam, and a whitespace token as a seam', () => {
		expect(renderStatements(concat(text('#!'), slot('content'), tokenSeam('\n', true)), facts)).toEqual([
			{ tag: 'text', text: '#!' },
			{ tag: 'slot', field: 'content' },
			{ tag: 'seam', kinds: { member: 'NEWLINE' }, lexeme: true }
		]);
		expect(equalBodies(tokenSeam('\n', true), tokenSeam('\n'))).toBe(false);
	});

	it('gives a brace as it is and names a slot by its Rust field', () => {
		expect(renderStatements(concat(text('{'), slot('type'), text('}')), facts)).toEqual([
			{ tag: 'text', text: '{' },
			{ tag: 'slot', field: 'type_' },
			{ tag: 'text', text: '}' }
		]);
	});

	it('keeps a residual chain as arms on presence with a fallback', () => {
		const body = concat(text('('), branches([{ test: 'type', body: slot('type') }, { test: 'value', body: slot('value') }], text('_')), text(')'));
		expect(renderStatements(body, facts)).toEqual([
			{ tag: 'text', text: '(' },
			{
				tag: 'if',
				arms: [
					{ when: { tag: 'present', fields: ['type_'] }, body: [{ tag: 'slot', field: 'type_' }] },
					{ when: { tag: 'present', fields: ['value'] }, body: [{ tag: 'slot', field: 'value' }] }
				],
				fallback: [{ tag: 'text', text: '_' }]
			},
			{ tag: 'text', text: ')' }
		]);
	});

	it('gives a kind-gated arm its kind ids', () => {
		const body = concat(slot('condition'), branches([{ test: 'condition', kinds: ['expression'], body: text(';') }], undefined));
		expect(renderStatements(body, facts)).toEqual([
			{ tag: 'slot', field: 'condition' },
			{ tag: 'if', arms: [{ when: { tag: 'kindIn', field: 'condition', kindIds: [10] }, body: [{ tag: 'text', text: ';' }] }] }
		]);
	});

	it('gives an indent and a dedent as depth writes, the indent followed by a bare newline seam', () => {
		expect(renderStatements(concat(text(':'), INDENT, slot('block'), DEDENT), facts)).toEqual([
			{ tag: 'text', text: ':' },
			{ tag: 'indent' },
			{ tag: 'seam', kinds: { bits: 120 } },
			{ tag: 'slot', field: 'block' },
			{ tag: 'dedent', kinds: { member: 'NONE' } }
		]);
	});

	it('folds a whitespace run that follows a depth node in the same literal into its payload', () => {
		expect(renderStatements(concat(text(':'), INDENT, text('  \na'), DEDENT), facts)).toEqual([
			{ tag: 'text', text: ':' },
			{ tag: 'indent' },
			{ tag: 'seam', kinds: { bits: 120 } },
			{ tag: 'text', text: 'a' },
			{ tag: 'dedent', kinds: { member: 'NONE' } }
		]);
	});

	it('gives a layout unit, a kind edge and a counted repeat their own statements', () => {
		const body = concat(seam('own_before'), slot('name'), repeat('commas', text(',')), seam('own_after'));
		const edge = (name: string) => (name === 'own_before' ? { kindId: 7, side: 'before' as const } : name === 'own_after' ? { kindId: 7, side: 'after' as const, flank: true } : undefined);
		expect(renderStatements(body, { ...facts, edge, unitSlot: (name) => `_${name}` })).toEqual([
			{ tag: 'edge', kindId: 7, side: 'before' },
			{ tag: 'slot', field: 'name', unit: '_name' },
			{ tag: 'repeat', count: 'commas', body: [{ tag: 'text', text: ',' }] },
			{ tag: 'edge', kindId: 7, side: 'after', flank: true }
		]);
	});

	it('writes the seam beside a slot at its own site where the kind has the slot\'s name', () => {
		const body = concat(seam('own_before'), text('own'), seam('own_after'), slot('name'), seam('own_after'));
		const edge = (name: string) => ({ kindId: 7, side: name === 'own_before' ? ('before' as const) : ('after' as const) });
		expect(renderStatements(body, { ...NAMED, edge })).toEqual([
			{ tag: 'edge', kindId: 7, side: 'before' },
			{ tag: 'text', text: 'own' },
			{ tag: 'site', site: 'SITE_OWN_AFTER' },
			{ tag: 'slot', field: 'name' },
			{ tag: 'edge', kindId: 7, side: 'after' }
		]);
	});

	it('seats a choice arm on its own seams, before and after the slot', () => {
		const arms = [
			{ kindIds: [3], before: 'SITE_X_BEFORE', immediate: true, after: 'SITE_X_AFTER' },
			{ kindIds: [4], immediate: true }
		];
		const when = (kindId: number) => ({ tag: 'kindIn', field: 'x', kindIds: [kindId] });
		const tight = { tag: 'seam', kinds: { member: 'TIGHT' } };
		expect(renderStatements(slot('x'), { ...facts, armSeams: () => arms })).toEqual([
			{ tag: 'if', arms: [{ when: when(3), body: [{ tag: 'site', site: 'SITE_X_BEFORE' }, tight] }] },
			{ tag: 'if', arms: [{ when: when(4), body: [tight] }] },
			{ tag: 'slot', field: 'x' },
			{ tag: 'if', arms: [{ when: when(3), body: [{ tag: 'site', site: 'SITE_X_AFTER' }] }] }
		]);
	});
});

describe('templateOf', () => {
	it('spells flanks in the write! vocabulary with {} standing for the slot', () => {
		expect(templateOf(undefined)).toBe('{}');
		expect(templateOf({ prefix: '->', suffix: '' })).toBe('->{}');
		expect(templateOf({ prefix: '{', suffix: '}' })).toBe('{{{}}}');
	});
});

describe('seam nodes', () => {
	it('are written at the site they name, compare by field, and are listed by references', () => {
		expect(renderStatements(concat(text('fn'), seam('lparen_before'), text('('), slot('x')), NAMED)).toEqual([
			{ tag: 'text', text: 'fn' },
			{ tag: 'site', site: 'SITE_LPAREN_BEFORE' },
			{ tag: 'text', text: '(' },
			{ tag: 'slot', field: 'x' }
		]);
		expect(equalBodies(seam('a'), seam('a'))).toBe(true);
		expect(equalBodies(seam('a'), seam('b'))).toBe(false);
		expect(references(concat(seam('a'), gate('x', concat(seam('b'), slot('x'))))).seams).toEqual(['a', 'b']);
		expect(refersTo(seam('x'), 'x')).toBe(false);
		expect(mentions(seam('x'), 'x')).toBe(false);
		expect(edgeChar(seam('x'), 'starts')).toBe(MARKER_EDGE);
		expect(isExpression(seam('x'))).toBe(true);
	});

	it('keeps a gate whose arm holds a seam as a gate', () => {
		const lifted = liftGates(gate('x', concat(text('->'), seam('arrow_after'), slot('x'))), () => 'optional');
		expect(lifted.flanks.size).toBe(0);
		expect(lifted.body[0]!.kind).toBe('if');
	});
});

describe('gateOptionalSlotSeams', () => {
	const own = (slotName: string): readonly string[] => [slotName];
	it('moves a slot\'s own seams inside its presence gate and leaves every other seam where it is', () => {
		const body = concat(seam('x_before'), gate('x', slot('x')), seam('x_after'), seam('y_before'), slot('y'));
		expect(gateOptionalSlotSeams(body, own)).toEqual(concat(gate('x', concat(seam('x_before'), slot('x'), seam('x_after'))), seam('y_before'), slot('y')));
	});

	it('writes the site only inside the gate, so an absent slot leaves none behind', () => {
		expect(renderStatements(gateOptionalSlotSeams(concat(text('in'), seam('comma_before'), gate('comma', slot('comma'))), own), NAMED)).toEqual([
			{ tag: 'text', text: 'in' },
			{ tag: 'if', arms: [{ when: { tag: 'present', fields: ['comma'] }, body: [{ tag: 'site', site: 'SITE_COMMA_BEFORE' }, { tag: 'slot', field: 'comma' }] }] }
		]);
	});

	it('keeps a folded gate present for inner trivia and gives the pad, the trivia and the slot in source order', () => {
		const padding = (field: string): boolean => field === 'lbrace_after' || field === 'rbrace_before';
		const body = gateOptionalSlotSeams(concat(text('{'), seam('lbrace_after'), gate('x', slot('x')), seam('rbrace_before'), text('}')), own, padding);
		expect(renderStatements(body, { ...NAMED, innerGap: (n) => n === 'x' })).toEqual([
			{ tag: 'text', text: '{' },
			{
				tag: 'if',
				arms: [
					{
						when: { tag: 'present', fields: ['x'], inner: true },
						body: [{ tag: 'site', site: 'SITE_LBRACE_AFTER' }, { tag: 'innerGap' }, { tag: 'slot', field: 'x' }, { tag: 'site', site: 'SITE_RBRACE_BEFORE' }]
					}
				]
			},
			{ tag: 'text', text: '}' }
		]);
	});

	it('writes the inner trivia before the tokens a slot only counts', () => {
		const counted = concat(text('<'), [{ kind: 'repeat' as const, test: 'commas', body: text(',') }], text('>'));
		const run = { tag: 'repeat', count: 'commas', body: [{ tag: 'text', text: ',' }] };
		expect(renderStatements(counted, { ...NAMED, innerGap: (n) => n === 'commas' })).toEqual([{ tag: 'text', text: '<' }, { tag: 'innerGap' }, run, { tag: 'text', text: '>' }]);
		expect(renderStatements(counted, NAMED)).toEqual([{ tag: 'text', text: '<' }, run, { tag: 'text', text: '>' }]);
	});

	it('leaves a gate with a fallback, a kinds test, or a body that is not the bare slot alone', () => {
		const withFallback = branches([{ test: 'x', body: slot('x') }], text('none'));
		const kinded = [{ kind: 'if' as const, arms: [{ test: 'x', kinds: ['a'], body: slot('x') }], fallback: undefined }];
		const flanked = gate('x', concat(text('->'), slot('x')));
		for (const gated of [withFallback, kinded, flanked]) {
			const body = concat(seam('x_before'), gated, seam('x_after'));
			expect(gateOptionalSlotSeams(body, own)).toEqual(body);
		}
	});

	it('also folds the seams named by the token the slot renders, so an absent optional punctuation leaves no site behind', () => {
		const names = (slotName: string): readonly string[] => [slotName, 'qmark_dot'];
		expect(gateOptionalSlotSeams(concat(slot('object'), seam('qmark_dot_before'), gate('optional_chain', slot('optional_chain')), seam('qmark_dot_after'), text('[')), names)).toEqual(
			concat(slot('object'), gate('optional_chain', concat(seam('qmark_dot_before'), slot('optional_chain'), seam('qmark_dot_after'))), text('['))
		);
	});

	it('folds a padding seam beside the gate, so an absent slot leaves no pad between its brackets', () => {
		const padding = (field: string): boolean => field === 'lbrace_after' || field === 'rbrace_before';
		const body = concat(text('{'), seam('lbrace_after'), gate('x', slot('x')), seam('rbrace_before'), text('}'));
		const folded = gate('x', concat(seam('lbrace_after'), slot('x'), seam('rbrace_before')));
		expect(gateOptionalSlotSeams(body, own, padding)).toEqual(concat(text('{'), [{ ...(folded[0] as IfNode), padded: true as const }], text('}')));
	});

	it('never folds a padding seam beside a slot that has no presence gate', () => {
		const padding = (field: string): boolean => field === 'lbrace_after' || field === 'rbrace_before';
		const body = concat(text('{'), seam('lbrace_after'), slot('x'), seam('rbrace_before'), text('}'));
		expect(gateOptionalSlotSeams(body, own, padding)).toEqual(body);
	});

	it('leaves a padding seam beside a gate that is not the bare slot where it is', () => {
		const padding = (field: string): boolean => field === 'lbrace_after';
		const body = concat(text('{'), seam('lbrace_after'), gate('x', concat(text('->'), slot('x'))));
		expect(gateOptionalSlotSeams(body, own, padding)).toEqual(body);
	});

	it('leaves a seam beside the gate that is not padding where it is', () => {
		const body = concat(text('&'), seam('amp_after'), gate('x', slot('x')), seam('mut_before'), text('mut'));
		expect(gateOptionalSlotSeams(body, own, () => false)).toEqual(body);
		expect(gateOptionalSlotSeams(body, own)).toEqual(body);
	});

	it('folds only the seam that is beside the gate and belongs to its slot', () => {
		expect(gateOptionalSlotSeams(concat(seam('other_before'), gate('x', slot('x')), seam('x_after')), own)).toEqual(
			concat(seam('other_before'), gate('x', concat(slot('x'), seam('x_after'))))
		);
	});
});

describe('duplicateSlots', () => {
	it('reports a slot referenced twice on one path and accepts one referenced in alternative arms', () => {
		expect(duplicateSlots(concat(slot('a'), gate('b', slot('b')), slot('c')))).toEqual([]);
		expect(duplicateSlots(branches([{ test: 'a', body: slot('x') }, { test: 'b', body: slot('x') }], slot('x')))).toEqual([]);
		expect(duplicateSlots(concat(gate('readonly', slot('readonly')), slot('abstract'), gate('readonly', slot('readonly'))))).toEqual(['readonly']);
		expect(duplicateSlots(concat(slot('x'), gate('y', concat(slot('y'), slot('x')))))).toEqual(['x']);
	});
});

describe('gateKeywordSlotSeams', () => {
	const operatorKeywords = (slotName: string): readonly string[] | undefined => (slotName === 'operator' ? ['typeof_keyword'] : undefined);
	it('gives a keyword value of a mixed slot the word seam and leaves the slot site to its punctuation values', () => {
		const body = concat(slot('operator'), seam('operator_after'), slot('argument'));
		expect(gateKeywordSlotSeams(body, operatorKeywords)).toEqual(
			concat(slot('operator'), branches([{ test: 'operator', kinds: ['typeof_keyword'], body: WORD_SEAM }], seam('operator_after')), slot('argument'))
		);
	});

	it('gates the seam before a mixed slot the same way', () => {
		const body = concat(text('('), seam('operator_before'), slot('operator'));
		expect(gateKeywordSlotSeams(body, operatorKeywords)).toEqual(
			concat(text('('), branches([{ test: 'operator', kinds: ['typeof_keyword'], body: WORD_SEAM }], seam('operator_before')), slot('operator'))
		);
	});

	it('leaves the seams of a slot that is not mixed, and a seam that is not beside its slot', () => {
		const body = concat(slot('argument'), seam('argument_after'), seam('operator_after'), slot('operator'));
		expect(gateKeywordSlotSeams(body, operatorKeywords)).toEqual(body);
	});

	it('gives the word seam as a plain seam, which drops at the render edges', () => {
		expect(renderStatements(gateKeywordSlotSeams(concat(slot('operator'), seam('operator_after')), operatorKeywords), NAMED)).toEqual([
			{ tag: 'slot', field: 'operator' },
			{
				tag: 'if',
				arms: [{ when: { tag: 'kindIn', field: 'operator', kindIds: [14] }, body: [{ tag: 'seam', kinds: { member: 'SEPARATING' } }] }],
				fallback: [{ tag: 'site', site: 'SITE_OPERATOR_AFTER' }]
			}
		]);
	});
});

describe('doubledFlanks', () => {
	it('flags a join beside a site seam and a token seam, and leaves site beside site alone', () => {
		expect(doubledFlanks([{ kind: 'adjacent' }, { kind: 'seam', field: 'a' }])).toHaveLength(1);
		expect(doubledFlanks([{ kind: 'adjacent' }, { kind: 'tokenSeam', text: '\n' }])).toHaveLength(1);
		expect(doubledFlanks([{ kind: 'seam', field: 'a' }, { kind: 'seam', field: 'b' }])).toHaveLength(0);
		expect(doubledFlanks([{ kind: 'seam', field: 'a' }, { kind: 'tokenSeam', text: '\n' }])).toHaveLength(0);
		expect(doubledFlanks([{ kind: 'seam', field: 'a' }, ...gate('x', [{ kind: 'adjacent' }, { kind: 'slot', name: 'x' }])])).toHaveLength(1);
	});
});

describe('join arms', () => {
	const facts = { ...NAMED, optional: (name: string) => name === 'maybe' };
	const PREVIOUS = { previous: true, next: false } as const;
	const NEXT = { previous: false, next: true } as const;

	it('arms the first write of a body, inside each arm of a leading gate', () => {
		const armed = withJoinArm(concat(SPACE, branches([{ test: 'a', body: slot('a') }], text('-')), slot('b')), PREVIOUS);
		expect(armed[1]).toEqual({ kind: 'if', arms: [{ test: 'a', body: [{ kind: 'slot', name: 'a', join: PREVIOUS }] }], fallback: [{ kind: 'text', text: '-', join: PREVIOUS }] });
		expect(armed[2]).toEqual({ kind: 'slot', name: 'b' });
		expect(withJoinArm(withJoinArm(text('-'), PREVIOUS), NEXT)).toEqual([{ kind: 'text', text: '-', join: { previous: true, next: true } }]);
	});

	it('keeps the outer arms of two texts it merges and tells armed texts apart', () => {
		expect(concat(withJoinArm(text('-'), PREVIOUS), withJoinArm(text('>'), NEXT))).toEqual([{ kind: 'text', text: '->', join: { previous: true, next: true } }]);
		expect(equalBodies(withJoinArm(text('-'), PREVIOUS), text('-'))).toBe(false);
	});

	it('gives alternatives that differ in the marks of their slots one body with all of them, and other ones none', () => {
		const chain = (right: Body): Body => concat(slot('left'), text('&&'), right);
		expect(sharedBody([chain(slot('right')), chain(withJoinArm(slot('right'), NEXT)), chain(withJoinArm(slot('right'), PREVIOUS))])).toEqual(chain(withJoinArm(slot('right'), { previous: true, next: true })));
		expect(sharedBody([chain(slot('right')), chain(slot('other'))])).toBeUndefined();
		expect(sharedBody([text('-'), withJoinArm(text('-'), NEXT)])).toBeUndefined();
	});

	it('gives a text the next side only when it ends in a character the arm names, and a slot the characters themselves', () => {
		const dots = { previous: true, next: true, ends: '.' } as const;
		expect(withJoinArm(text('&'), dots)).toEqual([{ kind: 'text', text: '&', join: PREVIOUS }]);
		expect(withJoinArm(text('&'), { ...NEXT, ends: '.' })).toEqual(text('&'));
		expect(withJoinArm(text('..'), dots)).toEqual([{ kind: 'text', text: '..', join: { previous: true, next: true } }]);
		expect(renderStatements(withJoinArm(slot('x'), dots), facts)).toEqual([
			{ tag: 'joinArm', arm: 'BOTH', ends: '.' },
			{ tag: 'slot', field: 'x' }
		]);
	});

	it('puts two arms together with the characters of both, or with every character when one names none', () => {
		const armed = (one: JoinArm, other: JoinArm) => withJoinArm(withJoinArm(slot('x'), one), other);
		expect(armed({ ...NEXT, ends: '.' }, { ...NEXT, ends: '&' })).toEqual([{ kind: 'slot', name: 'x', join: { ...NEXT, ends: '&.' } }]);
		expect(armed({ ...NEXT, ends: '.' }, PREVIOUS)).toEqual([{ kind: 'slot', name: 'x', join: { previous: true, next: true, ends: '.' } }]);
		expect(armed({ ...NEXT, ends: '.' }, NEXT)).toEqual([{ kind: 'slot', name: 'x', join: NEXT }]);
	});

	it('arms a text write from its first text and its last before writing it', () => {
		const body = concat(withJoinArm(text('-'), PREVIOUS), SPACE, withJoinArm(text('-'), NEXT), slot('x'));
		expect(renderStatements(body, facts)).toEqual([
			{ tag: 'joinArm', arm: 'BOTH' },
			{ tag: 'text', text: '- -' },
			{ tag: 'slot', field: 'x' }
		]);
	});

	it('arms a slot before it renders, and an optional slot only when it is present', () => {
		const body = concat(withJoinArm(slot('x'), PREVIOUS), withJoinArm(slot('maybe'), NEXT));
		expect(renderStatements(body, facts)).toEqual([
			{ tag: 'joinArm', arm: 'PREVIOUS' },
			{ tag: 'slot', field: 'x' },
			{ tag: 'if', arms: [{ when: { tag: 'present', fields: ['maybe'] }, body: [{ tag: 'joinArm', arm: 'NEXT' }] }] },
			{ tag: 'slot', field: 'maybe' }
		]);
	});
});
