import { describe, expect, it } from 'vitest';
import { compileGrammar } from '../../compiler/compile.ts';
import { grammarPackage } from '../../grammars.ts';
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

	it('reads what must not follow the mark of the kind a claim names', async () => {
		const { nodeMap: rust } = await compileGrammar({ package: grammarPackage('rust') });
		const marked = { vocab: 'comment.block.doc', kind: 'block_comment', predicates: [], children: [{ kinds: ['block_comment_doc_outer'] }] } as unknown as ClaimFact;
		expect(docOpeningsOf([marked], rust, () => true)).toEqual([{ opens: '/**', unless: ['/***', '/**/'] }]);
	}, 120_000);

	it('takes no claim of a comment that is not a doc comment, nor of a kind it is not asked about', () => {
		expect(openings(claim('comment.line', '^//'), claim('statement.doc', '^x'))).toEqual([]);
		expect(docOpeningsOf([claim('comment.line.doc', '^///')], nodeMap, () => false)).toEqual([]);
	});

	it('refuses a pattern that states no plain opening', () => {
		expect(() => openings(claim('comment.line.doc', '^//[/!]'))).toThrow(/states no plain opening/);
		expect(() => openings(claim('comment.line.doc', '///'))).toThrow(/states no plain opening/);
	});
});
