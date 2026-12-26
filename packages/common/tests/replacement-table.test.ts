import { readFileSync } from 'node:fs';
import type { ByteSpan } from '@sittir/types';
import { describe, expect, it } from 'vitest';
import { composeReplacements, projectRows, rowsWithin, translateSpan, type HolderSlice, type NoTable, type ReplacementRow, type ReplacementRows } from '../src/replacement-table.ts';

interface ModelRow {
	readonly lo: number;
	readonly hi: number;
	readonly text: string;
}

interface ModelPlan {
	readonly source: Buffer;
	readonly rows: readonly ModelRow[];
}

interface ByteModel {
	readonly base: (text: string) => ModelPlan;
	readonly row: (lo: number, hi: number, text: string) => ModelRow;
	/** The plan with one more row, `null` where a row can't stand there. */
	readonly change: (plan: ModelPlan, edit: ModelRow) => ModelPlan | null;
	/** The bytes of a slice, `null` where it cuts a row, a character or a line break. */
	readonly project: (plan: ModelPlan, lo?: number, hi?: number) => string | null;
}

// The oracle shares no code with the module. Importing it runs its own checks, which print one line.
const { base, row, change, project } = (await import(new URL('../../../docs/superpowers/probes/2026-12-17-textref/table.mjs', import.meta.url).href)) as ByteModel;

interface FormRow {
	readonly start: number;
	readonly length: number;
	readonly text: string;
}

type FormSlice = ByteSpan & ({ readonly bytes: string; readonly place: ByteSpan } | { readonly refused: 'crosses' | 'splits' });

const forms = JSON.parse(readFileSync(new URL('../../../rust/crates/sittir-core/src/arena/replacement-forms.json', import.meta.url), 'utf8')) as {
	readonly tables: readonly { readonly name: string; readonly text: string; readonly rows: readonly FormRow[]; readonly slices: readonly FormSlice[] }[];
	readonly refused: readonly { readonly name: string; readonly text: string; readonly rows: readonly FormRow[]; readonly why: NoTable['why'] }[];
};

const LIST = '[f(x), f(x)]';

const span = (start: number, end: number): ByteSpan => ({ start, end });
const slice = (start: number, end: number, depth = 0): HolderSlice => ({ start, end, depth });
const edit = <T>(start: number, end: number, target: T, depth = 0): ReplacementRow<T> => Object.freeze({ start, length: end - start, depth, target });
const endOf = ({ start, length }: ReplacementRow<unknown>): number => start + length;
const width = (text: string): number => Buffer.byteLength(text);
const asModel = ({ start, length, target }: ReplacementRow<string>): ModelRow => row(start, start + length, target);

function cutsOf(text: string): (offset: number) => boolean {
	const plan = base(text);
	return (offset) => project(plan, offset, offset) !== null;
}

/** Composes on inputs that throw where they are written to. */
function compose<T>(text: string, rows: ReplacementRows<T>, edits: readonly ReplacementRow<T>[]) {
	return composeReplacements(Object.freeze(rows), Object.freeze([...edits]), cutsOf(text));
}

function composed<T>(text: string, rows: ReplacementRows<T>, edits: readonly ReplacementRow<T>[]) {
	const result = compose(text, rows, edits);
	if ('why' in result) throw new Error(`no table: ${JSON.stringify(result)}`);
	return result;
}

const tableOf = <T>(text: string, ...edits: readonly ReplacementRow<T>[]): ReplacementRows<T> => composed(text, [], edits).rows;

/** What a writer makes of the holder at `held` of `text`: the bytes between the rows as they are, each row's target in its place. */
function printed(text: string, rows: ReplacementRows<string>, held: HolderSlice = slice(0, width(text))): string | undefined {
	const within = rowsWithin(rows, held);
	if (within === undefined) return undefined;
	const source = Buffer.from(text);
	const parts: Uint8Array[] = [];
	let at = held.start;
	for (const written of rows.slice(within.from, within.to)) {
		parts.push(source.subarray(at, written.start), Buffer.from(written.target));
		at = endOf(written);
	}
	return Buffer.concat([...parts, source.subarray(at, held.end)]).toString();
}

/** Whole numbers below a bound, the same ones on every run. */
function picker(seed: number): (below: number) => number {
	let state = seed;
	return (below) => {
		state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
		return Math.floor((state / 2 ** 32) * below);
	};
}

