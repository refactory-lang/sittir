import { describe, expect, it } from 'vitest';
import { grammarPackage, semmetreeDirOf } from '../../../grammars.ts';
import { readJoinSeams } from '../join-seams/file.ts';

function kindsJoiningNext(grammar: string): ReadonlySet<string> {
	const file = readJoinSeams(semmetreeDirOf(grammarPackage(grammar)));
	if (file === undefined) throw new Error(`${grammar} has no committed join seams; regenerate ${grammar}`);
	return new Set(file.joinsNextKinds);
}

describe('the kinds whose last token can join what is written after them', () => {
	it('python: a string, its content, an escaped brace and an interpolation end in tokens that join nothing, and the brace opening an interpolation joins', () => {
		const kinds = kindsJoiningNext('python');
		for (const kind of ['string', 'string_content', 'escape_interpolation', 'interpolation']) expect(kinds.has(kind), kind).toBe(false);
		expect(kinds.has('lbrace')).toBe(true);
	});

	it('names each kind by its model kind, never by a token text the parser spells it with', () => {
		for (const grammar of ['python', 'rust', 'typescript']) {
			const kinds = kindsJoiningNext(grammar);
			for (const text of ['{', '/', '!', '*', '..']) expect(kinds.has(text), `${grammar} ${text}`).toBe(false);
		}
	});

	it('joins every kind a joining token is spelled as, the twins a lexical state keeps apart included', () => {
		const twins: Readonly<Record<string, readonly string[]>> = {
			rust: ['slash', 'slash2', 'bang', 'bang2'],
			typescript: ['slash', 'slash2']
		};
		for (const [grammar, kinds] of Object.entries(twins)) for (const kind of kinds) expect(kindsJoiningNext(grammar).has(kind), `${grammar} ${kind}`).toBe(true);
	});

	it('python: a star joins nothing, since no expression after a `*` opens with another', () => {
		for (const kind of ['star', 'star2']) expect(kindsJoiningNext('python').has(kind), kind).toBe(false);
	});

	it("python: the brace opening an interpolation joins what follows it at its own member, so `f\"{ {1} }\"` keeps the space a following brace needs", () => {
		const file = readJoinSeams(semmetreeDirOf(grammarPackage('python')));
		expect(file?.seams).toContainEqual({ seam: 'interpolation:members.0', next: 'proven', ends: '{' });
	});

	it("marks a rule's own first token only where every place the rule can stand needs the space: java's minus, not rust's `&`, which joins after `return` and not after `=`", () => {
		const nextOf = (grammar: string, member: string) => readJoinSeams(semmetreeDirOf(grammarPackage(grammar)))?.seams.find(({ seam }) => seam === member)?.next;
		expect(nextOf('java', 'unary_expression:members.1/members.0')).toBe('proven');
		expect(nextOf('rust', 'reference_expression_bare:members.0')).toBeUndefined();
		expect(nextOf('rust', 'return_expression:members.0/members.1/members.1')).toBe('proven');
	});

	it('rust: what stands before an `==` joins it after a `..` only, not after the `&` that opens `&&a`', () => {
		const file = readJoinSeams(semmetreeDirOf(grammarPackage('rust')));
		expect(file?.seams.find(({ seam }) => seam === 'range_expression_lower_bounded:members.1')?.ends).toBe('.');
	});

	it('marks by its own kind a token that joins with some of its texts: a whole number before a `.`, and no other number', () => {
		const tokensOf = (grammar: string) => readJoinSeams(semmetreeDirOf(grammarPackage(grammar)))!.tokens.map(({ token }) => token);
		expect(tokensOf('typescript')).toEqual(['number_decimal', 'number_legacy_octal']);
		expect(tokensOf('python')).toEqual(['integer_decimal_plain', 'integer_legacy_octal_plain']);
		expect(tokensOf('java')).toEqual(['decimal_integer_literal', 'octal_integer_literal']);
		expect(tokensOf('go')).toEqual(['int_literal_decimal', 'int_literal_octal_legacy']);
		expect(tokensOf('csharp')).toEqual([]);
	});

	it('rust: a float joins the `..` after it, which its scanner reads as `...`, and `b` or `c` a quote', () => {
		const file = readJoinSeams(semmetreeDirOf(grammarPackage('rust')))!;
		expect(file.tokens.map(({ token }) => token)).toEqual(['float_literal', 'identifier']);
		const pairs = file.pairs.map(({ pair }) => pair);
		for (const pair of ['..', 'b"', "b'", 'c"']) expect(pairs, pair).toContain(pair);
		expect(file.seams.find(({ seam }) => seam === 'range_pattern_bounded:members.1')).toMatchObject({ previous: 'proven', next: 'proven' });
	});

	it('leaves the place before a `.` unmarked, since a name can stand there too', () => {
		const seams = (grammar: string) => readJoinSeams(semmetreeDirOf(grammarPackage(grammar)))!.seams;
		expect(seams('typescript')).toContainEqual({ seam: 'member_expression:members.1', previous: 'proven' });
		for (const [grammar, place] of [['typescript', 'member_expression:members.0'], ['java', 'field_access:members.0'], ['go', 'selector_expression:members.0'], ['python', 'attribute:members.0']] as const)
			expect(seams(grammar).map(({ seam }) => seam), place).not.toContain(place);
	});

	it('rust: a range pattern open on the right ends in a `..` that joins a following `=`', () => {
		const kinds = kindsJoiningNext('rust');
		for (const kind of ['range_pattern_lower_bounded', 'dot_dot']) expect(kinds.has(kind), kind).toBe(true);
	});
});
