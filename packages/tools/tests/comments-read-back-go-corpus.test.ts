import { it } from 'vitest';
import { expectCommentsReadBack } from './helpers/comments-read-back.ts';

it('go: a comment beside a node of the corpus is refused by name or reads back as a comment', () => expectCommentsReadBack('go', { sources: ['package p\n\nvar r = \'a\'\nvar s = `raw`\nvar t = "a\\x41\\101\\u0041\\n"\n'], known: [] }), 120_000);
