import { it } from 'vitest';
import { expectCommentsReadBack } from './helpers/comments-read-back.ts';

it('csharp: a comment beside a node of the corpus is refused by name or reads back as a comment', () => expectCommentsReadBack('csharp', {
	sources: ['var x = $@"one{name}two{b,3:x}";\n', 'var x = $"""one{name}two""";\n', 'var x = """one""";\n', 'var u = "one"u8;\n', 'var f = $"{b,3:x2}";\n'],
	known: ['InterpolationCloseBrace leading', 'InterpolationStartQuote leading']
}), 120_000);
