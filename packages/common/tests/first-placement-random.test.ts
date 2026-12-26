import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import rust from '../../rust/src/index.ts';
import { repeatedUnder } from './support/stored-data.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Callback = (draft: any, build: any) => unknown;
type Random = (below: number) => number;
type Own = <N>(node: N) => N;
const update = (node: any, callback: Callback): void => node.$update(callback);
const edited = (node: any, callback: Callback): any => node.$withEdits(callback);

const ROUNDS = 150;
const CHANGED = /given a node that was then updated or placed elsewhere/;
const SOURCE = 'fn f() { f0(x, ([1] /* c */ + [2] /* d */)) + ([3] /* e */ + g(y, w)); }\n';

const PLACES: readonly ((draft: any) => readonly [node: any, member: string | number])[] = [
	(draft) => [draft.left, 'function'],
	(draft) => [draft.left.arguments, 0],
	(draft) => [draft.left.arguments[1].expression.expression, 'left'],
	(draft) => [draft.left.arguments[1].expression.expression, 'right'],
	(draft) => [draft.right.expression, 'left'],
	(draft) => [draft.right.expression.right.arguments, 0],
	(draft) => [draft.right.expression.right.arguments, 1]
];

interface Root {
	readonly kind: 'call' | 'array' | 'comment';
	readonly name: string;
	readonly commented: boolean;
}

interface Step {
	readonly does: 'place' | 'nest' | 'move' | 'clear';
	readonly at: number;
	readonly root: number;
	readonly other: number;
	readonly from: number;
	readonly change: 'none' | 'outside' | 'inside';
	readonly side: 'leading' | 'trailing';
}

interface Drawn {
	readonly roots: readonly Root[];
	readonly steps: readonly Step[];
	readonly updates: boolean;
	readonly built: boolean;
}

function numbers(seed: number): Random {
	let state = seed;
	return (below) => {
		state = (Math.imul(state, 1103515245) + 12345) >>> 0;
		return Math.floor((state / 2 ** 32) * below);
	};
}

function draw(random: Random): Drawn {
	const one = <T>(...of: readonly T[]): T => of[random(of.length)]!;
	const roots = Array.from({ length: 1 + random(4) }, (_, n): Root => ({ kind: one('call', 'call', 'array', 'comment'), name: `k${n}`, commented: random(3) === 0 }));
	const steps = Array.from({ length: 1 + random(7) }, (): Step => ({
		does: one('place', 'place', 'place', 'place', 'nest', 'move', 'clear'),
		at: random(PLACES.length),
		root: random(roots.length),
		other: random(roots.length),
		from: random(PLACES.length),
		change: one('none', 'none', 'outside', 'inside'),
		side: one('leading', 'trailing')
	}));
	return { roots, steps, updates: random(2) === 0, built: random(2) === 0 };
}

const flat = (node: unknown): string => String(node).replace(/\s+/g, ' ').trim();
const isObject = (value: any): boolean => typeof value === 'object' && value !== null;
const isAt = (node: any, place: any): boolean => node.$type === place.$type && node.$equals(place) && place.$equals(node);

/** The nodes of a tree in the order of the slots, a node's comments after what its slots hold. */
function nodesOf(node: any, into: any[] = []): any[] {
	if (!isObject(node) || node.$type === undefined) return into;
	into.push(node);
	for (const slot of ['left', 'function', 'expression', 'content', 'doc', 'arguments', 'elements', 'right']) {
		const held = typeof node[slot] === 'function' ? node[slot]() : undefined;
		if (isObject(held)) for (const each of held.$type === undefined ? held : [held]) nodesOf(each, into);
	}
	for (const side of ['leading', 'trailing']) for (const entry of node.$trivia?.[side]?.() ?? []) nodesOf(entry, into);
	return into;
}

