import { it } from 'vitest';
import { expectCommentsReadBack } from './helpers/comments-read-back.ts';

it('python: a comment beside a node of the corpus is refused by name or reads back as a comment', () => expectCommentsReadBack('python', { sources: ['x = f"""one\\n{name!r:>10}two{{"""\ny = rb"ab"\n'], known: [], endsLine: true }), 120_000);
