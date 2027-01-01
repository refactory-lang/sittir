import { readFileSync } from 'node:fs';
import { nodeModelPath } from '../../codegen/src/grammars.ts';
import { NODE_MODEL_FILE } from '@semmetree/model/grammars';
import { describe, expect, expectTypeOf, it } from 'vitest';
import type { Admit } from '@semmetree/types';
import type { DocComment, Identifier, LineComment, LineCommentDocOuter, VisibilityModifierPublicScope, VisibilityModifierPublicScopePath } from '../src/types.ts';

const model = JSON.parse(readFileSync(nodeModelPath('rust', NODE_MODEL_FILE), 'utf8')) as {
	nodes: { kind: string; bareAccepts?: string[] }[];
};
const accepts = (kind: string): string[] => model.nodes.find((n) => n.kind === kind)?.bareAccepts ?? [];

describe('a kind whose fold carries a fixed word is taken bare only as itself', () => {
	it('keeps its own builder taking its content bare', () => {
		expect(accepts('line_comment_doc_outer')).toContain('doc_comment');
		expect(accepts('line_comment_doc_inner')).toContain('doc_comment');
	});

	it('stops a holder taking that content bare through it', () => {
		expect(accepts('line_comment')).toContain('line_comment_doc_outer');
		expect(accepts('line_comment')).toContain('line_comment_doc_inner');
		expect(accepts('line_comment')).not.toContain('doc_comment');
	});

	it('types a holder as taking that kind only as itself', () => {
		expectTypeOf<Admit<DocComment>>().toMatchTypeOf<LineCommentDocOuter.Loose>();
		expectTypeOf<Admit<LineCommentDocOuter>>().toMatchTypeOf<LineComment.Loose>();
		expectTypeOf<Admit<DocComment>>().not.toMatchTypeOf<LineComment.Loose>();
		expectTypeOf<Admit<Identifier>>().toMatchTypeOf<VisibilityModifierPublicScopePath.Loose>();
		expectTypeOf<Admit<Identifier>>().not.toMatchTypeOf<VisibilityModifierPublicScope.Loose>();
	});
});
