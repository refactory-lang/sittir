import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { doubledFlanks, ADJACENT, DEDENT, DYNAMIC_EDGE, INDENT, MARKER_EDGE, SPACE, bodyEdgeParts, bodySlotOrder, branches, duplicateSlots, edgeChar, equalBodies, gateKeywordSlotSeams, gateOptionalSlotSeams, WORD_SEAM, isExpression, liftGates, mentions, printRustBody, refersTo, references, seam, templateOf, tokenSeam, weight, withJoinArm, writesDepth } from '../render-body.ts';
import { EMPTY, concat, gate, slot, text } from '@sittir/model/render-body';
import type { Body, IfNode } from '@sittir/model/render-body';
import { DEDENT_TEXT, INDENT_TEXT } from '@sittir/model/spacing';

const bodyOf = (grammar: string, kind: string): Body => {
	const bodies = JSON.parse(readFileSync(new URL(`../../../../${grammar}/.sittir/render-bodies.json`, import.meta.url), 'utf8')) as Record<string, Body>;
	return bodies[kind]!;
};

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

describe('printRustBody', () => {
	const printer = { field: (name: string) => (name === 'type' ? 'type_' : name), site: (name: string) => `options::SITE_CALL_${name.toUpperCase()}`, kinds: (names: readonly string[]) => `&[${names.join(', ')}]` };

	it('writes each run of text as one w.text call and each slot as its own render call over the sink w', () => {
		const body = concat(text('fn '), slot('name'), text('('), ADJACENT, slot('parameters'), SPACE, tokenSeam('\n'), text('{}'));
		expect(printRustBody(body, printer)).toEqual([
			'    w.text("fn ")?;',
			'    name.render(w)?;',
			'    w.text("(")?;',
			'    w.seam(::sittir_core::layout_kinds::LayoutKinds::TIGHT);',
			'    parameters.render(w)?;',
			'    w.text(" ")?;',
			'    w.seam(::sittir_core::layout_kinds::LayoutKinds::NEWLINE);',
			'    w.text("{}")?;',
			'    Ok(())'
		]);
	});

	it('writes whitespace a lexed token spells as a lexeme seam, and a whitespace token as a seam', () => {
		expect(printRustBody(concat(text('#!'), slot('content'), tokenSeam('\n', true)), printer)).toEqual([
			'    w.text("#!")?;',
			'    content.render(w)?;',
			'    w.lexeme_seam(::sittir_core::layout_kinds::LayoutKinds::NEWLINE);',
			'    Ok(())'
		]);
		expect(equalBodies(tokenSeam('\n', true), tokenSeam('\n'))).toBe(false);
	});

	it('writes a literal brace as-is (no escaping) and maps slot names through the printer', () => {
		expect(printRustBody(concat(text('{'), slot('type'), text('}')), printer)).toEqual([
			'    w.text("{")?;',
			'    type_.render(w)?;',
			'    w.text("}")?;',
			'    Ok(())'
		]);
	});

	it('writes literal-only runs without formatting and keeps a residual chain as if / else if / else on is_present', () => {
		const body = concat(text('('), branches([{ test: 'type', body: slot('type') }, { test: 'value', body: slot('value') }], text('_')), text(')'));
		expect(printRustBody(body, printer)).toEqual([
			'    w.text("(")?;',
			'    if type_.is_present() {',
			'        type_.render(w)?;',
			'    } else if value.is_present() {',
			'        value.render(w)?;',
			'    } else {',
			'        w.text("_")?;',
			'    }',
			'    w.text(")")?;',
			'    Ok(())'
		]);
	});

	it('prints a kind-gated arm as a kind_in test over the sink with the arm kinds', () => {
		const body = concat(slot('condition'), branches([{ test: 'condition', kinds: ['expression'], body: text(';') }], undefined));
		expect(printRustBody(body, printer)).toEqual([
			'    condition.render(w)?;',
			'    if condition.kind_in(&*w, &[expression]) {',
			'        w.text(";")?;',
			'    }',
			'    Ok(())'
		]);
	});

	it('prints an indent/dedent pair as depth calls, defaulting the indent seam to a bare newline', () => {
		expect(printRustBody(concat(text(':'), INDENT, slot('block'), DEDENT), printer)).toEqual([
			'    w.text(":")?;',
			'    w.indent();',
			'    w.seam(::sittir_core::layout_kinds::LayoutKinds::from_bits(120));',
			'    block.render(w)?;',
			'    w.dedent(::sittir_core::layout_kinds::LayoutKinds::NONE);',
			'    Ok(())'
		]);
	});

	it('folds a whitespace run that follows a depth node in the same literal into its payload', () => {
		expect(printRustBody(concat(text(':'), INDENT, text('  \na'), DEDENT), printer)).toEqual([
			'    w.text(":")?;',
			'    w.indent();',
			'    w.seam(::sittir_core::layout_kinds::LayoutKinds::from_bits(120));',
			'    w.text("a")?;',
			'    w.dedent(::sittir_core::layout_kinds::LayoutKinds::NONE);',
			'    Ok(())'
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
	it('print as a site call read from the resolved options, compare by field, and are listed by references', () => {
		expect(printRustBody(concat(text('fn'), seam('lparen_before'), text('('), slot('x')), { field: (n) => n, site: (n) => `options::SITE_CALL_${n.toUpperCase()}`, kinds: (names) => `&[${names.join(', ')}]` })).toEqual([
			'    w.text("fn")?;',
			'    w.site_at(options::SITE_CALL_LPAREN_BEFORE);',
			'    w.text("(")?;',
			'    x.render(w)?;',
			'    Ok(())'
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

	it('prints the seam call only inside the gate, so an absent slot leaves no site behind', () => {
		const lines = printRustBody(gateOptionalSlotSeams(concat(text('in'), seam('comma_before'), gate('comma', slot('comma'))), own), {
			field: (n) => n,
			site: (n) => `options::SITE_${n.toUpperCase()}`,
			kinds: (names) => `&[${names.join(', ')}]`
		});
		const site = lines.findIndex((l) => l.includes('site_at'));
		const open = lines.findIndex((l) => l.trimStart().startsWith('if '));
		expect(open).toBeGreaterThanOrEqual(0);
		expect(site).toBeGreaterThan(open);
	});

	it('keeps a folded gate present for inner trivia and prints the pad, the trivia and the slot in source order', () => {
		const padding = (field: string): boolean => field === 'lbrace_after' || field === 'rbrace_before';
		const body = gateOptionalSlotSeams(concat(text('{'), seam('lbrace_after'), gate('x', slot('x')), seam('rbrace_before'), text('}')), own, padding);
		const lines = printRustBody(body, {
			field: (n) => n,
			site: (n) => `options::SITE_${n.toUpperCase()}`,
			kinds: (names) => `&[${names.join(', ')}]`,
			innerGap: (n) => n === 'x'
		}).map((line) => line.trim());
		expect(lines).toEqual([
			'w.text("{")?;',
			'if x.is_present() || ::sittir_core::layout::BodyLayout::has_inner(node.layout()) {',
			'w.site_at(options::SITE_LBRACE_AFTER);',
			'::sittir_core::layout::BodyLayout::render_inner(node.layout(), w)?;',
			'x.render(w)?;',
			'w.site_at(options::SITE_RBRACE_BEFORE);',
			'}',
			'w.text("}")?;',
			'Ok(())'
		]);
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

	it('prints the word seam as a plain seam, which drops at the render edges', () => {
		const lines = printRustBody(gateKeywordSlotSeams(concat(slot('operator'), seam('operator_after')), operatorKeywords), {
			field: (n) => n,
			site: (n) => `options::SITE_${n.toUpperCase()}`,
			kinds: (names) => `&[${names.join(', ')}]`
		});
		expect(lines.join('\n')).toContain('if operator.kind_in(&*w, &[typeof_keyword]) {\n        w.seam(::sittir_core::layout_kinds::LayoutKinds::SEPARATING);\n    } else {\n        w.site_at(options::SITE_OPERATOR_AFTER);');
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
	const printer = { field: (name: string) => name, site: (name: string) => `options::SITE_${name.toUpperCase()}`, kinds: (names: readonly string[]) => `&[${names.join(', ')}]`, optional: (name: string) => name === 'maybe' };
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

	it('arms a text write from its first text and its last before writing it', () => {
		const body = concat(withJoinArm(text('-'), PREVIOUS), SPACE, withJoinArm(text('-'), NEXT), slot('x'));
		expect(printRustBody(body, printer)).toEqual([
			'    w.join_arm(::sittir_core::render::JoinArm::BOTH);',
			'    w.text("- -")?;',
			'    x.render(w)?;',
			'    Ok(())'
		]);
	});

	it('arms a slot before it renders, and an optional slot only when it is present', () => {
		const body = concat(withJoinArm(slot('x'), PREVIOUS), withJoinArm(slot('maybe'), NEXT));
		expect(printRustBody(body, printer)).toEqual([
			'    w.join_arm(::sittir_core::render::JoinArm::PREVIOUS);',
			'    x.render(w)?;',
			'    if maybe.is_present() { w.join_arm(::sittir_core::render::JoinArm::NEXT); }',
			'    maybe.render(w)?;',
			'    Ok(())'
		]);
	});
});
