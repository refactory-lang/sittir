import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import rust from '../../rust/src/index.ts';
import { arenaRefOf } from '../src/built-ref.ts';
import { coordinateOf } from '../src/node-data.ts';
import { nodeText } from '../src/utils.ts';
import { functionItemOf, identifierOf } from './fixtures/function-item.mts';

const NAME = 'a_rather_long_identifier_name';

function kept(kase: 'first-ascii' | 'first-two-byte' | 'first-short' | 'first-two-letters' | 'first-long' | 'first-long-ascii' | 'placed-after-release'): number {
	const fixture = fileURLToPath(new URL('./fixtures/text-ref-retention.mts', import.meta.url));
	const out = execFileSync(process.execPath, ['--expose-gc', '--import', 'tsx', fixture, kase], {
		cwd: fileURLToPath(new URL('../../rust', import.meta.url)),
		encoding: 'utf8',
		env: { ...process.env, SITTIR_BACKEND: 'native' }
	});
	return JSON.parse(out.trim().split('\n').at(-1) ?? '') as number;
}

describe('a text kept past its read', () => {
	it('is a copy at its first ask when 13 characters or more, so it keeps none of its source', () => {
		expect({ ascii: kept('first-ascii'), twoByte: kept('first-two-byte') }).toEqual({ ascii: expect.closeTo(0, 0), twoByte: expect.closeTo(0, 0) });
	}, 120_000);

	it('keeps none of its source when it is short', () => {
		expect({ three: kept('first-short'), two: kept('first-two-letters') }).toEqual({ three: expect.closeTo(0, 0), two: expect.closeTo(0, 0) });
	}, 120_000);

	it('keeps none of its source when it is thousands of characters long', () => {
		expect({ ascii: kept('first-long-ascii'), twoByte: kept('first-long') }).toEqual({ ascii: expect.closeTo(0, 0), twoByte: expect.closeTo(0, 0) });
	}, 120_000);

	it("resolves for a leaf read after its root's release, and pins only its bytes", () => {
		expect(kept('placed-after-release')).toBeCloseTo(0, 0);
	}, 120_000);
});

describe('a TextRef held across holders', () => {
	const arena = () => rust.createEngine({ nodeStorage: 'arena' });
	type Engine = Awaited<ReturnType<typeof arena>>;
	const memory = (rs: Engine) => rs.diagnostics.arenaMemory!()!;
	type Name = ReturnType<typeof identifierOf> | ReturnType<Engine['build']['identifier']>;
	const holder = (rs: Engine, name: Name) => rs.build.functionItem({ name, parameters: rs.build.parameters(), body: rs.build.block() });

	const recordOf = (node: object): number => (coordinateOf(node) as unknown as { readonly $node: number }).$node;

	it("resolves a read's leaf with no side placed under a built holder after the read's root's release, which frees the read's holder", async () => {
		using rs = await arena();
		const round = (): void => {
			const root = rs.parse(`fn ${NAME}() {}\n`);
			const read = functionItemOf(root);
			const built = holder(rs, identifierOf(read));
			rs.release(root);
			expect(String(built)).toBe(`fn ${NAME}() {}`);
			expect(nodeText(built.name())).toBe(NAME);
			expect(() => arenaRefOf(built)!.arena.refuseReleased(recordOf(read))).toThrow('released');
			rs.release(built);
		};
		round();
		const released = memory(rs);
		round();
		expect(memory(rs)).toEqual(released);
	});

	it("copies a read's leaf's sides to its site under a built holder, which holds nothing of the read once its root is released", async () => {
		using rs = await arena();
		const round = (): void => {
			const root = rs.parse(`fn /* n */ ${NAME}() {}\n`);
			const read = functionItemOf(root);
			const built = holder(rs, identifierOf(read));
			rs.release(root);
			expect(String(built)).toBe(`fn /* n */ ${NAME}() {}`);
			expect(() => arenaRefOf(built)!.arena.refuseReleased(recordOf(read))).toThrow('released');
			rs.release(built);
		};
		round();
		const released = memory(rs);
		round();
		expect(memory(rs)).toEqual(released);
	});

	it("frees a built leaf placed under a read's holder with the read", async () => {
		using rs = await arena();
		const round = (): void => {
			const root = rs.parse('fn f() {}\n');
			functionItemOf(root).$update((draft) => {
				draft.$trivia.with({ leading: [rs.build.lineComment(` ${NAME}`)] });
			});
			expect(root.$render()).toBe(`// ${NAME}\nfn f() {}\n`);
			rs.release(root);
		};
		round();
		const released = memory(rs);
		round();
		expect(memory(rs)).toEqual(released);
	});

	it('comes back to where it started however often one text is placed and released', async () => {
		using rs = await arena();
		const leaf = rs.build.identifier(NAME);
		const round = (): void => {
			const root = rs.parse(`fn ${NAME}() {}\n`);
			const placed = [holder(rs, leaf), holder(rs, identifierOf(functionItemOf(root))), holder(rs, leaf)];
			rs.release(root);
			for (const built of placed) expect(String(built)).toBe(`fn ${NAME}() {}`);
			for (const built of placed) rs.release(built);
		};
		round();
		const released = memory(rs);
		for (let n = 0; n < 5; n += 1) round();
		expect(memory(rs)).toEqual(released);
	});

	it('takes back the counts of a construction it refuses', async () => {
		using rs = await arena();
		const gone = rs.build.block();
		rs.release(gone);
		holder(rs, rs.build.identifier('settled_name')).$render();
		const [name, parameters] = [rs.build.identifier(`${NAME}_refused`), rs.build.parameters()];
		const before = memory(rs);
		expect(() => rs.build.functionItem({ name, parameters, body: gone })).toThrow('was released');
		expect(memory(rs)).toEqual(before);
	});
});
