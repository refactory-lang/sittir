import { afterAll, beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest';
import { createEngine } from '@sittir/common';
import { cellFormatOf, wordOf } from '@sittir/common/engine';
import { Delimiter } from '@sittir/common/utils';
import { Arena, publication } from '../../common/src/built-arena.ts';
import { arenaRefOf } from '../../common/src/built-ref.ts';
import { decodeSideRows } from '../../common/src/record-cell.ts';
import { snapshotOf } from '../../common/src/snapshot.ts';
import { getActiveBackend } from '../src/backend.ts';
import rust from '../src/index.ts';
import { recordWordsOf, writtenChunksOf } from '../../common/src/built-arena.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Callback = (draft: any, build: any) => unknown;

const backend = getActiveBackend();
if (backend.name !== 'native') throw new Error(`native backend unavailable: ${backend.reason}`);
const format = cellFormatOf(backend.native)!;

const opened = async (verifyStructure?: 'runtime'): Promise<any> => createEngine(rust, { nodeStorage: 'arena', verifyStructure });
const update = (node: unknown, callback: Callback): void => (node as any).$update(callback);
const edited = (node: unknown, callback: Callback): any => (node as any).$withEdits(callback);
const arenaOf = (node: object) => arenaRefOf(node)!.arena;
const addressOf = (node: object): number => arenaRefOf(node)!.at!;
const runOf = (node: any): number => {
	const { arena, at } = arenaRefOf(node)!;
	const [word] = arena.placesOf(node.$type).find((place): place is readonly [number, boolean, string] => typeof place[0] === 'number' && place[1] === true)!;
	return recordWordsOf(arena).words(at!, word + 1)[wordOf(at!, format) + word]! >>> 2;
};
const censusOf = (node: object) => arenaOf(node).census();
const EMPTY = { entries: 0, counts: 0, textRefs: 0, poolEntries: 0, holds: 0 };

interface Fn {
	readonly id: string;
	readonly name: string;
	readonly calls: readonly string[];
}

const named = (name: string, calls: readonly string[] = []): Fn => ({ id: name, name, calls });
const renamed = (fn: Fn, name: string): Fn => ({ ...fn, name });
const callOf = (b: any, callee: string): any => b.expressionStatement.terminated(b.callExpression({ function: b.identifier(callee), arguments: b.arguments() }));
const fnOf = (b: any, { name, calls }: Fn): any => b.functionItem({ name: b.identifier(name), parameters: [], body: b.block({ statements: calls.map((callee) => callOf(b, callee)) }) });
const fileOf = (b: any, fns: readonly Fn[]): any => b.sourceFile({ statements: fns.map((fn) => fnOf(b, fn)) });
const nameOf = (fn: any): string => fn.name().$text();
const START: readonly Fn[] = ['f3', 'f0', 'f7', 'f1', 'f9', 'f4', 'f2', 'f8', 'f5', 'f6'].map((name, n) => named(name, n % 3 === 0 ? [`${name}a`, `${name}b`] : []));
const PUSHED = named('p0');
const pushed: Callback = (draft, build) => void draft.statements.push(fnOf(build, PUSHED));

function numbers(seed: number): (below: number) => number {
	let state = seed;
	return (below) => {
		state = (Math.imul(state, 1103515245) + 12345) >>> 0;
		return Math.floor((state / 2 ** 32) * below);
	};
}

type Origin = 'built' | 'parsed';

const publishesParsed = (origin: Origin): void => {
	beforeAll(() => void (publication.on = origin === 'parsed'));
	afterAll(() => void (publication.on = false));
};

const unpublished = (rs: any, root: any): string => {
	const published = publication.on;
	publication.on = false;
	try {
		return String(rs.render(root));
	} finally {
		publication.on = published;
	}
};

function parsedFile(rs: any, make: (b: any) => any): any {
	const built = make(rs.build);
	const text = String(rs.render(built));
	rs.release(built);
	return rs.parse(text);
}

interface Setup {
	readonly fns: readonly Fn[];
	readonly read: (b: any) => any;
	readonly prime: Callback;
	readonly primed: readonly Fn[];
}

const LIST: Setup = { fns: START, read: (b) => fileOf(b, START), prime: pushed, primed: [...START, PUSHED] };

function grown(rs: any, origin: Origin, setup: Setup = LIST): { readonly root: any; readonly fns: readonly Fn[] } {
	if (origin === 'built') return { root: fileOf(rs.build, setup.fns), fns: setup.fns };
	const root = parsedFile(rs, setup.read);
	update(root, setup.prime);
	return { root, fns: setup.primed };
}

class Twin {
	readonly #rs: any;
	readonly #setup: Setup;
	readonly #edits: Callback[];
	#root: any;

	constructor(rs: any, setup: Setup = LIST) {
		this.#rs = rs;
		this.#setup = setup;
		this.#edits = [];
	}

	edit(callback: Callback): any {
		if (this.#root !== undefined) this.#rs.release(this.#root);
		this.#edits.push(callback);
		this.#root = parsedFile(this.#rs, this.#setup.read);
		update(this.#root, this.#setup.prime);
		update(this.#root, (draft, build) => {
			for (const edit of this.#edits) edit(draft, build);
		});
		return this.#root;
	}
}

interface Wanted {
	readonly text: string;
	readonly census: unknown;
	readonly snapshot: unknown;
}

const comparable = (origin: Origin, root: object, copies = false): unknown => {
	const { entries, counts, textRefs, poolEntries, holds } = censusOf(root);
	if (origin === 'parsed') return { entries, counts };
	return copies ? { entries, counts, poolEntries, holds } : { entries, counts, textRefs, poolEntries, holds };
};

async function made(origin: Origin, edit: Callback, fresh: (b: any) => any, setup: Setup = LIST, copies = false): Promise<Wanted> {
	using rs = await opened();
	const root = origin === 'built' ? fresh(rs.build) : new Twin(rs, setup).edit(edit);
	return { text: String(rs.render(root)), census: comparable(origin, root, copies), snapshot: origin === 'built' ? snapshotOf(root) : undefined };
}

function released(rs: any, root: any): unknown {
	const arena = arenaOf(root);
	rs.release(root);
	return arena.census();
}

const STEPS: readonly (readonly [title: string, edit: Callback, expected: (was: readonly Fn[]) => readonly Fn[]])[] = [
	['grows at its end', (draft, b) => void draft.statements.push(fnOf(b, named('g0')), fnOf(b, named('g1', ['k']))), (was) => [...was, named('g0'), named('g1', ['k'])]],
	['grows in its middle', (draft, b) => void draft.statements.splice(2, 0, fnOf(b, named('g0'))), (was) => was.toSpliced(2, 0, named('g0'))],
	['shrinks', (draft) => void draft.statements.splice(1, 3), (was) => was.toSpliced(1, 3)],
	['is reversed', (draft) => void draft.statements.reverse(), (was) => was.toReversed()],
	['is sorted', (draft) => void draft.statements.sort((p: any, q: any) => (p.name.text < q.name.text ? -1 : 1)), (was) => was.toSorted((p, q) => (p.name < q.name ? -1 : 1))],
	[
		'changes half its items',
		(draft, b) => {
			for (let n = 0; n < draft.statements.length; n += 2) draft.statements[n] = fnOf(b, named(`h${n}`));
		},
		(was) => was.map((fn, n) => (n % 2 === 0 ? named(`h${n}`) : fn))
	],
	['renames an item it keeps at its place', (draft) => void (draft.statements[3].name = 'r3'), (was) => was.with(3, renamed(was[3]!, 'r3'))],
	[
		'moves its last item to its front, renamed',
		(draft) => {
			const last = draft.statements.pop();
			last.name = 'r9';
			draft.statements.unshift(last);
		},
		(was) => [renamed(was.at(-1)!, 'r9'), ...was.slice(0, -1)]
	]
];

describe.each(['built', 'parsed'] as const)('an $update of a list in arena storage, on a tree %s', (origin) => {
	publishesParsed(origin);

	it.each(STEPS)('that %s keeps the address of each item that stays, and its run while its length does', async (_, edit, expected) => {
		using rs = await opened();
		const { root, fns: start } = grown(rs, origin);
		const kept = new Map<string, number>(root.statements().map((fn: any, n: number) => [start[n]!.id, addressOf(fn)]));
		const [run, at] = [runOf(root), addressOf(root)];
		update(root, edit);
		const fns = expected(start);
		const items = root.statements();
		expect(items.map(nameOf)).toEqual(fns.map(({ name }) => name));
		expect([addressOf(root), runOf(root) === run]).toEqual([at, fns.length === start.length]);
		const stays = fns.flatMap(({ id }, n) => (kept.has(id) ? [[id, n] as const] : []));
		expect(stays.map(([id, n]) => [id, addressOf(items[n])])).toEqual(stays.map(([id]) => [id, kept.get(id)]));
		const wanted = await made(origin, edit, (b) => fileOf(b, fns));
		expect(String(rs.render(root))).toBe(wanted.text);
		expect(comparable(origin, root)).toEqual(wanted.census);
		if (origin === 'built') expect(snapshotOf(root)).toEqual(wanted.snapshot);
		expect(released(rs, root)).toEqual(EMPTY);
	});

	it('leaves the census of the same tree made afresh after every step of a random walk of edits', async () => {
		using rs = await opened();
		using fresh = await opened();
		const random = numbers(origin === 'built' ? 11 : 12);
		const { root, fns: start } = grown(rs, origin);
		const twin = origin === 'parsed' ? new Twin(fresh) : undefined;
		const addresses = new Map<string, number>(root.statements().map((fn: any, n: number) => [start[n]!.id, addressOf(fn)]));
		let fns = start;
		let count = 0;
		for (let step = 0; step < 40; step++) {
			const length = fns.length;
			const [at, other, cut] = [random(length), random(length), length > 3 ? 1 + random(2) : 0];
			const add = named(`n${count++}`, random(2) === 0 ? [] : [`c${count}`]);
			const pick = random(10);
			const edits: readonly (readonly [Callback, (was: readonly Fn[]) => readonly Fn[]])[] = [
				[(draft, b) => void draft.statements.push(fnOf(b, add)), (was) => [...was, add]],
				[(draft, b) => void draft.statements.splice(at, 0, fnOf(b, add)), (was) => was.toSpliced(at, 0, add)],
				[(draft) => void draft.statements.splice(at, cut), (was) => was.toSpliced(at, cut)],
				[(draft) => void draft.statements.reverse(), (was) => was.toReversed()],
				[(draft) => void draft.statements.sort((p: any, q: any) => (p.name.text < q.name.text ? -1 : 1)), (was) => was.toSorted((p, q) => (p.name < q.name ? -1 : 1))],
				[(draft, b) => void (draft.statements[at] = fnOf(b, add)), (was) => was.with(at, add)],
				[(draft) => void draft.statements.splice(other, 0, ...draft.statements.splice(at, 1)), (was) => was.toSpliced(at, 1).toSpliced(other, 0, was[at]!)],
				[
					(draft) => {
						const [one, two] = [draft.statements[at], draft.statements[other]];
						draft.statements[at] = two;
						draft.statements[other] = one;
					},
					(was) => was.with(at, was[other]!).with(other, was[at]!)
				],
				[(draft, b) => void draft.statements[at].body.statements.push(callOf(b, `q${step}`)), (was) => was.with(at, { ...was[at]!, calls: [...was[at]!.calls, `q${step}`] })],
				[(draft) => void (draft.statements[at].name = `r${step}`), (was) => was.with(at, renamed(was[at]!, `r${step}`))]
			];
			const [edit, next] = edits[pick]!;
			const run = runOf(root);
			update(root, edit);
			const before = fns;
			fns = next(before);
			const items = root.statements();
			const about = `step ${step}, edit ${pick}`;
			expect(items.map(nameOf), about).toEqual(fns.map(({ name }) => name));
			expect(runOf(root) === run, about).toBe(fns.length === before.length);
			for (const [n, fn] of fns.entries()) {
				const known = addresses.get(fn.id);
				if (known !== undefined) expect(addressOf(items[n]), `${about}: ${fn.name}`).toBe(known);
				else addresses.set(fn.id, addressOf(items[n]));
			}
			const same = twin === undefined ? fileOf(fresh.build, fns) : twin.edit(edit);
			expect(unpublished(rs, root), about).toBe(unpublished(fresh, same));
			expect(comparable(origin, root), about).toEqual(comparable(origin, same));
			if (twin === undefined) fresh.release(same);
		}
		expect(released(rs, root)).toEqual(EMPTY);
	});
});

type Path = readonly (number | 'body')[];

const reach = (root: any, [first, ...rest]: Path): any => rest.reduce((node: any, step) => (step === 'body' ? node.body() : node.statements()[step]), root.statements()[first as number]);
const NESTED: readonly Fn[] = [named('a', ['a0', 'a1', 'a2']), named('b', ['b0', 'b1']), named('c', ['c0'])];
const NESTED_SETUP: Setup = {
	fns: NESTED,
	read: (b) => fileOf(b, NESTED.map((fn) => ({ ...fn, calls: [...fn.calls, 'z'] }))),
	prime: (draft) => {
		for (let n = 0; n < 3; n++) draft.statements[n].body.statements.pop();
	},
	primed: NESTED
};
const [a, b, c] = NESTED as [Fn, Fn, Fn];
const holders: readonly (readonly [from: Path, to: Path])[] = [
	[[0], [0]],
	[[0, 'body'], [0, 'body']],
	[[1], [1]],
	[[1, 'body'], [1, 'body']],
	[[2], [2]],
	[[2, 'body'], [2, 'body']]
];

interface Move {
	readonly edit: Callback;
	readonly made: (b: any) => any;
	readonly kept: readonly (readonly [from: Path, to: Path])[];
	readonly copied?: readonly (readonly [from: Path, to: Path])[];
}

const MOVES: readonly (readonly [title: string, move: Move])[] = [
	[
		'from one holder to another',
		{
			edit: (draft) => void draft.statements[1].body.statements.push(draft.statements[0].body.statements.shift()),
			made: (build) => fileOf(build, [{ ...a, calls: ['a1', 'a2'] }, { ...b, calls: ['b0', 'b1', 'a0'] }, c]),
			kept: [...holders, [[0, 'body', 0], [1, 'body', 2]], [[0, 'body', 1], [0, 'body', 0]], [[1, 'body', 1], [1, 'body', 1]]]
		}
	],
	[
		'from one holder to another, and changed there',
		{
			edit: (draft, build) => {
				const moved = draft.statements[0].body.statements.shift();
				moved.content.expression.function = build.identifier('x0');
				draft.statements[1].body.statements.push(moved);
			},
			made: (build) => fileOf(build, [{ ...a, calls: ['a1', 'a2'] }, { ...b, calls: ['b0', 'b1', 'x0'] }, c]),
			kept: [...holders, [[0, 'body', 0], [1, 'body', 2]], [[0, 'body', 2], [0, 'body', 1]]]
		}
	],
	[
		'out of a subtree it removes',
		{
			edit: (draft) => {
				draft.statements[2].body.statements.push(draft.statements[1].body.statements[1]);
				draft.statements.splice(1, 1);
			},
			made: (build) => fileOf(build, [a, { ...c, calls: ['c0', 'b1'] }]),
			kept: [[[0], [0]], [[2], [1]], [[2, 'body'], [1, 'body']], [[1, 'body', 1], [1, 'body', 1]], [[2, 'body', 0], [1, 'body', 0]]]
		}
	],
	[
		'into the place of the item that held it',
		{
			edit: (draft) => void (draft.statements[1] = draft.statements[1].body.statements[0]),
			made: (build) => build.sourceFile({ statements: [fnOf(build, a), callOf(build, 'b0'), fnOf(build, c)] }),
			kept: [[[0], [0]], [[2], [2]], [[1, 'body', 0], [1]]]
		}
	],
	[
		'swapped with another one of another holder',
		{
			edit: (draft) => {
				const [one, two] = [draft.statements[0].body.statements[1], draft.statements[2].body.statements[0]];
				draft.statements[0].body.statements[1] = two;
				draft.statements[2].body.statements[0] = one;
			},
			made: (build) => fileOf(build, [{ ...a, calls: ['a0', 'c0', 'a2'] }, b, { ...c, calls: ['a1'] }]),
			kept: [...holders, [[0, 'body', 1], [2, 'body', 0]], [[2, 'body', 0], [0, 'body', 1]], [[0, 'body', 0], [0, 'body', 0]]]
		}
	],
	[
		'to a second place, keeping its own',
		{
			edit: (draft) => void draft.statements[2].body.statements.push(draft.statements[0].body.statements[0]),
			made: (build) => fileOf(build, [a, b, { ...c, calls: ['c0', 'a0'] }]),
			kept: [...holders, [[0, 'body', 0], [0, 'body', 0]]],
			copied: [[[0, 'body', 0], [2, 'body', 1]]]
		}
	],
	[
		'out of a slot to a second place, keeping its own while its holder changes',
		{
			edit: (draft) => {
				draft.statements[0].name = 'q';
				draft.statements[2].body = draft.statements[0].body;
			},
			made: (build) => fileOf(build, [renamed(a, 'q'), b, { ...c, calls: a.calls }]),
			kept: [...holders.slice(0, 5), [[0, 'body', 0], [0, 'body', 0]]],
			copied: [[[0, 'body'], [2, 'body']]]
		}
	],
	[
		'to two places, leaving its own: it goes to the first of them',
		{
			edit: (draft) => {
				const moved = draft.statements[0].body.statements.shift();
				draft.statements[2].body.statements.unshift(moved);
				draft.statements[1].body.statements.push(moved);
			},
			made: (build) => fileOf(build, [{ ...a, calls: ['a1', 'a2'] }, { ...b, calls: ['b0', 'b1', 'a0'] }, { ...c, calls: ['a0', 'c0'] }]),
			kept: [...holders, [[0, 'body', 0], [1, 'body', 2]]],
			copied: [[[0, 'body', 0], [2, 'body', 0]]]
		}
	]
];

const FAILURES: readonly (readonly [title: string, setup: (rs: any) => { readonly edit: Callback; readonly donor?: any }, refusal: string | RegExp, staged: boolean])[] = [
	[
		'throws after its writes',
		() => ({
			edit: (draft, build) => {
				draft.statements[0].name = 'z';
				draft.statements[0].body.statements.push(callOf(build, 'q'));
				draft.statements.reverse();
				throw new Error('stop');
			}
		}),
		'stop',
		false
	],
	[
		'leaves a hole after an item it changed',
		() => ({
			edit: (draft) => {
				draft.statements[0].name = 'z';
				draft.statements[0].body.statements.reverse();
				delete draft.statements[2];
			}
		}),
		'has no item at 2',
		true
	],
	[
		'gives a slot a value it refuses',
		() => ({
			edit: (draft) => {
				draft.statements[0].name = 'z';
				draft.statements[1].body = ['x'];
			}
		}),
		'function_item.body holds one value, not a list',
		false
	],
	[
		'gives a slot a node of a kind it refuses, after a change it staged first',
		() => ({
			edit: (draft, build) => {
				draft.statements[0].body.statements[0].content.expression.function = build.identifier('k');
				draft.statements[0].name = 'z';
				draft.statements[3].body = build.identifier('x');
			}
		}),
		/not a node of kind \d+ \(identifier\); the slot admits /,
		true
	],
	[
		'places a node of a tree it then changes',
		(rs) => {
			const donor = rs.parse('fn d() { d0(); }\n');
			return {
				donor,
				edit: (draft) => {
					draft.statements[0].name = 'z';
					draft.statements[1].body.statements.push(donor.statements()[0].body().statements()[0]);
					update(donor, (other) => void (other.statements[0].name = 'e'));
				}
			};
		},
		'this node was read before an edit changed its tree: read it again from its root',
		true
	],
	[
		'places a node released before it',
		(rs) => {
			const gone = fnOf(rs.build, named('l'));
			rs.release(gone);
			return {
				edit: (draft) => {
					draft.statements[0].name = 'z';
					draft.statements.push(gone);
				}
			};
		},
		'was released',
		true
	]
];

const wordsOf = (node: object): readonly number[][] => writtenChunksOf(arenaOf(node)).words.map((chunk) => Array.from(chunk));
const wordsLeft = (node: object, before: readonly number[][]): readonly number[][] => {
	const after = writtenChunksOf(arenaOf(node)).words;
	return before.map((chunk, n) => Array.from(after[n]!.subarray(0, chunk.length)));
};

describe.each(['built', 'parsed'] as const)('an $update that moves a node in arena storage, on a tree %s', (origin) => {
	publishesParsed(origin);

	it.each(MOVES)('moves it %s', async (_, { edit, made: fresh, kept, copied = [] }) => {
		using rs = await opened();
		const { root } = grown(rs, origin, NESTED_SETUP);
		const before = [addressOf(root), ...kept.map(([from]) => addressOf(reach(root, from)))];
		const sources = copied.map(([from]) => addressOf(reach(root, from)));
		update(root, edit);
		expect([addressOf(root), ...kept.map(([, to]) => addressOf(reach(root, to)))]).toEqual(before);
		expect(copied.map(([, to], n) => addressOf(reach(root, to)) === sources[n])).toEqual(copied.map(() => false));
		const wanted = await made(origin, edit, fresh, NESTED_SETUP, copied.length > 0);
		expect(String(rs.render(root))).toBe(wanted.text);
		expect(comparable(origin, root, copied.length > 0)).toEqual(wanted.census);
		if (origin === 'built') expect(snapshotOf(root)).toEqual(wanted.snapshot);
		expect(released(rs, root)).toEqual(EMPTY);
	});
});

describe.each(['built', 'parsed'] as const)('an $update in arena storage that gives a node of its tree again whole, on a tree %s', (origin) => {
	it('leaves under that node what the draft put in a second place', async () => {
		using rs = await opened();
		const { root } = grown(rs, origin, NESTED_SETUP);
		const given = root.statements()[1];
		const moved = addressOf(given.body().statements()[1]);
		update(root, (draft) => {
			draft.statements[0].body.statements.push(draft.statements[1].body.statements[1]);
			draft.statements.splice(1, 1);
			draft.statements.push(given);
		});
		using fresh = await opened();
		const want = fileOf(fresh.build, [{ ...a, calls: [...a.calls, 'b1'] }, c, b]);
		expect(String(rs.render(root))).toBe(String(fresh.render(want)));
		expect(addressOf(root.statements()[0].body().statements()[3])).toBe(moved);
		if (origin === 'built') expect(comparable(origin, root, true)).toEqual(comparable(origin, want, true));
		expect(released(rs, root)).toEqual(EMPTY);
	});
});

describe.each(['built', 'parsed'] as const)('an $update that fails in arena storage, on a tree %s', (origin) => {
	it.each(FAILURES)('leaves every word of the tree and every count when the callback %s', async (_, setup, refusal, staged) => {
		using rs = await opened('runtime');
		const { root } = grown(rs, origin);
		const { edit, donor } = setup(rs);
		const child = root.statements()[1];
		const [text, name, words, census] = [String(rs.render(root)), nameOf(child), wordsOf(root), censusOf(root)];
		const copies = vi.spyOn(Arena.prototype, 'copy');
		try {
			expect(() => update(root, edit)).toThrow(refusal);
			expect(copies.mock.calls.length > 0).toBe(staged);
		} finally {
			copies.mockRestore();
		}
		expect(wordsLeft(root, words)).toEqual(words);
		if (donor === undefined) expect(censusOf(root)).toEqual(census);
		expect([String(rs.render(root)), nameOf(child)]).toEqual([text, name]);
		update(root, (draft) => void (draft.statements[1].name = 'w'));
		expect(nameOf(root.statements()[1])).toBe('w');
		if (donor !== undefined) rs.release(donor);
		expect(released(rs, root)).toEqual(EMPTY);
	});
});

describe.each(['built', 'parsed'] as const)('a $withEdits that fails in arena storage, on a tree %s', (origin) => {
	it.each(FAILURES)('makes no tree and leaves the one it was called on as it was when the callback %s', async (_, setup, refusal) => {
		using rs = await opened('runtime');
		const { root } = grown(rs, origin);
		const { edit, donor } = setup(rs);
		const child = root.statements()[1];
		const [text, name, words, census] = [String(rs.render(root)), nameOf(child), wordsOf(root), censusOf(root)];
		for (let time = 0; time < 2; time++) expect(() => edited(root, edit)).toThrow(refusal);
		expect(wordsLeft(root, words)).toEqual(words);
		if (donor === undefined) expect(censusOf(root)).toEqual(census);
		expect([String(rs.render(root)), nameOf(child)]).toEqual([text, name]);
		const copy = edited(root, (draft) => void (draft.statements[1].name = 'w'));
		expect([nameOf(copy.statements()[1]), nameOf(root.statements()[1])]).toEqual(['w', name]);
		if (donor !== undefined) rs.release(donor);
		rs.release(root);
		expect(nameOf(copy.statements()[1])).toBe('w');
		expect(released(rs, copy)).toEqual(EMPTY);
	});
});

const MOVED_FAILURES: readonly (readonly [title: string, edit: Callback, refusal: string])[] = [
	[
		"leaves a hole after an item whose list's items it moved",
		(draft, build) => {
			draft.statements[0].body.statements.unshift(callOf(build, 'q'));
			draft.statements.unshift(fnOf(build, named('u')));
			delete draft.statements[3];
		},
		'has no item at 3'
	],
	[
		'leaves a hole after the items it moved by removing one before them',
		(draft) => {
			draft.statements[0].body.statements.shift();
			draft.statements.splice(1, 1);
			delete draft.statements[4];
		},
		'has no item at 4'
	]
];

describe.each(['built', 'parsed'] as const)('an $update that fails in arena storage after it moved items of a list, on a tree %s, in an engine that verifies nothing', (origin) => {
	it.each(MOVED_FAILURES)('%s, and leaves every word of the tree and every count', async (_, edit, refusal) => {
		using rs = await opened();
		const { root } = grown(rs, origin);
		const [text, words, census] = [String(rs.render(root)), wordsOf(root), censusOf(root)];
		expect(() => update(root, edit)).toThrow(refusal);
		expect(wordsLeft(root, words)).toEqual(words);
		expect(censusOf(root)).toEqual(census);
		expect(String(rs.render(root))).toBe(text);
		update(root, (draft, build) => void draft.statements.unshift(fnOf(build, named('w'))));
		expect(root.statements().map(nameOf)).toEqual(['w', ...text.match(/fn (\w+)/g)!.map((fn) => fn.slice(3))]);
		expect(released(rs, root)).toEqual(EMPTY);
	});
});

const EXPIRED = 'this node was read before an edit changed its tree: read it again from its root';

describe.each(['built', 'parsed'] as const)('the views an $update in arena storage ends, on a tree %s', (origin) => {
	publishesParsed(origin);

	it('ends each view taken before it, of a child, of what the child holds and of a query hit, though their records stay where they were', async () => {
		using rs = await opened();
		const root = origin === 'parsed' ? parsedFile(rs, LIST.read) : fileOf(rs.build, START);
		const call = (): any => root.statements()[3].body().statements()[0].content().expression();
		const hits = origin === 'parsed' ? [root.statements()[3].$query().$descendants.ofType(rust.kinds.CallExpression).at(0)] : [];
		const views = (): readonly any[] => [root.statements()[2], root.statements()[2].body(), call()];
		const taken = views();
		const before = taken.map(addressOf);
		expect(hits.map(addressOf)).toEqual(hits.map(() => before[2]));
		update(root, (draft) => void (draft.statements[0].name = 'z'));
		expect(nameOf(root.statements()[0])).toBe('z');
		for (const view of [...taken, ...hits]) expect(() => String(rs.render(view))).toThrow(EXPIRED);
		expect(views().map(addressOf)).toEqual(before);
	});

	it('ends the views of the child it is called on, and its root reads the change', async () => {
		using rs = await opened();
		const { root } = grown(rs, origin);
		const child = root.statements()[4];
		const [at, childAt] = [addressOf(root), addressOf(child)];
		update(child, (draft) => void (draft.name = 'q'));
		expect(() => nameOf(child)).toThrow(EXPIRED);
		expect([nameOf(root.statements()[4]), addressOf(root), addressOf(root.statements()[4]) === childAt]).toEqual(['q', at, true]);
	});
});

const commentedFile = (b: any, first: string, order: readonly number[] = [0, 1, 2, 3], third = 'c'): any => {
	const fns = [named(first), named('b', ['b0']), named(third), named('d')];
	const made = (n: number): any => {
		const fn = fnOf(b, fns[n]!);
		if (n === 1) fn.$update((draft: any) => {
			draft.$trivia.with({ leading: [b.lineComment(' about b')] });
		});
		return fn;
	};
	return b.sourceFile({ statements: order.map(made) });
};
const tupleFile = (b: any, first: string, items: readonly (readonly [name: string, commented: boolean])[]): any => {
	const tuple = b.tupleExpression({ elements: b.tupleExpressionElements({ delimiter: Delimiter.Trailing }, ...items.map(([name]) => b.identifier(name))) });
	tuple.$update((draft: any) => {
		for (const [n, [name, commented]] of items.entries()) if (commented) draft[n].$trivia.with({ leading: [b.blockComment(b.blockCommentRegular(` ${name} `))] });
	});
	const statements = [b.expressionStatement.terminated(b.callExpression({ function: b.identifier('g'), arguments: b.arguments() })), b.expressionStatement.terminated(tuple)];
	return b.sourceFile({ statements: [b.functionItem({ name: b.identifier(first), parameters: [], body: b.block({ statements }) })] });
};
const firstNamed: Callback = (draft) => void (draft.statements[0].name = 'a');
const XY = [
	['x', true],
	['y', false]
] as const;

type Leaf = readonly [name: string, commented: boolean];
const LEAVES: readonly Leaf[] = Array.from({ length: 64 }, (_, at) => [`x${at}`, false] as const);
const LEAF_EDITS: readonly (readonly [title: string, edit: (items: any, build: any) => void, expected: (was: readonly Leaf[]) => readonly Leaf[]])[] = [
	['inserts one at its front', (items, build) => void items.unshift(build.identifier('y')), (was) => [['y', false], ...was]],
	['removes one', (items) => void items.splice(2, 1), (was) => was.toSpliced(2, 1)],
	['replaces one', (items, build) => void (items[3] = build.identifier('y')), (was) => was.with(3, ['y', false])],
	['pops one', (items) => void items.pop(), (was) => was.slice(0, -1)]
];

describe.each(['built', 'parsed'] as const)('an $update in arena storage of a list of leaves, on a tree %s', (origin) => {
	it.each(LEAF_EDITS)('that %s twice renders and counts as the same tree made afresh', async (_, edit, expected) => {
		using rs = await opened();
		const root = origin === 'built' ? tupleFile(rs.build, 'a', LEAVES) : parsedFile(rs, (b) => tupleFile(b, 'a', LEAVES));
		for (let n = 0; n < 2; n++) update(root, (draft, build) => edit(draft.statements[0].body.statements[1].content.expression.elements, build));
		using fresh = await opened();
		const want = tupleFile(fresh.build, 'a', expected(expected(LEAVES)));
		expect(String(rs.render(root))).toBe(String(fresh.render(want)));
		if (origin === 'built') expect(comparable(origin, root)).toEqual(comparable(origin, want));
		expect(released(rs, root)).toEqual(EMPTY);
	});
});

const COMMENTS: readonly (readonly [title: string, tree: (b: any, first: string) => any, edit: Callback, want: (b: any) => any, kept: readonly (readonly [from: Path, to: Path])[]])[] = [
	[
		'stays on an item that stays while another changes',
		commentedFile,
		(draft) => void (draft.statements[2].name = 'z'),
		(b) => commentedFile(b, 'a', [0, 1, 2, 3], 'z'),
		[
			[[1], [1]],
			[[1, 'body', 0], [1, 'body', 0]]
		]
	],
	[
		'moves with its item',
		commentedFile,
		(draft) => void draft.statements.reverse(),
		(b) => commentedFile(b, 'a', [3, 2, 1, 0]),
		[
			[[1], [2]],
			[[1, 'body', 0], [2, 'body', 0]]
		]
	],
	['goes with its item', commentedFile, (draft) => void draft.statements.splice(1, 1), (b) => commentedFile(b, 'a', [0, 2, 3]), [[[2], [1]]]],
	['beside an item of a list moves with that item', (b, first) => tupleFile(b, first, XY), (draft) => void draft.statements[0].body.statements[1].content.expression.elements.reverse(), (b) => tupleFile(b, 'a', [XY[1], XY[0]]), [[[0, 'body', 0], [0, 'body', 0]]]],
	['beside an item of a list goes with that item', (b, first) => tupleFile(b, first, XY), (draft) => void draft.statements[0].body.statements[1].content.expression.elements.shift(), (b) => tupleFile(b, 'a', [XY[1]]), [[[0, 'body', 0], [0, 'body', 0]]]],
	[
		'beside an item of a list stays while the list grows',
		(b, first) => tupleFile(b, first, XY),
		(draft, build) => void draft.statements[0].body.statements[1].content.expression.elements.push(build.identifier('z')),
		(b) => tupleFile(b, 'a', [...XY, ['z', false]]),
		[[[0, 'body', 0], [0, 'body', 0]]]
	],
	[
		'after the last item of a list stays while the list grows',
		(b, first) => tupleFile(b, first, [['t', false], ['u', false]]),
		(draft, build) => void draft.statements[0].body.statements[1].content.expression.elements.push(build.identifier('v')),
		(b) => tupleFile(b, 'a', [['t', false], ['u', false], ['v', false]]),
		[[[0, 'body', 0], [0, 'body', 0]]]
	],
	[
		'after the last item of a list stays while the list shrinks',
		(b, first) => tupleFile(b, first, [['t', false], ['u', false]]),
		(draft) => void draft.statements[0].body.statements[1].content.expression.elements.pop(),
		(b) => tupleFile(b, 'a', [['t', false]]),
		[[[0, 'body', 0], [0, 'body', 0]]]
	]
];

describe.each(['built', 'parsed'] as const)('an $update in arena storage of what a comment or a separator stands by, on a tree %s', (origin) => {
	it.each(COMMENTS)('leaves a comment or a separator that %s', async (_, tree, edit, want, kept) => {
		using rs = await opened();
		const root = origin === 'built' ? tree(rs.build, 'a') : parsedFile(rs, (b) => tree(b, 'a0'));
		if (origin === 'parsed') update(root, firstNamed);
		const before = [addressOf(root), ...kept.map(([from]) => addressOf(reach(root, from)))];
		update(root, edit);
		expect([addressOf(root), ...kept.map(([, to]) => addressOf(reach(root, to)))]).toEqual(before);
		using fresh = await opened();
		const wanted = origin === 'built' ? want(fresh.build) : edited(edited(parsedFile(fresh, (b) => tree(b, 'a0')), firstNamed), edit);
		expect(String(rs.render(root))).toBe(String(fresh.render(wanted)));
		if (origin === 'built') {
			expect(censusOf(root)).toEqual(censusOf(wanted));
			expect(snapshotOf(root)).toEqual(snapshotOf(wanted));
		}
		expect(released(rs, root)).toEqual(EMPTY);
	});
});

const sideWordAt = (arena: any, at: number): number => recordWordsOf(arena).words(at, 2)[wordOf(at, format) + 1]!;
const ELEMENTS_WORD = 2;
const cellAt = (node: any, word: number): number => {
	const { arena, at } = arenaRefOf(node)!;
	return recordWordsOf(arena).words(at!, word + 1)[wordOf(at!, format) + word]! >>> 2;
};
const holding = (run: () => void): number => {
	const holds = vi.spyOn(Arena.prototype, 'hold');
	try {
		run();
		return holds.mock.calls.filter(([at], n) => !(holds.mock.contexts[n] as Arena).standsAsRead(at)).length;
	} finally {
		holds.mockRestore();
	}
};
const rowsAt = (arena: any, at: number): number[] => {
	const rows = decodeSideRows(recordWordsOf(arena), sideWordAt(arena, at));
	return rows === undefined ? [] : [rows.leading, rows.trailing, rows.inner, ...rows.sites.map(([, cell]) => cell)].flatMap((cell) => (cell === undefined || cell === 0 ? [] : [cell >>> 2]));
};
const commentsOf = (node: any, side: 'leading' | 'trailing' | 'inner' = 'leading'): number[] => node.$trivia[side]().flatMap((entry: unknown) => (typeof entry === 'object' ? [addressOf(entry as object)] : []));

const SIDE_FAILURES: readonly (readonly [title: string, tree: (b: any) => any, edit: Callback])[] = [
	['renames a node with a comment', (b) => commentedFile(b, 'a'), (draft) => void (draft.statements[1].name = 'q')],
	[
		'writes a side it keeps an entry of',
		(b) => commentedFile(b, 'a'),
		(draft) => {
			const kept = draft.statements[1].$trivia.leading();
			draft.statements[1].$trivia.with({ leading: [...kept, '// more'] });
		}
	],
	['moves the items a row of a site stands by', (b) => tupleFile(b, 'a', XY), (draft) => void draft.statements[0].body.statements[1].content.expression.elements.reverse()]
];

describe('the sides of a node an $update in arena storage writes over', () => {
	it.each(SIDE_FAILURES)('stay word for word when an update that %s then fails', async (_, tree, edit) => {
		using rs = await opened();
		const root = tree(rs.build);
		const gone = fnOf(rs.build, named('l'));
		rs.release(gone);
		const [text, census, words] = [String(rs.render(root)), censusOf(root), wordsOf(root)];
		const copies = vi.spyOn(Arena.prototype, 'copy');
		try {
			expect(() =>
				update(root, (draft, build) => {
					edit(draft, build);
					draft.statements.push(gone);
				})
			).toThrow('was released');
			expect(copies.mock.calls.length).toBeGreaterThan(0);
		} finally {
			copies.mockRestore();
		}
		expect(wordsLeft(root, words)).toEqual(words);
		expect(censusOf(root)).toEqual(census);
		expect(String(rs.render(root))).toBe(text);
		update(root, edit);
		using fresh = await opened();
		expect(String(rs.render(root))).toBe(String(fresh.render(edited(tree(fresh.build), edit))));
		expect(released(rs, root)).toEqual(EMPTY);
	});

	it('stay where they were when the update leaves them alone', async () => {
		using rs = await opened();
		const root = commentedFile(rs.build, 'a');
		const arena = arenaOf(root);
		const fn = root.statements()[1];
		const [at, side, comments] = [addressOf(fn), sideWordAt(arena, addressOf(fn)), commentsOf(fn)];
		expect(holding(() => update(root, (draft) => void (draft.statements[1].name = 'q')))).toBe(0);
		const after = root.statements()[1];
		expect([addressOf(after), sideWordAt(arena, at), commentsOf(after)]).toEqual([at, side, comments]);
		expect(String(rs.render(after))).toBe('// about b\nfn q() {\n    b0();\n}');
		expect(released(rs, root)).toEqual(EMPTY);
	});

	it('move their rows with the items of a list the update changes', async () => {
		using rs = await opened();
		const root = tupleFile(rs.build, 'a', XY);
		const arena = arenaOf(root);
		const tuple = (): any => root.statements()[0].body().statements()[1].content().expression();
		const holder = cellAt(tuple(), ELEMENTS_WORD);
		const [rows, comment] = [rowsAt(arena, holder), commentsOf(tuple().elements()[0])];
		expect(holding(() => update(root, (draft) => void draft.statements[0].body.statements[1].content.expression.elements.reverse()))).toBe(0);
		expect([cellAt(tuple(), ELEMENTS_WORD), rowsAt(arena, holder), commentsOf(tuple().elements()[1])]).toEqual([holder, rows, comment]);
		expect(String(rs.render(tuple()))).toBe('(y, /* x */ x,)');
		expect(released(rs, root)).toEqual(EMPTY);
	});

	it('keep the entries a side the callback writes keeps', async () => {
		using rs = await opened();
		const root = commentedFile(rs.build, 'a');
		const fn = root.statements()[1];
		const [at, comments] = [addressOf(fn), commentsOf(fn)];
		const held = holding(() =>
			update(root, (draft) => {
				const kept = draft.statements[1].$trivia.leading();
				draft.statements[1].$trivia.with({ leading: [...kept, '// more'] });
			})
		);
		expect(held).toBe(0);
		const after = root.statements()[1];
		expect([addressOf(after), commentsOf(after).slice(0, 1)]).toEqual([at, comments]);
		expect(String(rs.render(after))).toBe('// about b\n// more\nfn b() {\n    b0();\n}');
		using fresh = await opened();
		const made1 = commentedFile(fresh.build, 'a');
		update(made1, (draft) => void draft.statements[1].$trivia.with({ leading: ['// about b', '// more'] }));
		expect(String(rs.render(root))).toBe(String(fresh.render(made1)));
		expect(released(rs, root)).toEqual(EMPTY);
	});

	it('keep the comments a document of comments alone keeps when its inner side is written', async () => {
		using rs = await opened();
		const root = rs.parse('// a\n\n// b\n');
		update(root, (draft) => void draft.$trivia.with({ inner: [...draft.$trivia.inner()] }));
		const [at, comments] = [addressOf(root), commentsOf(root, 'inner')];
		expect(holding(() => update(root, (draft) => void draft.$trivia.with({ inner: [draft.$trivia.inner().find((entry: unknown) => typeof entry === 'object')] })))).toBe(0);
		expect([addressOf(root), commentsOf(root, 'inner')]).toEqual([at, comments.slice(0, 1)]);
		expect(String(rs.render(root))).toBe('// a\n');
		expect(released(rs, root)).toEqual(EMPTY);
	});
});

describe('an $update in arena storage that puts a node back where it stood while the draft moves a child of it elsewhere', () => {
	it('leaves a copy there and the census of the same tree made afresh, and its release frees everything', async () => {
		using rs = await opened();
		const b = rs.build;
		const file = (bb: any, fns: readonly (readonly [string, readonly string[]])[]): any => bb.sourceFile({ statements: fns.map(([name, calls]) => fnOf(bb, named(name, calls))) });
		const root = file(b, [['f0', ['a']], ['f1', []], ['f2', ['x', 'y']]]);
		const last = root.statements()[2];
		update(root, (draft) => {
			const popped = draft.statements.pop();
			draft.statements.push(last);
			draft.statements[1].body.statements.push(popped.body.statements[0]);
		});
		using fresh = await opened();
		const want = file(fresh.build, [['f0', ['a']], ['f1', ['x']], ['f2', ['x', 'y']]]);
		expect(String(rs.render(root))).toBe(String(fresh.render(want)));
		expect(comparable('built', root, true)).toEqual(comparable('built', want, true));
		expect(released(rs, root)).toEqual(EMPTY);
	});
});

describe.each(['object', 'arena'] as const)('an $update of a list that is its own root, in %s storage', (nodeStorage) => {
	const LIST_EDITS: readonly (readonly [string, Callback, readonly string[]])[] = [
		['is reversed', (draft) => void draft.reverse(), ['c', 'b', 'a']],
		['loses its first item', (draft) => void draft.shift(), ['b', 'c']],
		['gains an item', (draft, build) => void draft.push(build.identifier('d')), ['a', 'b', 'c', 'd']],
		['has an item replaced', (draft, build) => void (draft[1] = build.identifier('x')), ['a', 'x', 'c']]
	];

	it.each(LIST_EDITS)('reads by index and by iteration what it renders, once it %s, and again after a second update', async (_, edit, items) => {
		using rs = (await createEngine(rust, { nodeStorage })) as any;
		const b = rs.build;
		const list = b.arguments(b.identifier('a'), b.identifier('b'), b.identifier('c'));
		const read = (): unknown[] => [String(list), Array.from({ length: items.length + 1 }, (_, n) => (list[n] === undefined ? undefined : String(list[n]))), [...list].map(String)];
		update(list, edit);
		expect(read()).toEqual([`(${items.join(', ')})`, [...items, undefined], items]);
		update(list, (draft) => void draft.reverse());
		const reversed = items.toReversed();
		expect(read()).toEqual([`(${reversed.join(', ')})`, [...reversed, undefined], reversed]);
	});
});

describe('an $update in arena storage that writes over a record of a parsed tree', () => {
	publishesParsed('parsed');

	it.each([true, false])('writes there with publication on, and beside it with publication off (%s)', async (on) => {
		onTestFinished(() => void (publication.on = true));
		publication.on = on;
		using rs = await opened();
		const { root } = grown(rs, 'parsed');
		const places = (): readonly number[] => root.statements().map(addressOf);
		const before = places();
		update(root, (draft) => void (draft.statements[4].name = 'q'));
		expect(places().map((at, n) => at === before[n])).toEqual(before.map((_, n) => on || n !== 4));
		expect(released(rs, root)).toEqual(EMPTY);
	});

	const commented = (rs: any, node: any): void => {
		const note = rs.parse('/* n */').$trivia.inner()[0];
		update(node, (draft) => void draft.$trivia.with({ leading: [note, ...draft.$trivia.leading()] }));
	};
	const callIn = (root: any): any => root.statements()[0].body().statements()[0].content().expression();
	const second = (root: any): any => callIn(root).arguments()[1];

	it('leaves a $withEdits of that record a copy, in a changed holder parsed after a chunk of built records was opened', async () => {
		using rs = await opened();
		fnOf(rs.build, named('first'));
		const root = rs.parse('fn f() { g(y, z); }');
		commented(rs, callIn(root));
		commented(rs, second(root));
		const source = addressOf(second(root));
		const copy = edited(second(root), (draft) => void (draft.expression = second(root).expression()));
		expect(addressOf(copy)).not.toBe(source);
		expect(addressOf(second(root))).toBe(source);
		commented(rs, second(root));
		expect(String(copy)).toBe('/* n */ z');
		expect(String(root)).toBe('fn f() { /* n */ g(y, /* n */ /* n */ z); }');
	});

	it('copies what a second holder reaches, and leaves that holder as it was', async () => {
		using rs = await opened();
		const root = rs.parse('fn f() { g(y, z); }');
		const other = edited(root, (draft, build) => void draft.statements.push(fnOf(build, named('h'))));
		const before = String(other);
		commented(rs, second(root));
		expect(String(other)).toBe(before);
		expect(String(root)).toBe('fn f() { g(y, /* n */ z); }');
	});
});