describe('one table for the slices of one owner', () => {
	const long = tableOf(LIST, edit(9, 10, 'long'));

	it('serves a list and the call inside it, and leaves the first call, another owner and the text alone', () => {
		expect(printed(LIST, long)).toBe('[f(x), f(long)]');
		expect(printed(LIST, long, slice(7, 11))).toBe('f(long)');
		expect(printed(LIST, long, slice(1, 5))).toBe('f(x)');
		expect(rowsWithin(long, slice(1, 5))).toEqual({ from: 0, to: 0 });
		expect(printed(LIST, tableOf(LIST, edit(9, 10, 'z')))).toBe('[f(x), f(z)]');
		expect(printed(LIST, long)).toBe('[f(x), f(long)]');
		expect(printed(LIST, [])).toBe(LIST);
	});

	it('moves the ends of a span apart: rows before it move both, rows inside it move its end', () => {
		expect(translateSpan(long, slice(7, 11), width)).toEqual(span(7, 14));
		expect(translateSpan(long, slice(9, 10), width)).toEqual(span(9, 13));
		expect(translateSpan(long, slice(10, 12), width)).toEqual(span(13, 15));
		expect(translateSpan(long, slice(1, 5), width)).toEqual(span(1, 5));
	});

	it('counts in the bytes of its base slice: an offset that a call alone has names another byte of its list', () => {
		// `x` is at 2 in `f(x)` alone, and at 9 in the list, whose second call starts at 7.
		const alone = edit(2, 3, 'long');
		expect(printed('f(x)', tableOf('f(x)', alone))).toBe('f(long)');
		expect(printed(LIST, tableOf(LIST, alone))).toBe('[flongx), f(x)]');
		expect(printed(LIST, tableOf(LIST, alone), slice(7, 11))).toBe('f(x)');
	});

	it('holds an insertion only as part of a neighbour: the whole is the same either way, each slice is not', () => {
		expect(compose('xy', [], [edit(1, 1, '!')])).toEqual({ why: 'empty', span: span(1, 1) });
		const trailing = tableOf('xy', edit(0, 1, 'x!'));
		const leading = tableOf('xy', edit(1, 2, '!y'));
		expect([printed('xy', trailing), printed('xy', leading)]).toEqual(['x!y', 'x!y']);
		expect([printed('xy', trailing, slice(0, 1)), printed('xy', leading, slice(0, 1))]).toEqual(['x!', 'x']);
		expect([printed('xy', trailing, slice(1, 2)), printed('xy', leading, slice(1, 2))]).toEqual(['y', '!y']);
	});
});

describe('edits composed over the rows of a table', () => {
	it('replace the outer target where an inserted subtree is edited again, and take in the rows a larger edit covers', () => {
		const inserted = tableOf(LIST, edit(3, 4, 'g(t)'));
		expect(printed(LIST, inserted)).toBe('[f(g(t)), f(x)]');
		const again = composed(LIST, composed(LIST, inserted, [edit(9, 10, '東')]).rows, [edit(3, 4, 'g(u)')]);
		expect([printed(LIST, again.rows), again.displaced]).toEqual(['[f(g(u)), f(東)]', ['g(t)']]);
		const larger = composed(LIST, again.rows, [edit(1, 5, 'z')]);
		expect([printed(LIST, larger.rows), larger.displaced]).toEqual(['[z, f(東)]', ['g(u)']]);
		expect(rowsWithin(larger.rows, slice(2, 5))).toBeUndefined();
		expect(rowsWithin(larger.rows, slice(0, 4))).toBeUndefined();
		expect(compose(LIST, larger.rows, [edit(3, 6, 'w')])).toEqual({ why: 'crosses-row', span: span(1, 6) });
	});

	it('keep the offsets of the first text from `[x,y]` through `[f(a),y]` to `[f(b),z]`, and answer the target they displace', () => {
		const first = composed('[x,y]', [], [edit(1, 2, 'f(a)')]);
		expect([printed('[x,y]', first.rows), first.displaced]).toEqual(['[f(a),y]', []]);
		const second = composed('[x,y]', first.rows, [edit(1, 2, 'f(b)'), edit(3, 4, 'z')]);
		expect(second).toEqual({ rows: [edit(1, 2, 'f(b)'), edit(3, 4, 'z')], displaced: ['f(a)'] });
		expect(printed('[x,y]', second.rows)).toBe('[f(b),z]');
		expect(printed('[x,y]', first.rows)).toBe('[f(a),y]');
	});

	it('drop one that lies inside another, whose target holds it already, and answer the target no row names', () => {
		const { rows, displaced } = composed(LIST, tableOf(LIST, edit(9, 10, 'row')), [edit(9, 10, 'inner'), edit(3, 4, 'beside'), edit(7, 11, 'outer')]);
		expect(rows).toEqual([edit(3, 4, 'beside'), edit(7, 11, 'outer')]);
		expect([...displaced].sort()).toEqual(['inner', 'row']);
	});

	it('leave every row they do not touch, on both sides of them, and ask for nothing but their own bounds', () => {
		const rows = tableOf(LIST, edit(1, 2, 'g'), edit(3, 4, 'a'), edit(9, 10, 'b'));
		expect(composed(LIST, rows, [edit(7, 8, 'h')])).toEqual({ rows: [rows[0], rows[1], edit(7, 8, 'h'), rows[2]], displaced: [] });
		expect(composed(LIST, rows, [])).toEqual({ rows, displaced: [] });
		const asked: number[] = [];
		composeReplacements(rows, [edit(7, 8, 'h')], (offset) => asked.push(offset) > 0);
		expect(asked).toEqual([7, 8]);
	});
});

