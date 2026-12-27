import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { unitSidesOf } from '../../common/src/node-data.ts';
import { unitSideRead, writeUnitSides } from '../../common/src/sides.ts';
import { handleOf } from '../../common/src/utils.ts';
import { constructions } from './constructions.mts';

const source = 'fn f() {\n    /* c */ ;\n    x();\n}\n';
const kept = '{\n    /* c */ ;\n    x();\n}';
const dropped = '{\n    ;\n    x();\n}';

type Block = { statements(): Iterable<unknown>; readonly $with: { statements(...items: unknown[]): Block }; $update(edit: (draft: any) => void): void };

describe.each(constructions)("a unit's sides through a rebuild (%s)", (_, rs) => {
	const parsed = () => (rs.parse(source).statements()[0] as unknown as { body(): Block }).body();
	const rebuilt = (block: Block) => block.$with.statements(...block.statements());
	const rendered = (block: Block) => rs.render(block as never).toString();

	it('keeps them in a rebuild of the parsed block', () => {
		expect(rendered(rebuilt(parsed()))).toBe(kept);
	});

	it('keeps them in a rebuild of a rebuild', () => {
		expect(rendered(rebuilt(rebuilt(parsed())))).toBe(kept);
	});

	it('takes a write over the sides a rebuild carries, before its first render', () => {
		const block = rebuilt(parsed());
		block.$update((draft) => void draft.statements[0].$trivia.with({ leading: [] }));
		expect(rendered(block)).toBe(dropped);
	});

	it('keeps them in a rebuild rendered after another rebuild was released unrendered', () => {
		const block = rebuilt(parsed());
		const other = rebuilt(parsed()) as Block & Disposable;
		other[Symbol.dispose]();
		expect(rendered(block)).toBe(kept);
	});
});

describe.each(constructions)("a built node's sites once it takes the place of a parsed node of its kind (%s)", (_, rs) => {
	it("keeps the unit side and the side written through its leaf before, in the copy that names the parsed node", () => {
		const declaration = rs.parse('fn f() {\n    let r = a..b;\n}\n').$query().$descendants.ofType(rs.kinds.LetDeclaration).at(0);
		if (declaration === undefined || typeof declaration !== 'object') throw new Error('expected a let declaration');
		const comment = (text: string) => rs.build.blockComment(rs.build.blockCommentRegular(text));
		const text = (entries: readonly unknown[] | undefined) => entries?.map((entry) => String((entry as { $render(): unknown }).$render()));
		const range = rs.build.rangeExpression.bounded({ start: rs.build.identifier('c'), operator: rs.kinds.DotDot, end: rs.build.identifier('d') });
		const start = range.start();
		if (!rs.is.identifier(start)) throw new Error('expected an identifier');
		writeUnitSides(range, [{ slot: '_operator', item: 0, trailing: [comment(' u ')] }]);
		start.$update((draft) => {
			draft.$trivia.with({ leading: [comment(' l ')] });
		});
		const edited = declaration.$with.value(range);
		const value = edited.value() as typeof range;
		expect(edited.$render()).toBe('let r = /* l */ c.. /* u */d;');
		expect(text((value.start() as typeof start).$trivia.leading() as readonly unknown[])).toEqual(['/* l */']);
		expect(unitSidesOf(value)?.map(({ slot, item }) => [slot, item])).toEqual([['_operator', 0]]);
		const sides = (['leading', 'trailing'] as const).map((side) => text(unitSideRead(value, handleOf(value as never)!, '_operator', 0, side)));
		expect(sides).toEqual([[], ['/* u */']]);
	});
});

type Item = { name(): { $update(edit: (draft: { $trivia: { with(sides: object): void } }) => void): void }; readonly $with: { body(body: unknown): unknown } };

describe.each(constructions)("a read leaf's sides through a placement (%s)", (_storage, rs) => {
	const comment = (text: string) => rs.build.blockComment(rs.build.blockCommentRegular(text));
	const rendered = (node: unknown) => rs.render(node as never).toString();
	const placed = () => {
		const root = rs.parse('fn /* n */ f() {}\n');
		const read = root.statements()[0] as unknown as Item;
		const name = read.name();
		const fn = rs.build.functionItem({ name: name as never, parameters: rs.build.parameters(), body: rs.build.block() }) as unknown as Item;
		return { root, read, name, fn };
	};

	it('carries the sides it holds when placed', () => {
		expect(rendered(placed().fn)).toBe('fn /* n */ f() {}');
	});

	it('writes a side of the placed leaf at its site in the built holder alone', () => {
		const { root, fn } = placed();
		fn.name().$update((draft) => {
			draft.$trivia.with({ trailing: [comment(' t ')] });
		});
		expect([rendered(fn), root.$render()]).toEqual(['fn /* n */ f /* t */() {}', 'fn /* n */ f() {}\n']);
	});

	it("keeps a write on the read's leaf out of an earlier placement", () => {
		const { root, name, fn } = placed();
		name.$update((draft) => {
			draft.$trivia.with({ leading: [comment(' late ')] });
		});
		expect([rendered(fn), root.$render()]).toEqual(['fn /* n */ f() {}', 'fn /* late */ f() {}\n']);
	});

	it("carries the sides into a rebuild of the read's holder, and keeps a later write on the read's leaf out of it", () => {
		const { root, read, name } = placed();
		const carried = read.$with.body(rs.build.block());
		name.$update((draft) => {
			draft.$trivia.with({ leading: [comment(' late ')] });
		});
		expect([rendered(carried), rendered((root.statements()[0] as unknown as Item).$with.body(rs.build.block()))]).toEqual(['fn /* n */ f() {}', 'fn /* late */ f() {}']);
	});

	it('carries each leaf of a wide list its own sides, placed in another order', () => {
		const count = 300;
		const items = Array.from({ length: count }, (_, at) => `/* c${at} */ a${at}`);
		const root = rs.parse(`const A: [u8; ${count}] = [${items.join(', ')}];\n`);
		const elements = [...(root.statements()[0] as unknown as { value(): { elements(): Iterable<unknown> } }).value().elements()];
		const reversed = rs.build.arrayExpressionList({ elements: elements.reverse() as never });
		expect(rendered(reversed).match(/\bc\d+\b/g)).toEqual(items.map((_, at) => `c${count - 1 - at}`));
	});
});

describe("a rebuild's carried unit sides once its parsed source is gone", () => {
	it("render at the rebuild's first render in both storages; object storage's rebuild holds the source tree and refuses once it is released, and record storage's holds no tree", () => {
		// A collection can only be forced under `--expose-gc`, so the case runs
		// in a child process that reports both storages.
		const fixture = fileURLToPath(new URL('../../common/tests/fixtures/carried-sides-release.mts', import.meta.url));
		const out = execFileSync(process.execPath, ['--expose-gc', '--import', 'tsx', fixture], {
			cwd: fileURLToPath(new URL('..', import.meta.url)),
			encoding: 'utf8',
			env: { ...process.env, SITTIR_BACKEND: 'native' }
		});
		const report = JSON.parse(out.trim().split('\n').at(-1) ?? '') as Record<'object' | 'record', unknown>;
		const rendered = '{\n    /* c */ ;\n    y();\n}';
		expect(report).toEqual({
			object: { rendered, held: 1, released: "throws: render_node failed: handle N names tree N, which is not live in this language's table (never parsed on this thread, or already released)" },
			record: { rendered, held: 0, released: rendered }
		});
	}, 60_000);
});
