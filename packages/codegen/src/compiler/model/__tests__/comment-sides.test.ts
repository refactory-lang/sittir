import { describe, expect, it } from 'vitest';
import type { GrammarJson, GrammarRule } from '@semmetree/model/grammar-json';
import type { CommentTrialRecord } from '../join-seams/file.ts';
import { commentSidesOf } from '../join-seams/comment-sides.ts';

const symbol = (name: string): GrammarRule => ({ type: 'SYMBOL', name });
const text = (value: string): GrammarRule => ({ type: 'STRING', value });
const seq = (...members: GrammarRule[]): GrammarRule => ({ type: 'SEQ', members });
const optional = (rule: GrammarRule): GrammarRule => ({ type: 'CHOICE', members: [rule, { type: 'BLANK' }] });

const EXTRAS = ['line', 'block', 'directive'];

function sidesOf(rules: Record<string, GrammarRule>, trials: readonly CommentTrialRecord[], tightAfter: Readonly<Record<string, string>> = {}, commentKinds: readonly string[] = ['line', 'block']) {
	const grammar = { name: 'synth', rules, extras: EXTRAS.map(symbol), inline: [], supertypes: [] } as unknown as GrammarJson;
	const tight = [...new Set(trials.map(({ seam }) => seam))].map((seam) => ({ seam, previous: 'a', next: 'b', witness: 'corpus' as const, reason: 'r', ...(tightAfter[seam] === undefined ? {} : { after: tightAfter[seam] }) }));
	const sides = commentSidesOf(grammar, { commentKinds, commentTrials: trials, tight });
	return Object.fromEntries([...sides].filter(([, { leading, trailing }]) => leading.size + trailing.size > 0).map(([kind, { leading, trailing }]) => [kind, { leading: [...leading].sort(), trailing: [...trailing].sort() }]));
}

const piece = { root: symbol('string'), string: seq(text('"'), symbol('piece'), text('"')), piece: text('p') };

describe('commentSidesOf', () => {
	it('refuses every comment on a side whose one place no comment is read in, forms the corpus has no sample of too', () => {
		expect(sidesOf(piece, [{ seam: 'string:members.1', reads: [] }, { seam: 'string:members.2', reads: [] }])).toEqual({ piece: { leading: [...EXTRAS].sort(), trailing: [...EXTRAS].sort() } });
	});

	it('refuses nothing where no comment form was tried', () => {
		expect(sidesOf(piece, [], {}, [])).toEqual({});
		expect(sidesOf(piece, [{ seam: 'string:members.1', reads: [] }], {}, [])).toEqual({});
	});

	it('refuses only the form that is not read there', () => {
		expect(sidesOf(piece, [{ seam: 'string:members.1', reads: ['block'] }])).toEqual({ piece: { leading: ['line'], trailing: [] } });
	});

	it('refuses nothing for a kind that also stands where a comment is read', () => {
		const rules = { root: seq(symbol('string'), symbol('piece')), string: piece.string, piece: piece.piece };
		expect(sidesOf(rules, [{ seam: 'string:members.1', reads: [] }])).toEqual({});
	});

	it('refuses at the edge of a kind what the kind itself is refused', () => {
		const rules = { root: seq(text('"'), symbol('outer'), text('"')), outer: seq(symbol('inner'), text('x')), inner: text('i') };
		expect(sidesOf(rules, [{ seam: 'root:members.1', reads: [] }])).toMatchObject({ outer: { leading: [...EXTRAS].sort() }, inner: { leading: [...EXTRAS].sort(), trailing: [] } });
	});

	it('takes a trial for the piece it was made behind', () => {
		const rules = { root: seq(symbol('name'), optional(symbol('format')), symbol('close')), name: text('n'), format: text('f'), close: text('}') };
		const seam = 'root:members.2';
		const trials = [{ seam, after: 'root:members.0', reads: ['line', 'block'] }, { seam, after: 'root:members.1', reads: [] }];
		expect(sidesOf(rules, trials)).toEqual({ format: { leading: [], trailing: [...EXTRAS].sort() } });
	});

	it('leaves a place alone that is tight only behind another piece', () => {
		const rules = { root: seq(symbol('name'), optional(symbol('format')), symbol('close')), name: text('n'), format: text('f'), close: text('}') };
		const seam = 'root:members.2';
		expect(sidesOf(rules, [{ seam, after: 'root:members.1', reads: [] }], { [seam]: 'root:members.1' })).toEqual({ format: { leading: [], trailing: [...EXTRAS].sort() } });
	});
});
