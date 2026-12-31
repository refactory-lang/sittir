import { it } from 'vitest';
import { expectCommentsReadBack } from './helpers/comments-read-back.ts';

it('scm: a comment beside a node of the corpus is refused by name or reads back as a comment', () => expectCommentsReadBack('scm', { sources: ['((a) @cap.b (#eq? @cap.b "x\\n"))\n'], known: ['ImmediateIdentifier trailing'] }), 120_000);
