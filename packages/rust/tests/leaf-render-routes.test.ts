import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import rust from '../src/index.ts';

const parsedSources = [
	'fn f() { /*a*/ x /*b*/; }\n',
	'fn f() {\n    /*a*/\n    x   /*b*/ ;\n}\n',
	'fn f() { let /*a*/ x /*b*/ = 1; }\n',
	'fn f() { let /*a*/   x\n /*b*/ = 1; }\n',
	'fn f() { x; }\n'
];
const writtenSources = ['fn f() { let x = 1; }\n', 'fn f() { let /*a*/ x /*b*/ = 1; }\n'];
const SPACED = 'fn f() { let /*a*/   x\n /*b*/ = 1; }\n';

async function written(nodeStorage: 'arena' | 'object', source: string, side: 'leading' | 'trailing'): Promise<readonly [leaf: string, holder: string]> {
	using rs: any = await createEngine(rust, { nodeStorage });
	const root = rs.parse(source);
	const holder = () => root.statements()[0].body().statements()[0];
	holder().name().$update((draft: any) => {
		draft.$trivia[side] = [rs.build.blockComment(rs.build.blockCommentRegular('w'))];
	});
	return [String(holder().name().$render()), String(holder().$render())];
}

describe.each(['arena', 'object'] as const)(
	'a leaf renders as its sides make it, by either route, in %s storage',
	(nodeStorage) => {
		it.each(parsedSources)(
			'a built leaf, read from its holder and given a parsed leaf’s sides, renders as the parsed leaf: %j',
			async (source) => {
				using rs: any = await createEngine(rust, { nodeStorage });
				const parsed = rs
					.parse(source)
					.$query()
					.$descendants.find(
						(node: any) => typeof node === 'object' && rs.is.identifier(node) && String(node.$render()).includes('x')
					);
				const holder = rs.build.functionItem({ name: rs.build.identifier('x'), parameters: rs.build.parameters(), body: rs.build.block() });
				const leading = parsed.$trivia.leading() ?? [];
				const trailing = parsed.$trivia.trailing() ?? [];
				holder.name().$update((draft: any) => {
					draft.$trivia.leading = leading;
					draft.$trivia.trailing = trailing;
				});
				expect(String(holder.name().$render())).toBe(String(parsed.$render()));
			}
		);

		it.each(
			writtenSources.flatMap((source) => (['leading', 'trailing'] as const).map((side) => [source, side] as const))
		)(
			'a parsed leaf with a side written after the parse renders its written side alone as within its holder, which keeps its other comments: %j, %s',
			async (source, side) => {
				const [alone, held] = await written(nodeStorage, source, side);
				expect(alone).toContain('/*w*/');
				expect(held).toBe(`let ${alone} = 1;`);
			}
		);

		it.each([
			['leading', 'let /*w*/ x\n /*b*/ = 1;'],
			['trailing', 'let /*a*/   x /*w*/ = 1;']
		] as const)('keeps the source bytes on the other side of a parsed leaf: %s', async (side, expected) => {
			expect((await written(nodeStorage, SPACED, side))[1]).toBe(expected);
		});
	}
);
