import { it } from 'vitest';
import { expectCommentsReadBack } from './helpers/comments-read-back.ts';

it('java: a comment beside a node of the corpus is refused by name or reads back as a comment', () => expectCommentsReadBack('java', { sources: ['class A { String x = "one\\ntwo\\{y}z"; String t = """\n one\\n two\\{y}z\n """; char c = \'a\'; }\n'], known: [] }), 120_000);