describe('edits of two nodes with the same bounds', () => {
	// The statement `f(x)` and the call it holds. The bounds don't tell them apart, the depth does.
	const [STATEMENT, CALL, ARGUMENT] = [1, 2, 4];
	const text = 'f(x)';
	const commented = edit(0, 4, '# n\nf(x)', STATEMENT);

	it.each([
		['the same node', CALL],
		['a node inside it', STATEMENT]
	])('replace the row of %s', (_name, depth) => {
		const next = edit(0, 4, 'next', depth);
		expect(composed(text, tableOf(text, edit(0, 4, 'g(x)', CALL)), [next])).toEqual({ rows: [next], displaced: ['g(x)'] });
	});

	it.each([
		['with its bounds', edit(0, 4, 'g(x)', CALL)],
		['with fewer bytes', edit(2, 3, 'y', ARGUMENT)]
	])('are refused inside a row, %s, and learn which node a wider edit has to replace', (_name, inner) => {
		const rows = tableOf(text, commented);
		expect(compose(text, rows, [inner])).toEqual({ why: 'crosses-row', span: span(0, 4), depth: STATEMENT });
		const wider = edit(0, 4, '# n\nnext', STATEMENT);
		expect(composed(text, rows, [wider])).toEqual({ rows: [wider], displaced: ['# n\nf(x)'] });
	});

	it.each([
		['the outer one first', (outer: ReplacementRow<string>, inner: ReplacementRow<string>) => [outer, inner]],
		['the inner one first', (outer: ReplacementRow<string>, inner: ReplacementRow<string>) => [inner, outer]]
	])('drop the inner one where both come in one batch, %s', (_name, batch) => {
		expect(composed(text, [], batch(commented, edit(0, 4, 'g(x)', CALL)))).toEqual({ rows: [commented], displaced: ['g(x)'] });
	});

	it('leave a node inside the one a row stands for no place in the table, and no copy a row of it', () => {
		const rows = tableOf(text, commented);
		const ask = (depth: number): readonly unknown[] => [printed(text, rows, slice(0, 4, depth)), translateSpan(rows, slice(0, 4, depth), width), projectRows(rows, slice(0, 4, depth), (target) => target)?.length];
		expect([ask(0), ask(CALL)]).toEqual([['# n\nf(x)', span(0, 8), 1], [undefined, undefined, undefined]]);
	});

	it('are told apart by their depth in a copy, which counts it from the copied node', () => {
		// The function, its block, the statement and the call lie at 1 to 4, and at 0 to 3 in a copy of the function.
		const source = 'def g():\n    f(x)\n';
		const [copied, statement, call] = [slice(0, 17, 1), edit(13, 17, '# n\n    f(x)', 3), edit(13, 17, 'h(x)', 4)];
		const rows = projectRows(tableOf(source, statement), copied, (target) => target)!;
		expect(rows).toEqual([{ ...statement, depth: 2 }]);
		expect(compose(source, rows, [{ ...call, depth: 3 }])).toEqual({ why: 'crosses-row', span: span(13, 17), depth: 2 });
		expect(composed(source, rows, [{ ...statement, depth: 2, target: 'pass' }]).displaced).toEqual([statement.target]);
	});

	it('are each found and copied as the tree has them, over random trees of nodes with the same bounds', () => {
		interface Node extends HolderSlice {
			readonly under: readonly Node[];
			own?: string;
		}
		const pick = picker(4);
		const seen = { 'below an edit': 0, printed: 0, copied: 0, refused: 0 };
		const grown = (start: number, end: number, depth: number): Node => {
			const shape = depth > 6 ? 3 : pick(4);
			const middle = start + pick(end - start + 1);
			const parts = shape === 0 ? [[start, end]] : shape < 3 ? [[start, middle], [middle, end]].filter(([from, to]) => from! < to!) : [];
			return { start, end, depth, under: parts.map(([from, to]) => grown(from!, to!, depth + 1)) };
		};
		const all = (node: Node): readonly Node[] => [node, ...node.under.flatMap(all)];
		const written = (source: string, node: Node): string => node.own ?? (node.under.length === 0 ? source.slice(node.start, node.end) : node.under.map((under) => written(source, under)).join(''));
		for (let round = 0; round < 3000; round++) {
			const source = Array.from({ length: 2 + pick(8) }, (_, n) => 'abcdefghij'[n]!).join('');
			const root = grown(0, source.length, 0);
			const edited = all(root).filter(() => pick(5) === 0);
			let rows: ReplacementRows<string> = [];
			for (const node of edited) {
				const next = compose(source, rows, [{ start: node.start, length: node.end - node.start, depth: node.depth, target: `<${node.depth}>` }]);
				if ('why' in next) continue;
				for (const below of all(node)) delete below.own;
				node.own = `<${node.depth}>`;
				rows = next.rows;
			}
			const isBelow = (node: Node): boolean => all(root).some((above) => above.own !== undefined && above !== node && all(above).includes(node));
			for (const node of all(root)) {
				const expected = isBelow(node) ? undefined : written(source, node);
				expect(printed(source, rows, node)).toBe(expected);
				seen[expected === undefined ? 'below an edit' : 'printed']++;
				const copy = projectRows(rows, node, (target) => target);
				expect(copy === undefined).toBe(expected === undefined);
				if (copy === undefined) continue;
				const inside = all(node)[pick(all(node).length)]!;
				const next = compose(source, copy, [{ start: inside.start, length: inside.end - inside.start, depth: inside.depth - node.depth, target: '<new>' }]);
				expect('why' in next).toBe(isBelow(inside));
				seen['why' in next ? 'refused' : 'copied']++;
				if ('why' in next) continue;
				const [was, inner] = [inside.own, all(inside).filter((below) => below !== inside && below.own !== undefined)];
				const lost = inner.map((below) => below.own);
				for (const below of inner) delete below.own;
				inside.own = '<new>';
				expect(printed(source, next.rows, { ...node, depth: 0 })).toBe(written(source, node));
				if (was === undefined) delete inside.own;
				else inside.own = was;
				for (const [n, below] of inner.entries()) below.own = lost[n]!;
			}
		}
		for (const [what, count] of Object.entries(seen)) expect(count, what).toBeGreaterThan(200);
	});
});