// A draft gives a few built nodes to many places, changes some of them there and moves what it gave. The same draft
// with a new node at every use says what the result must be.
describe.each(['object', 'arena'] as const)('random drafts that place built nodes several times, in %s storage', (nodeStorage) => {
	let engine: any;
	beforeAll(async () => void (engine = await rust.createEngine({ nodeStorage })));
	afterAll(() => engine.dispose());

	const live = (): number => engine.diagnostics.arenaMemory?.()?.live ?? 0;
	const call = (callee: any, ...args: any[]): any => engine.build.callExpression({ function: callee, arguments: args });
	const comment = (text: string): any => engine.build.blockComment.docOuter(` ${text} `);
	const commentOf = (node: any): any => node.$trivia.leading().find(isObject);
	// An expired view of object storage refuses an update; it reads on from the data it holds.
	const isExpired = (view: any): boolean => {
		try {
			if (nodeStorage === 'arena') flat(view);
			else update(view, () => {});
			return false;
		} catch {
			return true;
		}
	};

	const build = ({ kind, name, commented }: Root): any => {
		if (kind === 'comment') return comment(name);
		const inner = call(engine.build.identifier(name));
		const node = kind === 'call' ? call(inner) : engine.build.arrayExpression.list([inner]);
		if (commented) node.$update((draft: any) => {
			draft.$trivia.with({ leading: [comment(`own ${name}`)] });
		});
		return node;
	};

	const insideOf = (node: any, { kind }: Root): any => (kind === 'comment' ? node.content() : kind === 'call' ? node.function() : node.elements()[0]);

	const heldAt = (draft: any, at: number): any => {
		const [node, member] = PLACES[at]!(draft);
		return typeof member === 'number' ? node[member].expression : node[member];
	};

	const editOf =
		({ roots, steps }: Drawn, use: (root: number) => any): Callback =>
		(draft, builders) => {
			for (const { does, at, root, other, from, change, side } of steps) {
				const [node, member] = PLACES[at]!(draft);
				const { kind } = roots[root]!;
				if (kind === 'comment') heldAt(draft, at).$trivia.with({ [side]: [use(root)] });
				else if (does === 'clear') node[member] = builders.identifier('n');
				else if (does === 'move') node[member] = heldAt(draft, from);
				else if (does === 'nest') node[member] = builders.callExpression({ function: use(root), arguments: [roots[other]!.kind === 'comment' ? builders.identifier('o') : use(other)] });
				else {
					node[member] = use(root);
					const given = heldAt(draft, at);
					if (change === 'outside') given[kind === 'call' ? 'arguments' : 'elements'].push(builders.identifier('z'));
					if (change === 'inside') insideDraft(given, kind).arguments.push(builders.identifier('q'));
				}
			}
		};
	const insideDraft = (given: any, kind: Root['kind']): any => (kind === 'call' ? given.function : given.elements[0]);

	const receiver = (built: boolean, own: Own): readonly [node: any, read: () => any] => {
		const file = own(engine.parse(SOURCE));
		const read = (): any => file.statements()[0].body().statements()[0].content().expression();
		if (!built) return [read(), read];
		const node = own(edited(read(), (draft, builders) => void (draft.right.expression.right.arguments[1] = builders.identifier('w'))));
		return [node, () => node];
	};

	const run = ({ updates, built }: Drawn, own: Own, callback: Callback): readonly [made: () => any, others: readonly any[]] => {
		const [node, read] = receiver(built, own);
		if (updates) {
			update(node, callback);
			return [read, []];
		}
		const made = own(edited(node, callback));
		return [() => made, [node]];
	};

	const rounds = (seed: number, check: (drawn: Drawn, own: Own, random: Random) => void): void => {
		const random = numbers(seed);
		for (let n = 0; n < ROUNDS; n++) {
			const before = live();
			const owned: any[] = [];
			const drawn = draw(random);
			check(drawn, (node) => (owned.push(node), node), random);
			for (const node of owned.toReversed()) node[Symbol.dispose]?.();
			expect(live() - before, `${JSON.stringify(drawn)}: records left`).toBe(0);
		}
	};

	it.each([1, 2])('print what new nodes would, and leave each node at its first place (seed %i)', (seed) => {
		rounds(seed, (drawn, own, random) => {
			const { roots, updates, built } = drawn;
			const about = JSON.stringify(drawn);
			const news: { readonly root: number; readonly node: any }[] = [];
			const [wanted] = run(drawn, own, editOf(drawn, (root) => {
				const node = own(build(roots[root]!));
				news.push({ root, node });
				return node;
			}));
			const given = roots.map((root) => own(build(root)));
			const texts = given.map(flat);
			const inside = given.map((node, root) => insideOf(node, roots[root]!));
			const [made, others] = run(drawn, own, editOf(drawn, (root) => given[root]));
			expect(flat(made()), about).toBe(flat(wanted()));

			const [there, here] = [nodesOf(wanted()), nodesOf(made())];
			const rootAt = there.map((place) => news.find(({ node }) => isAt(node, place))?.root);
			for (const [root, node] of given.entries()) {
				const first = rootAt.indexOf(root);
				expect(here.flatMap((place, at) => (isAt(node, place) ? [at] : [])), about).toEqual(first < 0 ? [] : [first]);
				expect(flat(node), about).toBe(first < 0 ? texts[root] : flat(here[first]));
				if (isExpired(inside[root])) {
					expect(roots[root]!.kind === 'array' || flat(node) !== texts[root], `${about}: refused what was read from node ${root}`).toBe(true);
					continue;
				}
				const place = insideOf(first < 0 ? node : here[first], roots[root]!);
				expect([flat(inside[root]), isAt(inside[root], place)], about).toEqual([flat(place), true]);
			}

			const alone = given.filter((_, root) => !rootAt.includes(root));
			if (nodeStorage === 'object') expect(repeatedUnder(made(), ...others, ...alone), `${about}: data in two places`).toEqual([]);

			for (let turn = 0; turn < 3 && (built || !updates); turn++) {
				const trees = [nodesOf(wanted()), nodesOf(made())];
				const from = random(trees[0]!.length);
				const at = trees[0]!.findIndex((node, index) => index >= from && (node.arguments ?? node.elements) !== undefined);
				if (at < 0) continue;
				for (const nodes of trees) update(nodes[at], (draft, builders) => void (draft.arguments ?? draft.elements).push(builders.identifier(`u${turn}`)));
				expect(flat(made()), `${about}: after an update of node ${at}`).toBe(flat(wanted()));
			}
		});
	});

	it.each([1, 2])('move nothing when they throw part-way (seed %i)', (seed) => {
		let threw = 0;
		rounds(seed, (drawn, own, random) => {
			const { roots, updates, built } = drawn;
			const about = JSON.stringify(drawn);
			const given = roots.map((root) => own(build(root)));
			const texts = given.map(flat);
			const holderOf = (root: number): (() => any) => {
				if (roots[root]!.kind !== 'comment') {
					const holder = own(call(engine.build.identifier('h'), given[root]));
					return () => holder.arguments()[0].expression();
				}
				const holder = own(call(engine.build.identifier('h')));
				holder.$update((draft: any) => {
					draft.$trivia.with({ leading: [given[root]] });
				});
				return () => commentOf(holder);
			};
			const taken = random(roots.length);
			let place: (() => any) | undefined;
			const [node, read] = receiver(built, own);
			const before = flat(read());
			const callback: Callback = (draft, builders) => {
				editOf(drawn, (root) => given[root])(draft, builders);
				place = holderOf(taken);
			};
			try {
				if (updates) update(node, callback);
				else own(edited(node, callback));
				return;
			} catch (error) {
				expect(String(error), about).toMatch(CHANGED);
				threw++;
			}
			expect([flat(read()), given.map(flat)], about).toEqual([before, texts]);
			for (const [root, each] of given.entries()) expect(isAt(each, (root === taken ? place! : holderOf(root))()), `${about}: node ${root}`).toBe(true);
		});
		expect(threw).toBeGreaterThan(ROUNDS / 4);
	});
});
