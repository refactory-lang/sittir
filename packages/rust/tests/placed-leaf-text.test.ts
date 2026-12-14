import { describe, expect, it, vi } from 'vitest';
import { createEngine } from '@sittir/common';
import { arenaRefOf } from '../../common/src/built-ref.ts';
import rust from '../src/index.ts';

type Node = { [member: string]: any } & Disposable;

describe("a placed leaf's text, arena storage", () => {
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
