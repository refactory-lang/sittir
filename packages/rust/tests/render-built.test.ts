import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { addressOf, cellFormatOf, nativeEngineOf } from '@sittir/common/engine';
import { recordOf, snapshotOf, treeOf, writeTrivia } from '@sittir/common/utils';
import { sideEntryOf } from '../../common/src/built-arena.ts';
import { arenaRefOf, siteOf } from '../../common/src/built-ref.ts';
import { coordinateIndex, coordinateOf, keyName, sitedLeaf } from '../../common/src/node-data.ts';
import { getActiveBackend } from '../src/backend.js';
import rust from '../src/index.ts';
import { TSKindId } from '../src/kinds.ts';
import { expectGiven } from './constructions.mts';

function addon() {
	const status = getActiveBackend();
	if (status.name !== 'native') throw new Error(`native backend unavailable: ${status.reason}`);
	return status.native;
}

function arenaEngine() {
	const native = nativeEngineOf(addon());
	const format = cellFormatOf(addon());
	const { arenaBytes } = addon();
	const { arenaRender, renderBuiltLeaf, arenaWords, arenaTextRefs } = native;
	if (
		format === undefined ||
		arenaRender === undefined ||
		renderBuiltLeaf === undefined ||
		arenaWords === undefined ||
		arenaBytes === undefined ||
		arenaTextRefs === undefined
	)
		throw new Error('the native addon was built without the arena feature');
	return {
		at: (chunk: number, word: number) => addressOf(chunk, word, format),
		words: (values: readonly number[], length = values.length) => {
			const chunk = arenaWords(length, false);
			chunk.data.set(values);
			return chunk;
		},
		entry: (text: string | Uint8Array) => {
			const encoded = typeof text === 'string' ? new TextEncoder().encode(text) : text;
			const size = (4 + encoded.length + 3) & ~3;
			const chunk = arenaBytes(native.handle, size);
			const marks = new Uint32Array(chunk.meta.buffer, chunk.meta.byteOffset, 2);
			const at = marks[1]!;
			new DataView(chunk.data.buffer, chunk.data.byteOffset).setUint32(at, encoded.length, true);
			chunk.data.set(encoded, at + 4);
			marks[1] = at + size;
			return addressOf(chunk.chunk, at, format);
		},
		textRef: (kind: number, entry: number) => {
			const chunk = arenaTextRefs(2);
			const marks = new Uint32Array(chunk.meta.buffer, chunk.meta.byteOffset, 2);
			const at = marks[1]!;
			chunk.data.set([(kind * 2 ** format.textRef.lengthBits + format.textRef.whole) >>> 0, entry], at);
			marks[1] = at + 2;
			return addressOf(chunk.chunk, at, format);
		},
		arenaWords,
		readEntryText: (entry: number) => native.readEntryText!(entry),
		arenaRender: (address: number) => arenaRender(native.handle, address, false, false, undefined, undefined),
		renderBuiltLeaf: (kind: number, text: number) => renderBuiltLeaf(native.handle, kind, text, null, false, false),
		dispose: () => native.dispose()
	};
}

const writtenEntry = (node: object) => sideEntryOf(node, arenaRefOf(node)!.arena, arenaRefOf(node)!.arena.engine())!;

const recordEngine = () => rust.createEngine();