describe('edits that no table holds', () => {
	it.each<readonly [name: string, text: string, edits: readonly ReplacementRow<string>[], refusal: NoTable]>([
		['an insertion', '東京', [edit(3, 3, '!')], { why: 'empty', span: span(3, 3) }],
		['an edit that ends before it starts', 'abcd', [edit(3, 1, 'e')], { why: 'empty', span: span(3, 3) }],
		['an edit that starts inside a character', '東京', [edit(1, 3, 'e')], { why: 'splits', span: span(1, 3) }],
		['an edit that ends inside a character', '東京', [edit(0, 4, 'e')], { why: 'splits', span: span(0, 4) }],
		['an edit that ends inside a line break', 'x\r\ny', [edit(1, 2, '')], { why: 'splits', span: span(1, 2) }],
		['an edit that starts inside a line break', 'x\r\ny', [edit(2, 4, '')], { why: 'splits', span: span(2, 4) }],
		['an edit past the text', 'xy', [edit(1, 3, 'z')], { why: 'splits', span: span(1, 3) }],
		['an insertion inside a larger edit', 'abcd', [edit(0, 4, 'P'), edit(2, 2, '!')], { why: 'empty', span: span(2, 2) }],
		['two that overlap', 'abcdef', [edit(2, 5, 'P'), edit(0, 3, 'Q')], { why: 'crosses-edit', span: span(0, 5) }],
		['two for one place', 'abcdef', [edit(2, 3, 'P'), edit(2, 3, 'Q')], { why: 'same-place', span: span(2, 3) }]
	])('are refused: %s', (_name, text, edits, refusal) => {
		expect(compose(text, [], edits)).toEqual(refusal);
	});

	it.each<readonly [name: string, start: number, end: number, needed: ByteSpan, depth: number | undefined]>([
		['the start of a row', 0, 2, span(0, 4), undefined],
		['the end of a row', 3, 5, span(1, 5), undefined],
		['the middle of a row', 2, 3, span(1, 4), 0],
		['a row from its own start', 1, 2, span(1, 4), 0],
		['a row at each end', 3, 7, span(1, 9), undefined],
		['a row after one it covers', 0, 7, span(0, 9), undefined]
	])('are refused where they cover only %s, and learn what a wider edit has to cover', (_name, start, end, needed, depth) => {
		const text = 'abcdefghij';
		const rows = tableOf(text, edit(1, 4, 'P'), edit(6, 9, 'Q'));
		expect(compose(text, rows, [edit(start, end, 'R')])).toEqual({ why: 'crosses-row', span: needed, depth });
		expect(composed(text, rows, [edit(needed.start, needed.end, 'R')]).rows).toContainEqual(edit(needed.start, needed.end, 'R'));
	});
});

