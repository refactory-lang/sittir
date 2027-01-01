// A word the parser added to repair broken code is no word of the source. A
// portable read hands on the node that holds it as it is, with the reason
// `error`, also after an edit elsewhere in the file and in a copy of the node.
// Once an edit has changed that node itself, it is what the edit says it is.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import type { PortableCarry } from '@semmetree/types';
import rust from '../../../rust/src/index.ts';
import typescript from '../../../typescript/src/index.ts';

const LANGUAGES = { rust, typescript } as const;
const CASES: readonly (readonly [keyof typeof LANGUAGES, string, number])[] = [
	['rust', 'fn a() {}\nfn h() { let y = 1 }\n', rust.kinds.LetDeclaration],
	['rust', 'fn a() {}\nuse b::c\nfn h() {}\n', rust.kinds.UseDeclaration],
	['rust', 'fn a() {}\nstruct S { x: u8\n', rust.kinds.StructItemNamed],
	['typescript', 'function a() {}\nlet y = f(1;\n', typescript.kinds.CallExpressionCall],
	['typescript', 'function a() {}\nfunction h() { return [1, 2; }\n', typescript.kinds.Array]
];

describe.each(['object', 'arena'] as const)('in %s storage', async (nodeStorage) => {
	const on = Object.fromEntries(
		await Promise.all(Object.entries(LANGUAGES).map(async ([name, language]) => [name, await portableOn((await sharedEngine(() => createEngine(language as never, { nodeStorage }))) as never)]))
	) as Record<keyof typeof LANGUAGES, any>;
	const keptIn = (language: keyof typeof LANGUAGES, node: unknown): readonly number[] => {
		const carried: (readonly [number, PortableCarry])[] = [];
		on[language].read(node, (kept: { readonly $type: number }, carry: PortableCarry) => void carried.push([kept.$type, carry]));
		return carried.filter(([, carry]) => carry.reason === 'error').map(([kind]) => kind);
	};
	const rename = (draft: any): void => void (draft.statements[0].name = 'z');

	it.each(CASES)('%s %j keeps the node of kind %i as it is, parsed, after an edit of another node and in a copy', (language, source, kind) => {
		const { engine } = on[language];
		const root = engine.parse(source);
		expect(root.$errors.map((region: { readonly kind: string }) => region.kind)).toContain('missing');
		expect(keptIn(language, root)).toEqual([kind]);
		const changed = root.$withEdits(rename);
		const placed = language === 'rust' ? engine.build.sourceFile({ statements: [root.statements()[1]] }) : engine.build.program({ statements: [root.statements()[1]] });
		expect([changed, placed, placed.$withEdits(() => {}), changed.$withEdits(rename)].map((tree) => keptIn(language, tree))).toEqual([[kind], [kind], [kind], [kind]]);
		root.$update(rename);
		expect(keptIn(language, root)).toEqual([kind]);
		root.$update(rename);
		expect(keptIn(language, root)).toEqual([kind]);
	});

	it('a statement whose value an edit replaced is read as what it is', () => {
		const root = on.rust.engine.parse('fn a() {}\nfn h() { let y = 1 }\n');
		root.$update((draft: any) => void (draft.statements[1].body.statements[0].value = '2'));
		expect(keptIn('rust', root)).toEqual([]);
	});
});