describe('a built arena rendered natively', () => {
	it('writes records into native chunks in place, numbered from 1 as they are made, frees one it leaves with nothing live, and refuses an empty chunk', () => {
		const native = arenaEngine();
		const first = native.arenaWords(4, false);
		expect(first.chunk).toBe(1);
		expect(Array.from(first.data)).toEqual([0, 0, 0, 0]);
		first.data.set([TSKindId.Identifier, 0]);
		expect(Array.from(first.data)).toEqual([TSKindId.Identifier, 0, 0, 0]);
		const second = native.arenaWords(8, false);
		expect([second.chunk, second.data.length, second.freed]).toEqual([2, 8, [1]]);
		expect(first.data.length).toBe(0);
		expect(() => native.arenaWords(0, false)).toThrow(/chunk past/);
	});

	it('reads a word no builder wrote as zero, inside its chunk', () => {
		const native = arenaEngine();
		const { chunk } = native.words([], 16);
		expect(() => native.arenaRender(native.at(chunk, 9))).toThrow(/record kind 0 is not one a record writer writes/);
	});

	it('admits a lone leaf by its kind and its TextRef', () => {
		const native = arenaEngine();
		const x = native.textRef(TSKindId.Identifier, native.entry('x'));
		expect(native.renderBuiltLeaf(TSKindId.Identifier, x)).toBe('x');
		expect(() => native.renderBuiltLeaf(60000, x)).toThrow(/built leaf kind 60000/);
		expect(() => native.renderBuiltLeaf(TSKindId.Identifier, x + 64)).toThrow();
	});

	it('renders a built leaf whose bytes are no UTF-8 with U+FFFD for each bad sequence, and refuses nothing', () => {
		const native = arenaEngine();
		const bad = native.textRef(TSKindId.Identifier, native.entry(Uint8Array.of(0x61, 0xff, 0x62, 0xe2, 0x82)));
		expect(native.renderBuiltLeaf(TSKindId.Identifier, bad)).toBe('a\uFFFDb\uFFFD');
	});

	it("reads an entry's text natively, with U+FFFD for each bad sequence", () => {
		const native = arenaEngine();
		expect(native.readEntryText(native.entry('héllo'))).toBe('héllo');
		expect(native.readEntryText(native.entry(Uint8Array.of(0x61, 0xff, 0x62, 0xe2, 0x82)))).toBe('a\uFFFDb\uFFFD');
	});

	it('answers the string chunk an entry was written into while it has room, its written mark past that entry', () => {
		const native = arenaEngine();
		const first = native.entry('first');
		const second = native.entry('second');
		expect(second).toBe(first + 12);
		expect(native.renderBuiltLeaf(TSKindId.Identifier, native.textRef(TSKindId.Identifier, first))).toBe('first');
		expect(native.renderBuiltLeaf(TSKindId.Identifier, native.textRef(TSKindId.Identifier, second))).toBe('second');
	});

	it('refuses words that are no record it admits', () => {
		const native = arenaEngine();
		const { chunk } = native.words([1, 0]);
		expect(() => native.arenaRender(0)).toThrow(/record address 0 is not one a record writer writes/);
		expect(() => native.arenaRender(native.at(chunk, 9))).toThrow(/past what the arena wrote/);
		const other = arenaEngine();
		const written = other.words([60000, 0]);
		expect(() => other.arenaRender(other.at(written.chunk, 0))).toThrow(/record kind 60000 is not one a record writer writes/);
	});

	it('refuses, by name, a render from an arena its engine let go of, and detaches its chunks', () => {
		const native = arenaEngine();
		expect(() => native.arenaRender(native.at(1, 0))).toThrow(/past what the arena wrote/);
		const { chunk, data } = native.words([1, 0]);
		native.dispose();
		expect(data.length).toBe(0);
		expect(() => native.arenaRender(native.at(chunk, 0))).toThrow(/the arena that built a side's record was released/);
		expect(() => native.arenaWords(4, false)).toThrow(/the arena that built a side's record was released/);
	});

	it("refuses, by name, a record in a side once the engine that built it is disposed, and renders the rest after", async () => {
		const [owner, renderer] = [await recordEngine(), await recordEngine()];
		const b = owner.build;
		const noted = b.expressionStatement(b.identifier('x'));
		noted.$update((draft) => {
			draft.$trivia.with({ leading: [b.blockComment(b.blockCommentRegular(' owner '))] });
		});
		expect(renderer.render(noted).toString()).toBe('/* owner */ x;');
		owner.dispose();
		expect(() => renderer.render(noted).toString()).toThrow(/the arena that built a side's record was released/);
		expect(renderer.render(renderer.build.expressionStatement(renderer.build.identifier('y'))).toString()).toBe('y;');
	});

	it('writes a side of a built leaf at the site it names, refusing holder 0', async () => {
		const rs = await recordEngine();
		const b = rs.build;
		const statement = b.functionItem({ name: b.identifier('x'), parameters: b.parameters(), body: b.block() });
		const [holder, word, item] = siteOf(sitedLeaf(statement.name())!.$site);
		const arena = arenaRefOf(statement)!.arena;
		const entry = writtenEntry(b.blockComment(b.blockCommentRegular(' c ')));
		expect(() => arena.writeLeafSide(0, word!, item!, 'leading', [entry])).toThrow(/record address 0/);
		expect(rs.render(statement).toString()).toBe('fn x() {}');
		arena.writeLeafSide(holder!, word!, item!, 'leading', [entry]);
		expect(rs.render(statement).toString()).toBe('fn /* c */ x() {}');
	});

	it.each([
		['objects', async () => rust.createEngine({ nodeStorage: 'object' })],
		['records', recordEngine]
	])('refuses at the render, as its trivia type names it, a node of a kind no side holds: %s', async (_, make) => {
		const engine = await make();
		const b = engine.build;
		const x = b.expressionStatement(b.identifier('x'));
		const z = b.expressionStatement(b.identifier('z'));
		writeTrivia(x, { leading: [z as never] });
		expect(() => engine.render(x).toString()).toThrow(new RegExp(`unknown kind id ${z.$type} \\(\\w+\\) in TriviaNode`));
		expect(engine.render(b.expressionStatement(b.identifier('y'))).toString()).toBe('y;');
		engine.dispose();
	});

	it('refuses a built leaf holding a node of a kind no side holds, naming the kind', async () => {
		const engine = await recordEngine();
		const b = engine.build;
		const x = b.functionItem({ name: b.identifier('x'), parameters: b.parameters(), body: b.block() }).name();
		const z = b.expressionStatement(b.identifier('z'));
		writeTrivia(x, { leading: [z as never] });
		expect(() => engine.render(x).toString()).toThrow(new RegExp(`unknown kind id ${z.$type} \\(expression_statement\\) in TriviaNode`));
		engine.dispose();
	});

	it.each([
		['objects', async () => rust.createEngine({ nodeStorage: 'object' })],
		['records', recordEngine]
	])('renders a node another engine of its language built with the sides that engine wrote, under its own options: %s', async (_, make) => {
		const noted = (engine: Awaited<ReturnType<typeof make>>, name: string, note: string) => {
			const b = engine.build;
			const statement = b.expressionStatement(b.identifier(name));
			statement.$update((draft) => {
				draft.$trivia.with({ leading: [b.blockComment(b.blockCommentRegular(note))] });
			});
			return statement;
		};
		const [owner, renderer] = [await make(), await make()];
		const built = noted(owner, 'x', ' owner ');
		noted(renderer, 'y', ' renderer ');
		expect(renderer.render(built).toString()).toBe('/* owner */ x;');
		expect(owner.render(built).toString()).toBe('/* owner */ x;');
	});

	describe('a built record in a side of a node its own engine holds', () => {
		type Engine = Awaited<ReturnType<typeof recordEngine>>;
		type Statement = { $trivia: { trailing(): readonly unknown[]; with(sides: object): unknown }; $update(edit: (draft: { $trivia: { with(sides: object): void } }) => void): void };
		const statementOf = (engine: Engine) => {
			const parsed = engine.parse('fn f() {\n    g();\n}\n');
			return { parsed, statement: () => (parsed.statements()[0] as unknown as { body(): { statements(): readonly Statement[] } }).body().statements()[0]! };
		};
		const holders = async (make: () => Promise<Engine>) => {
			const engine = await make();
			const { parsed, statement } = statementOf(engine);
			const built = engine.build.expressionStatement(engine.build.identifier('x'));
			const comment = engine.build.blockComment(engine.build.blockCommentRegular(' c '));
			statement().$update((draft) => {
				draft.$trivia.with({ trailing: [comment] });
			});
			built.$update((draft) => {
				draft.$trivia.with({ trailing: [comment] });
			});
			return { engine, parsed, statement, built, comment };
		};
		const rendered = async (make: () => Promise<Engine>) => {
			const { engine, parsed, built } = await holders(make);
			return { parsed: engine.render(parsed).toString(), built: engine.render(built).toString() };
		};

		it('renders where the side renders, on records as on objects', async () => {
			const objects = await rendered(async () => rust.createEngine({ nodeStorage: 'object' }));
			expect(objects).toEqual({ parsed: 'fn f() {\n    g(); /* c */\n}\n', built: 'x; /* c */' });
			expect(await rendered(recordEngine)).toEqual(objects);
		});

		it("reads back as its builder's node where it was put first, and as a copy of it where it was put next", async () => {
			const { statement, built, comment } = await holders(recordEngine);
			expectGiven(statement().$trivia.trailing()[0]!, comment);
			const copied = built.$trivia.trailing()[0] as typeof comment;
			expect([copied.$type, String(copied), recordOf(copied) === recordOf(comment)]).toEqual([comment.$type, String(comment), false]);
		});

		it("refuses by name another engine's record, in a parsed and a built holder", async () => {
			const [builder, holder] = [await recordEngine(), await recordEngine()];
			const comment = builder.build.blockComment(builder.build.blockCommentRegular(' c '));
			const refusal = "cannot write another engine's record into a side: a side holds only its holder's engine's records";
			expect(() => holder.build.expressionStatement(holder.build.identifier('x')).$trivia.with({ trailing: [comment] })).toThrow(refusal);
			expect(() => statementOf(holder).statement().$trivia.with({ trailing: [comment] })).toThrow(refusal);
		});

		it('refuses in a side of an object node, whose engine keeps no arena', async () => {
			const comment = (await recordEngine()).build.blockComment(' c ');
			const objects = await rust.createEngine({ nodeStorage: 'object' });
			const statement = objects.build.expressionStatement(objects.build.identifier('x'));
			expect(() => statement.$trivia.with({ trailing: [comment] })).toThrow("a side names an arena's record, and its engine keeps no arena");
			expect(() => statementOf(objects).statement().$trivia.with({ trailing: [comment] })).toThrow("a side names an arena's record, and its engine keeps no arena");
		});

		it('names a parsed leaf by its holder and the cell that holds it', async () => {
			const engine = await recordEngine();
			const item = engine.parse('fn f() {}\n').statements()[0] as unknown as { readonly $at: number; name(): { $text(): string } };
			const leaf = item.name();
			const at = coordinateOf(leaf) as unknown as { readonly $node: number; readonly $site: readonly [number, number] };
			expect(at.$node).toBe(item.$at);
			expect(at.$site).toEqual([expect.any(Number), 0]);
			expect(at.$site[0]).toBeGreaterThan(0);
			const { nodeId } = treeOf(leaf)!.arena!.format;
			expect(keyName(coordinateIndex(at as never, nodeId), nodeId)).toEqual({ node: item.$at, site: at.$site[0] });
			expect((treeOf(leaf)!.arena!.named(at as never) as { $text(): string }).$text()).toBe('f');
		});

		it("reads back as its builder's node from a parsed unit's side", async () => {
			const engine = await recordEngine();
			const block = (engine.parse('fn f() {\n    ;\n    x();\n}\n').statements()[0] as unknown as { body(): object }).body();
			const tree = treeOf(block)!;
			const holder = (block as { readonly $at: number }).$at;
			const read = tree.arena!.readOfView(block);
			const key = (site: readonly [number, number]): number => coordinateIndex({ $node: holder, $site: site, $span: { start: 0, end: 0 }, $type: 0 } as never, tree.arena!.format.nodeId);
			const sites = Array.from({ length: 16 }, (_, word) => [word + 1, 0] as const);
			const comments = sites.map(() => engine.build.blockComment(engine.build.blockCommentRegular(' c ')));
			const unit = sites.findIndex((site, n) => {
				try {
					tree.writeTriviaSide!(key(site), read, 'leading', [writtenEntry(comments[n]!)]);
				} catch {
					return false;
				}
				return (tree.unitSides!(holder, block) as readonly unknown[]).length > 0 || (tree.writeTriviaSide!(key(site), read, 'leading', []), false);
			});
			expect(unit).not.toBe(-1);
			const [entry, ...rest] = (tree.unitSides!(holder, block) as readonly { leading: readonly { $equals(other: unknown): boolean }[] }[])[0]!.leading;
			expect([rest.length, entry?.$equals(comments[unit])]).toEqual([0, true]);
			expect(JSON.stringify(snapshotOf(block))).toContain('" c "');
		});
	});

	it("renders a built record with its builder's sides once nothing else names its builder", () => {
		// A collection can only be forced under `--expose-gc`, so the case runs
		// in a child process that reports the render before and after.
		const fixture = fileURLToPath(new URL('../../common/tests/fixtures/built-sides-release.mts', import.meta.url));
		const out = execFileSync(process.execPath, ['--expose-gc', '--import', 'tsx', fixture], {
			cwd: fileURLToPath(new URL('..', import.meta.url)),
			encoding: 'utf8',
			env: { ...process.env, SITTIR_BACKEND: 'native' }
		});
		expect(JSON.parse(out.trim().split('\n').at(-1) ?? '')).toEqual({ before: '/* its builder */ x;', after: '/* its builder */ x;' });
	}, 60_000);
});