describe('the rows a copy keeps', () => {
	const rows = tableOf(LIST, edit(3, 4, 'a'), edit(7, 8, 'g'), edit(9, 10, 'b'));

	it('are those of its own slice, at the offsets they have, each with a target made for the copy', () => {
		const asked: string[] = [];
		const copy = (target: string): { readonly of: string } => {
			asked.push(target);
			return { of: target };
		};
		expect(projectRows(rows, slice(7, 11), copy)).toEqual([edit(7, 8, { of: 'g' }), edit(9, 10, { of: 'b' })]);
		expect(projectRows(rows, slice(5, 7), copy)).toEqual([]);
		expect(asked).toEqual(['g', 'b']);
		expect(rows.map(({ target }) => target)).toEqual(['a', 'g', 'b']);
	});

	it('are none where its slice cuts a row, which is known before a target is copied, or where a target has no copy', () => {
		const asked: string[] = [];
		const wide = tableOf(LIST, edit(3, 4, 'a'), edit(7, 11, 'z'));
		const copied = projectRows(wide, slice(3, 9), (target) => {
			asked.push(target);
			return target;
		});
		expect([copied, asked]).toEqual([undefined, []]);
		expect(projectRows(rows, slice(0, 12), (target) => (target === 'g' ? undefined : target))).toBeUndefined();
	});
});

