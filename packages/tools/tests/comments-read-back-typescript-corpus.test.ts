import { it } from 'vitest';
import { expectCommentsReadBack } from './helpers/comments-read-back.ts';

it('typescript: a comment beside a node of the corpus is refused by name or reads back as a comment', () => expectCommentsReadBack('typescript', { sources: ['const r = /a+b/gi;\nclass A { #p = 1; m() { return this.#p; } }\n'], known: ['ObjectPattern trailing'] }), 120_000);
