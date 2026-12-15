import { describe, expect, it, vi } from 'vitest';
import { createEngine } from '@sittir/common';
import { arenaRefOf } from '../../common/src/built-ref.ts';
import rust from '../src/index.ts';

type Node = { [member: string]: any } & Disposable;

describe("a placed leaf's text, arena storage", () => {
	it('shares a whole typed spelling with an equal built leaf and keeps its own trivia site', async () => {
		using rs = (await createEngine(rust, { nodeStorage: 'arena' })) as unknown as Node;
		const root = rs.parse('const A: [u8; 2] = [/* π */ naïve, naïve];\n');
		const read = root.statements()[0].value().at(0);
		const placed = rs.build.arrayExpressionList({ elements: [read, read, rs.build.identifier('naïve')] });
		const ref = (item: number) => arenaRefOf(placed.at(item))!.text!.at;
		expect(ref(0)).toBe(ref(2));
		expect(ref(1)).toBe(ref(2));
		placed.at(0).$trivia.leading(rs.build.blockComment('/* changed */'));
		expect(placed.at(0).$render()).toContain('/* changed */');
		expect(placed.at(1).$render()).toContain('/* π */');
		expect(read.$render()).toContain('/* π */');
		rs.release(root);
		expect(placed.at(1).$text()).toBe('naïve');
		rs.release(placed);
		expect(rs.diagnostics.arenaMemory().live).toBe(0);
	});

	it('detaches extended UTF-8 spellings for both the name and the captured comment', async () => {
		using rs = (await createEngine(rust, { nodeStorage: 'arena' })) as unknown as Node;
		const name = 'é'.repeat(34567);
		const body = 'λ'.repeat(35001);
		const root = rs.parse(`const A: [u8; 1] = [/*${body}*/ ${name}];\n`);
		expect(root.$errors).toHaveLength(0);
		const placed = rs.build.arrayExpressionList({ elements: [root.statements()[0].value().at(0)] });
		rs.release(root);
		const leaf = placed.at(0);
		const comment = leaf.$trivia.leading().find((entry: unknown) => typeof entry !== 'number');
		expect(leaf.$text()).toBe(name);
		expect(comment.content().$text()).toBe(body);
		expect(comment.$render()).toBe(`/*${body}*/`);
		rs.release(placed);
		expect(rs.diagnostics.arenaMemory().live).toBe(0);
	});

	it.each(['first', 'last'])(
		'keeps only the %s placed name and its captured comment after releasing a large read',
		async (end) => {
			using rs = (await createEngine(rust, { nodeStorage: 'arena' })) as unknown as Node;
			const n = 6400;
			const pick = end === 'first' ? 0 : n - 1;
			const items = Array.from({ length: n }, (_, i) => `/* λ${i} */ v${i}`);
			const source = `const A: [u8; ${n}] = [${items.join(', ')}];\n`;
			const root = rs.parse(source);
			expect(root.$errors).toHaveLength(0);
			const placed = rs.build.arrayExpressionList({ elements: [root.statements()[0].value().at(pick)] });
			rs.release(root);
			expect(rs.diagnostics.arenaMemory().chunks).toBeLessThan(Buffer.byteLength(source));
			const leaf = placed.at(0);
			expect(leaf.$text()).toBe(`v${pick}`);
			expect(
				leaf.$trivia
					.leading()
					.find((entry: unknown) => typeof entry !== 'number')
					.$render()
			).toBe(`/* λ${pick} */`);
			expect(placed.$render()).toContain(items[pick]);
			rs.release(placed);
			expect(rs.diagnostics.arenaMemory().live).toBe(0);
		}
	);

	it('is read when the leaf is acquired, from the TextRef decoded there, and kept', async () => {
		using rs = (await createEngine(rust, { nodeStorage: 'arena' })) as unknown as Node;
		const root = rs.parse('fn a() {}\nfn bé() {}\nfn c() {}\n');
		const edits: Node[] = root.statements().map((fn: Node) => fn.$with.name(fn.name()));
		const arena = arenaRefOf(edits[0])!.arena;
		const textOf = vi.spyOn(arena, 'textOf');
		const names = edits.map((edit) => edit.name());
		expect(names.map((name) => arenaRefOf(name)!.text?.text)).toEqual(['a', 'bé', 'c']);
		expect(names.map((name) => name.$text())).toEqual(['a', 'bé', 'c']);
		expect(names.map((name) => name.$text())).toEqual(['a', 'bé', 'c']);
		expect(textOf).not.toHaveBeenCalled();
	});

	it('read first after its read is released, while its holder holds it, is its text', async () => {
		using rs = (await createEngine(rust, { nodeStorage: 'arena' })) as unknown as Node;
		const root = rs.parse('fn a() {}\nfn bé() {}\n');
		const edits: Node[] = root.statements().map((fn: Node) => fn.$with.name(fn.name()));
		const names = edits.map((edit) => edit.name());
		root[Symbol.dispose]();
		for (let n = 0; n < 2000; n++) rs.parse(`fn q${n}() { w${n}; }\n`)[Symbol.dispose]();
		expect(names.map((name) => name.$text())).toEqual(['a', 'bé']);
		expect(edits.map((edit) => String(edit.$render()))).toEqual(['fn a() {}', 'fn bé() {}']);
	});
});

