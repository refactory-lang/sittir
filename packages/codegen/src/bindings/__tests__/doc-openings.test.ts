import { describe, expect, it } from 'vitest';
import { docOpeningsOf } from '../doc-openings.ts';
import type { ClaimFact } from '../facts.ts';
import type { NodeMap } from '../../compiler/types.ts';

const nodeMap = { nodes: new Map() } as unknown as NodeMap;

const claim = (vocab: string, pattern: string): ClaimFact =>
	({ vocab, kind: 'comment', predicates: [{ operator: 'match', capture: vocab, arguments: [{ text: pattern }], subject: null }], children: [] }) as unknown as ClaimFact;

const openings = (...claims: ClaimFact[]) => docOpeningsOf(claims, nodeMap, () => true);

describe('docOpeningsOf', () => {
	it('reads the opening and what must not follow it from a claim’s pattern', () => {
		expect(openings(claim('comment.line.doc', '^///([^/]|$)'))).toEqual([{ opens: '///', unless: ['////'] }]);
		expect(openings(claim('comment.block.doc', '^/\\*\\*[^*/]'))).toEqual([{ opens: '/**', unless: ['/***', '/**/'] }]);
		expect(openings(claim('comment.line.doc', '^//!'))).toEqual([{ opens: '//!', unless: [] }]);
	});

	it('takes no claim of a comment that is not a doc comment, nor of a kind it is not asked about', () => {
		expect(openings(claim('comment.line', '^//'), claim('statement.doc', '^x'))).toEqual([]);
		expect(docOpeningsOf([claim('comment.line.doc', '^///')], nodeMap, () => false)).toEqual([]);
	});

	it('refuses a pattern that states no plain opening', () => {
		expect(() => openings(claim('comment.line.doc', '^//[/!]'))).toThrow(/states no plain opening/);
		expect(() => openings(claim('comment.line.doc', '///'))).toThrow(/states no plain opening/);
	});
});
