import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import rust from '../src/index.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const [A, B] = ['fn a() {}', 'fn b() {}'];

describe.each(['object', 'arena'] as const)('a file in %s storage that holds its first item twice', (nodeStorage) => {
	it.each([
		['reversed', (items: any[]) => void items.reverse(), [B, A, A]],
		['with the first and the last taking places', (items: any[]) => void ([items[0], items[2]] = [items[2], items[0]]), [B, A, A]],
		['with the first and the last replaced by others', (items: any[]) => void ([items[0], items[2]] = [items[2], items[1]]), [B, A, A]]
	])('keeps the item between when it is %s', async (_what, edit, expected) => {
		using engine = (await createEngine(rust, { nodeStorage })) as any;
		const root = engine.parse(`${A}\n${B}\n`);
		root.$update((d: any) => void d.statements.unshift(d.statements[0]));
		root.$update((d: any) => edit(d.statements));
		expect(Array.from(root.statements(), String)).toEqual(expected);
		expect(String(root).split('\n').filter(Boolean)).toEqual(expected);
	});

	it('keeps the item when the first takes the place of the second and that one moves before it', async () => {
		using engine = (await createEngine(rust, { nodeStorage })) as any;
		const root = engine.parse(`${A}\n${B}\n`);
		root.$update((d: any) => void (d.statements[1] = d.statements[0]));
		root.$update((d: any) => void d.statements.unshift(d.statements.pop()));
		expect(String(root).split('\n').filter(Boolean)).toEqual([A, A]);
	});

	it('keeps the items before the last when that one is a second copy and is replaced', async () => {
		using engine = (await createEngine(rust, { nodeStorage })) as any;
		const root = engine.parse(`${A}\n${B}\n`);
		root.$update((d: any) => void d.statements.push(d.statements[1]));
		root.$update((d: any) => void ([d.statements[0], d.statements[2]] = [d.statements[2], d.statements[0]]));
		expect(String(root).split('\n').filter(Boolean)).toEqual([B, B, A]);
	});
});