describe('the byte model', () => {
	it('agrees on all 1,884 histories of three leaves, with an edit at a time and with one batch', () => {
		const leaves = ['東', 'x', 'café'];
		const spellings = ['y', 'γγ', '/* note */ 東京', ''];
		const line = (leaf: string): string => `  f(${leaf}),\r\n`;
		const list = (held: readonly string[]): string => `[\r\n${held.map(line).join('')}]`;
		const text = list(leaves);
		const lineStarts = leaves.map((_, n) => 3 + width(leaves.slice(0, n).map(line).join('')));
		let histories = 0;

		const follow = (plan: ModelPlan, rows: ReplacementRows<string>, held: readonly string[], history: readonly ReplacementRow<string>[]): void => {
			const output = Buffer.from(printed(text, rows)!);
			expect(output.toString()).toBe(list(held));
			expect(rows.map(asModel)).toEqual(plan.rows);
			for (const [n, start] of lineStarts.entries()) {
				const own = slice(start, start + width(line(leaves[n]!)));
				const place = translateSpan(rows, own, width)!;
				expect(printed(text, rows, own)).toBe(line(held[n]!));
				expect(output.subarray(place.start, place.end).toString()).toBe(line(held[n]!));
			}

			const lastOfEach = history.filter(({ start }, n) => !history.slice(n + 1).some((later) => later.start === start));
			expect(tableOf(text, ...lastOfEach)).toEqual(rows);
			if (lastOfEach.length < history.length) expect(compose(text, [], history)).toMatchObject({ why: 'same-place' });

			if (history.length === 3) return;
			for (const [n, start] of lineStarts.entries()) {
				for (const spelling of spellings) {
					histories++;
					const next = edit(start + 4, start + 4 + width(leaves[n]!), spelling);
					const after = composed(text, rows, [next]);
					expect(after.displaced).toEqual(rows.filter((held) => held.start === next.start).map(({ target }) => target));
					follow(change(plan, asModel(next))!, after.rows, held.with(n, spelling), [...history, next]);
				}
			}
		};

		follow(base(text), [], leaves, []);
		expect(histories).toBe(1884);
	});

	it('agrees on random batches, slices and translated spans, and each refusal gives a reason that holds', () => {
		// An object, so that each target can be followed by its identity. The rows are compared by its text.
		interface Target {
			readonly text: string;
		}
		type Edits = readonly ReplacementRow<Target>[];
		const alphabet = ['x', 'y', '東', 'é', '😀', '\r\n', '\n', '\r', ' ', '('];
		const spellings = ['', 'a', 'γγ', 'long'];
		const pick = picker(20261224);
		const seen: Record<NoTable['why'] | 'over rows' | 'nested' | 'displaced' | 'printed' | 'inside' | 'cut', number> = {
			'over rows': 0, nested: 0, displaced: 0, printed: 0, inside: 0, cut: 0, empty: 0, splits: 0, 'crosses-row': 0, 'crosses-edit': 0, 'same-place': 0
		};
		// `expect` alone would take most of the time: it is only called to report a difference.
		const agree = (got: unknown, wanted: unknown, facts: object): void => {
			if (got !== wanted) expect(got, JSON.stringify(facts)).toBe(wanted);
		};

		const spelled = (rows: Edits): ReplacementRows<string> => rows.map(({ start, length, depth, target }) => ({ start, length, depth, target: target.text }));
		const covers = (outer: ReplacementRow<unknown>, inner: ReplacementRow<unknown>): boolean => outer.start <= inner.start && endOf(inner) <= endOf(outer);
		const meet = (one: ReplacementRow<unknown>, other: ReplacementRow<unknown>): boolean => one.start < endOf(other) && other.start < endOf(one);
		const isAt = (one: ReplacementRow<unknown>, { start, end }: ByteSpan): boolean => one.start === start && endOf(one) === end;
		const outermost = (edits: Edits): Edits => edits.filter((one) => !edits.some((other) => other.length > one.length && covers(other, one)));
		const pairs = (edits: Edits): readonly (readonly [ReplacementRow<Target>, ReplacementRow<Target>])[] => edits.flatMap((one, n) => edits.slice(n + 1).map((other) => [one, other] as const));

		/** One change after another: every edit has to stand alone, and the outermost ones apart from each other. */
		const folded = (plan: ModelPlan, text: string, edits: Edits): ModelPlan | null => {
			const outer = outermost(edits);
			if (spelled(edits).some((one) => change(base(text), asModel(one)) === null) || pairs(outer).some(([one, other]) => meet(one, other))) return null;
			return spelled(outer).reduce<ModelPlan | null>((held, one) => held && change(held, asModel(one)), plan);
		};

		/** The smallest interval around an edit that cuts no row. */
		const widened = (plan: ModelPlan, offsets: readonly number[], one: ReplacementRow<unknown>): ByteSpan =>
			offsets
				.filter((start) => start <= one.start)
				.flatMap((start) => offsets.filter((end) => end >= endOf(one)).map((end) => span(start, end)))
				.filter(({ start, end }) => change(plan, row(start, end, '')) !== null)
				.reduce((least, other) => (other.end - other.start < least.end - least.start ? other : least));

		const holds = ({ why, span: at }: NoTable, plan: ModelPlan, offsets: readonly number[], edits: Edits): boolean => {
			const outer = outermost(edits);
			switch (why) {
				case 'empty':
					return edits.some((one) => one.length === 0 && isAt(one, at));
				case 'splits':
					return edits.some((one) => isAt(one, at) && !(offsets.includes(at.start) && offsets.includes(at.end)));
				case 'same-place':
					return outer.filter((one) => isAt(one, at)).length > 1;
				case 'crosses-edit':
					return pairs(outer).some(([one, other]) => meet(one, other) && !covers(one, other) && at.start === Math.min(one.start, other.start) && at.end === Math.max(endOf(one), endOf(other)));
				case 'crosses-row':
					return outer.some((one) => {
						const { start, end } = widened(plan, offsets, one);
						return !isAt(one, at) && start === at.start && end === at.end;
					});
			}
		};

		for (let round = 0; round < 4000; round++) {
			const text = Array.from({ length: 1 + pick(14) }, () => alphabet[pick(alphabet.length)]!).join('');
			const anywhere = (): ByteSpan => {
				const start = pick(width(text) + 1);
				return span(start, Math.min(start + pick(4), width(text)));
			};
			const offsets = Array.from({ length: width(text) + 1 }, (_, offset) => offset).filter(cutsOf(text));
			const between = (cuts: readonly number[], longest = cuts.length): HolderSlice => {
				const from = pick(cuts.length);
				return slice(cuts[from]!, cuts[from + pick(Math.min(longest, cuts.length - from))]!);
			};
			let plan = base(text);
			let rows: Edits = [];
			for (let batch = 0; batch < 4; batch++) {
				const edits = Array.from({ length: pick(5) }, () => {
					const { start, end } = pick(12) === 0 ? anywhere() : between(offsets, 4);
					return edit(start, end, { text: spellings[pick(spellings.length)]! });
				}).filter(({ length }) => length > 0 || pick(12) === 0);
				const facts = { text, rows, edits };
				const wanted = folded(plan, text, edits);
				const result = compose(text, rows, edits);
				if ('why' in result) {
					seen[result.why]++;
					agree(wanted, null, { ...facts, result });
					agree(holds(result, plan, offsets, edits), true, { ...facts, result });
					continue;
				}

				agree(JSON.stringify(spelled(result.rows).map(asModel)), JSON.stringify(wanted?.rows), facts);
				const given = [...rows, ...edits].map(({ target }) => target);
				const answered = [...result.rows.map(({ target }) => target), ...result.displaced];
				agree(answered.length === given.length && given.every((target) => answered.includes(target)), true, { ...facts, 'each target once, in a row or displaced': result });
				if (edits.length > 0 && rows.length > 0) seen['over rows']++;
				if (outermost(edits).length < edits.length) seen.nested++;
				seen.displaced += result.displaced.length;
				plan = wanted!;
				rows = result.rows;

				const strings = spelled(rows);
				const output = Buffer.from(printed(text, strings)!);
				for (let slices = 0; slices < 4; slices++) {
					const held = between(offsets);
					const bytes = project(plan, held.start, held.end) ?? undefined;
					const place = translateSpan(strings, held, width);
					agree(printed(text, strings, held), bytes, { ...facts, held });
					agree(place && output.subarray(place.start, place.end).toString(), bytes, { ...facts, held, place });
					seen[bytes === undefined ? 'cut' : 'printed']++;
					if (bytes === undefined) continue;

					// A slice printed alone starts its own output: only the rows inside it move what it holds.
					const { from, to } = rowsWithin(strings, held)!;
					const inner = between(offsets.filter((offset) => offset >= held.start && offset <= held.end));
					const alone = translateSpan(strings.slice(from, to), inner, width);
					agree(alone && Buffer.from(bytes).subarray(alone.start - held.start, alone.end - held.start).toString(), project(plan, inner.start, inner.end) ?? undefined, { ...facts, held, inner, alone });
					if (alone !== undefined) seen.inside++;
				}
			}
		}
		for (const [what, count] of Object.entries(seen)) expect(count, `${what} of ${JSON.stringify(seen)}`).toBeGreaterThan(200);
	});
});