describe('a shared captured comment at source release', () => {
	const commentOf = (leaf: Node) => leaf.$trivia.leading().find((entry: unknown) => typeof entry !== 'number');

	it('keeps the original read intact when a destination goes away first', async () => {
		using rs = (await createEngine(rust, { nodeStorage: 'arena' })) as unknown as Node;
		const source = 'const A: [u8; 1] = [/* λ */ x];\n';
		const root = rs.parse(source);
		const arena = arenaRefOf(root)!.arena;
		const backing = arena.sourceText(arena.sourceOf(root.$at), root.$at);
		const leaf = root.statements()[0].value().at(0);
		const comment = commentOf(leaf);
		const content = comment.content();
		const first = rs.build.arrayExpressionList({ elements: [rs.build.identifier('first')] });
		first.at(0).$trivia.leading(comment);
		rs.release(first);
		expect(root.$render()).toBe(source);
		expect(commentOf(leaf).$equals(comment)).toBe(true);
		expect(content.$text()).toBe(' λ ');
		expect(backing.text).toBe(source);
		expect(arena.parsed(comment.$at)).toBe(true);
		const second = rs.build.arrayExpressionList({ elements: [rs.build.identifier('second')] });
		second.at(0).$trivia.leading(comment);
		rs.release(root);
		expect(content.$render()).toBe(' λ ');
		expect(backing).toMatchObject({ text: null, raw: null, table: null });
		expect(arena.parsed(comment.$at)).toBe(false);
		expect(content.$equals(commentOf(second.at(0)).content())).toBe(true);
		expect(commentOf(second.at(0)).content().$equals(content)).toBe(true);
		const third = rs.build.arrayExpressionList({ elements: [rs.build.identifier('third')] });
		third.at(0).$trivia.leading(comment);
		second.at(0).$trivia.leading(rs.build.blockComment('/* replacement */'));
		expect(second.$render()).toBe('[/* replacement */ second]');
		expect(third.$render()).toBe('[/* λ */ third]');
		rs.release(second);
		expect(commentOf(third.at(0)).$equals(comment)).toBe(true);
		rs.release(third);
		expect(() => content.$text()).toThrow(/released|freed/);
		expect(() => comment.$render()).toThrow(/released|freed/);
		expect(rs.diagnostics.arenaMemory().live).toBe(0);
	});

	it.each(['first', 'last'])('retires the source behind the %s comment without changing either alias', async (end) => {
		using rs = (await createEngine(rust, { nodeStorage: 'arena' })) as unknown as Node;
		const n = 6400;
		const items = Array.from({ length: n }, (_, i) => `/* λ${i} */ v${i}`);
		const source = `const A: [u8; ${n}] = [${items.join(', ')}];\n`;
		const root = rs.parse(source);
		const pick = end === 'first' ? 0 : n - 1;
		const original = root.statements()[0].value().at(pick);
		const comment = commentOf(original);
		const content = comment.content();
		const make = (name: string) => {
			const dest = rs.build.arrayExpressionList({ elements: [rs.build.identifier(name)] });
			dest.at(0).$trivia.leading(comment);
			return dest;
		};
		const a = make('alpha');
		const b = make('beta');
		expect(commentOf(a.at(0)).$equals(comment)).toBe(true);
		expect(root.$render()).toBe(source);
		rs.release(root);
		expect(rs.diagnostics.arenaMemory().chunks).toBeLessThan(Buffer.byteLength(source));
		expect(commentOf(a.at(0)).$equals(comment)).toBe(true);
		expect(commentOf(b.at(0)).$equals(comment)).toBe(true);
		expect(comment.$render()).toBe(`/* λ${pick} */`);
		expect(content.$render()).toBe(` λ${pick} `);
		expect(content.$text()).toBe(` λ${pick} `);
		expect(content.$equals(commentOf(a.at(0)).content())).toBe(true);
		expect(a.$render()).toBe(`[/* λ${pick} */ alpha]`);
		rs.release(a);
		expect(b.$render()).toBe(`[/* λ${pick} */ beta]`);
		expect(commentOf(b.at(0)).content().$text()).toBe(` λ${pick} `);
		rs.release(b);
		expect(rs.diagnostics.arenaMemory().live).toBe(0);
	});
});
