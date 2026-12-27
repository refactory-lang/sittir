import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { routeReadOf } from '../src/record-view.ts';
import rust from '../../rust/src/index.ts';

type ReadArena = { sourceOf(read: readonly [number, number]): number };

const arenaOf = (root: unknown): ReadArena => (root as { $tree: { arena: ReadArena } }).$tree.arena;

const MALFORMED = 'fn f() {} @@\n\nfn g() {}\n';
const REGIONS = [{ start: 10, end: 12 }];

const regionsOf = (root: any) => root.$errors.map((region: { span: unknown }) => region.span);

describe('two reads of one text share its pool entry and nothing else', () => {
	it('names one source entry for both reads, and a read of its own for each', async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const one = rs.parse(MALFORMED);
		const other = rs.parse(MALFORMED);
		const arena = arenaOf(one);
		const reads = [one, other].map((root) => routeReadOf(root)!);
		expect(arena.sourceOf(reads[0]!)).toBe(arena.sourceOf(reads[1]!));
		expect(reads[0]).not.toEqual(reads[1]);
	});

	it.each([
		['the edited read', 0],
		['the untouched read', 1]
	] as const)("leaves the survivor's errors, trivia and rendering as they were when %s is released first", async (_, released) => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const reads = [rs.parse(MALFORMED), rs.parse(MALFORMED)];
		reads[0].statements()[0].$update((draft: any) => {
			draft.$trivia.with({ leading: [rs.build.lineComment(' one')] });
		});
		reads[1].statements()[1].$update((draft: any) => {
			draft.$trivia.with({ leading: [rs.build.lineComment(' other')] });
		});
		const rendered = ['// one\nfn f() {} @@\n\nfn g() {}\n', 'fn f() {} @@\n\n// other\nfn g() {}\n'];
		expect(reads.map((read) => read.$render().toString()), 'an edit on one read never shows in the other').toEqual(rendered);
		reads[released][Symbol.dispose]();
		const survivor = reads[1 - released];
		expect(regionsOf(survivor)).toEqual(REGIONS);
		expect(survivor.$render().toString()).toBe(rendered[1 - released]);
	});
});

describe("a built leaf's pool entry", () => {
	it.each([
		['32 units, each ASCII', (n: number) => String(n).padStart(32, 'a')],
		['33 units, each ASCII', (n: number) => String(n).padStart(33, 'b')],
		['31 ASCII units, then one past ASCII', (n: number) => `${String(n).padStart(31, 'c')}é`],
		['units past ASCII', (n: number) => `café_名前${n}`]
	] as const)('holds the UTF-8 bytes native renders, in more entries than one string chunk holds: %s', async (_, name) => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const names = Array.from({ length: 600 }, (_, n) => name(n));
		const root = rs.build.sourceFile({ statements: names.map((text) => rs.build.expressionStatement.terminated(rs.build.identifier(text))) });
		expect(rs.render(root).toString()).toBe(names.map((text) => `${text};\n`).join(''));
	});
});