describe('a table of 6,400 rows', () => {
	const COUNT = 6400;
	let reads = 0;
	/** A row that counts how often its start is read. */
	const counted = (n: number, target: string): ReplacementRow<string> =>
		Object.freeze({
			get start(): number {
				reads++;
				return n * 2;
			},
			length: 1,
			depth: 0,
			target
		});

	it('takes 6,400 edits in any order in one merge, and neither input is written to', () => {
		const order = Array.from({ length: COUNT }, (_, n) => (n * 2477) % COUNT);
		const rows = Object.freeze(order.map((_, n) => counted(n, `was ${n}`)));
		const edits = Object.freeze(order.map((n) => counted(n, `is ${n}`)));
		reads = 0;
		const result = composeReplacements(rows, edits, () => true);
		// A sort and one merge. A table for each edit would read a start 20 million times.
		expect(reads).toBeLessThan(COUNT * 50);
		if ('why' in result) throw new Error(result.why);
		expect(result.rows.map(({ start, length, target }) => ({ start, length, target }))).toEqual(order.map((_, n) => ({ start: n * 2, length: 1, target: `is ${n}` })));
		expect(result.displaced).toEqual(order.map((_, n) => `was ${n}`));
		expect(rows.map(({ target }) => target)).toEqual(order.map((_, n) => `was ${n}`));
		expect(edits.map(({ target }) => target)).toEqual(order.map((n) => `is ${n}`));
	});

	it('finds the rows of a slice as a scan of all of them does, and reads only a few', () => {
		const pick = picker(6400);
		for (const count of [0, 1, 8, COUNT]) {
			const rows = Array.from({ length: count }, (_, n) => edit(n * 16 + 4, n * 16 + 5 + (n % 6), n));
			for (let slices = 0; slices < 400; slices++) {
				const start = pick(count * 16 + 16);
				const own = slice(start, start + pick(slices % 2 === 0 ? 24 : 160));
				const met = rows.filter((held) => endOf(held) > own.start && held.start < own.end);
				const cut = met.some((held) => held.start < own.start || endOf(held) > own.end);
				const within = rowsWithin(rows, own);
				expect(within && rows.slice(within.from, within.to), `${count} rows, ${own.start} to ${own.end}`).toEqual(cut ? undefined : met);
			}
		}
		const rows = Array.from({ length: COUNT }, (_, n) => counted(n, ''));
		reads = 0;
		expect(rowsWithin(rows, slice(9000, 9006))).toEqual({ from: 4500, to: 4503 });
		expect(reads).toBeLessThan(24);
	});
});

