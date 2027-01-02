import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import csharp from '../../../csharp/src/index.ts';
import go from '../../../go/src/index.ts';
import java from '../../../java/src/index.ts';
import typescript from '../../../typescript/src/index.ts';

const ENDS = { go: 'package a\n', java: 'class C {}\n', csharp: 'class C {}\n', typescript: 'class C {}\n' } as const;
const LANGUAGES = { go, java, csharp, typescript } as const;

type Build = { readonly comment: { readonly block?: (text: string) => object; readonly arm2?: (text: string) => object }; readonly blockComment?: (text: string) => object };

describe.each(Object.keys(ENDS) as (keyof typeof ENDS)[])('a block comment of %s', (grammar) => {
	it.each(['/* b */', '/**/', '/***/', '/* a * b */', '/* a **/', '/** d */', '/*\n * a\n */'])('reads %j and writes it back', async (comment) => {
		using engine = await createEngine(LANGUAGES[grammar] as typeof go);
		const tree = engine.parse(`${comment}\n${ENDS[grammar]}`);
		expect(tree.$errors).toEqual([]);
		expect(String(engine.render(tree))).toContain(comment);
	});

	it('is built from the text between its marks', async () => {
		using engine = await createEngine(LANGUAGES[grammar] as typeof go);
		const build = engine.build as unknown as Build;
		const block = build.blockComment ?? build.comment.block ?? build.comment.arm2!;
		expect(String(engine.render(block(' b ') as never))).toBe('/* b */');
		expect(() => block(' b */ c ')).toThrow();
	});
});
