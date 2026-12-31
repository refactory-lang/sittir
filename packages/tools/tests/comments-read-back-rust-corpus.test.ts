import { it } from 'vitest';
import { expectCommentsReadBack } from './helpers/comments-read-back.ts';

it('rust: a comment beside a node of the corpus is refused by name or reads back as a comment', () => expectCommentsReadBack('rust', { sources: ['const R: &str = r#"abc"#;\nconst B: &[u8] = b"x\\n";\nconst C: char = \'c\';\n', 'macro_rules! m { ($($e:expr),*) => { $($e)* }; }\n'], known: [] }), 120_000);