describe('a target', () => {
	it('may be any value, a falsy one too: object storage keeps values where the arena keeps addresses', () => {
		// Whatever is asked of it, it throws: only its identity can be used.
		const opaque = (): object =>
			new Proxy(
				{},
				new Proxy(
					{},
					{
						get: (_, asked) => {
							throw new Error(`a target was asked: ${String(asked)}`);
						}
					}
				)
			);
		type Stored = object | string | null;
		const [record, later] = [opaque(), opaque()];
		const isSame = (held: readonly Stored[], wanted: readonly Stored[]): boolean => held.length === wanted.length && held.every((target, n) => target === wanted[n]);
		const rows = tableOf<Stored>('abcdef', edit(1, 2, record), edit(3, 4, ''), edit(4, 5, null));
		const next = composed<Stored>('abcdef', rows, [edit(1, 2, later)]);
		const targetsOf = (held: ReplacementRows<Stored>): readonly Stored[] => held.map(({ target }) => target);
		expect(isSame(next.displaced, [record])).toBe(true);
		expect(isSame(targetsOf(next.rows), [later, '', null])).toBe(true);
		expect(isSame(targetsOf(projectRows(next.rows, slice(1, 6), (target) => target)!), [later, '', null])).toBe(true);
		expect(translateSpan(next.rows, slice(0, 6), (target) => (target === later ? 3 : 0))).toEqual(span(0, 6));
	});
});

describe('the forms that the arena reads too', () => {
	const rowsOf = (rows: readonly FormRow[]): ReplacementRows<string> => rows.map(({ start, length, text }) => edit(start, start + length, text));

	it.each(forms.tables.map((form) => [form.name, form] as const))('%s', (_name, { text, rows: drawn, slices }) => {
		const rows = tableOf(text, ...rowsOf(drawn));
		expect(rows).toEqual(rowsOf(drawn));
		for (const form of slices) {
			const held = slice(form.start, form.end);
			const name = `${held.start} to ${held.end}`;
			const splits = 'refused' in form && form.refused === 'splits';
			expect(cutsOf(text)(held.start) && cutsOf(text)(held.end), name).toBe(!splits);
			if (splits) continue;
			const wanted = 'refused' in form ? [undefined, undefined] : [form.bytes, form.place];
			expect([printed(text, rows, held), translateSpan(rows, held, width)], name).toEqual(wanted);
		}
	});

	it.each(forms.refused.map((form) => [form.name, form] as const))('refused: %s', (_name, { text, rows, why }) => {
		expect(compose(text, [], rowsOf(rows))).toMatchObject({ why });
	});
});
