// Run with `node --expose-gc --import tsx`: prints one JSON line reporting, per
// storage and per case, how many of the trees keep alive a view that nothing
// but the case's kept value could hold. The control keeps the root that cached
// the view, so it keeps every one, which shows that the count tells the two
// apart. `replaced` reports the same for the read an update replaced whole,
// once the tree has rendered: in object storage by its tree's token, in arena
// storage by whether its root's record still holds a count; `released` is its
// control, the same once the updated tree is released too. `errors` reports it
// for a root that is one ERROR and got a comment beside it. `edited` reports the
// same for the read whose function a changed copy was made from, every slot of
// the copy built, once the read is released, and `unreleased` is its control,
// the same while the read is kept. `noted` reports how
// many roots that were updated and then released or placed an open scope still
// has a note of, by the start each had before its update. A child process,
// because a collection can only be forced under `--expose-gc`.
import rust, { type RustAPI } from '../../../rust/src/index.ts';
import type { Engine } from '@semmetree/types';
import { dataOf } from '../../src/handle.ts';
import { recordOf } from '../../src/record-view.ts';
import { treeTokenOf } from '../../src/tree-token.ts';

if (typeof globalThis.gc !== 'function') throw new Error('run with --expose-gc');
const collect = globalThis.gc;

/* eslint-disable @typescript-eslint/no-explicit-any */
type Case = (root: any) => { readonly kept: unknown; readonly dropped: object };

const TREES = 4;
const ROUNDS = 12;
const rename = (node: any, name: string): void => node.$update((draft: any) => void (draft.name = name));

const CASES: Readonly<Record<string, Case>> = {
	control: (root) => ({ kept: root, dropped: root.statements()[1] }),
	'a view, of its root': (root) => ({ kept: root.statements()[0], dropped: root }),
	'a view, of what was read beside it': (root) => ({ kept: root.statements()[0], dropped: root.statements()[1] }),
	'an updated root, of the views it replaced': (root) => {
		const dropped = root.statements()[1];
		rename(root.statements()[0], 'z');
		return { kept: [root, root.statements()], dropped };
	},
	'a changed copy, of what the root it was made from was read as': (root) => ({ kept: root.$with.statements(...root.statements()), dropped: root.$tree?.arena === undefined ? (dataOf(root) as { readonly _statements: object[] })._statements : root }),
	'a view of an updated root, of the views it replaced': (root) => {
		const dropped = root.statements()[1];
		for (const name of ['x', 'y', 'z']) rename(root.statements()[0], name);
		return { kept: root.statements()[0], dropped };
	}
};

const tick = (): Promise<unknown> => new Promise((resolve) => setTimeout(resolve, 5));

async function stillAlive(cases: readonly { readonly alive: () => boolean }[]): Promise<number> {
	let alive = cases.length;
	for (let round = 0; round < ROUNDS && alive > 0; round++) {
		await tick();
		collect();
		await tick();
		alive = cases.filter((made) => made.alive()).length;
	}
	return alive;
}

function readHeld(root: any): () => boolean {
	const { arena } = root.$tree ?? {};
	if (arena === undefined) {
		const token = new WeakRef(treeTokenOf(root)!);
		return () => token.deref() !== undefined;
	}
	const at = recordOf(root);
	return () => {
		try {
			arena.refuseReleasedRead(at, arena.allocationOf(at));
			return true;
		} catch {
			return false;
		}
	};
}

function editedRead(root: any, keep: boolean): { readonly kept: unknown; readonly alive: () => boolean } {
	const alive = readHeld(root);
	const edited = root.statements()[0].$withEdits((draft: any, build: any) => {
		draft.name = 'n';
		draft.parameters = build.parameters();
		draft.body = build.block();
	});
	if (String(edited) !== 'fn n() {}') throw new Error(`the changed copy rendered ${String(edited)}`);
	if (!keep) root[Symbol.dispose]();
	return { kept: keep ? [edited, root] : edited, alive };
}

function replacedRead(root: any, keep: boolean): { readonly kept: unknown; readonly alive: () => boolean } {
	const alive = readHeld(root);
	root.$update((draft: any, build: any) => void (draft.statements = [build.functionItem({ name: 'n' })]));
	if (String(root) !== 'fn n() {}\n') throw new Error(`the updated tree rendered ${String(root)}`);
	if (!keep) root[Symbol.dispose]();
	return { kept: keep ? root : undefined, alive };
}

const UNPARSED = 'impl A {\n  const default fn b() {\n    // c';

function changedError(root: any): { readonly kept: unknown; readonly alive: () => boolean } {
	const alive = readHeld(root);
	root.$update((draft: any) => void (draft.$trivia.trailing = ['// d']));
	if (String(root) !== `${UNPARSED}\n// d\n`) throw new Error(`the changed ERROR rendered ${String(root)}`);
	return { kept: root, alive };
}

const counted: Record<string, Record<string, number>> = {};
const replaced: Record<string, number> = {};
const noted: Record<string, number> = {};
const UNRELATED = 3000;
const released: Record<string, number> = {};
const errors: Record<string, number> = {};
const edited: Record<string, number> = {};
const unreleased: Record<string, number> = {};
for (const nodeStorage of ['object', 'arena'] as const) {
	const engine: Engine<RustAPI> = await rust.createEngine({ nodeStorage });
	counted[nodeStorage] = {};
	for (const [name, made] of Object.entries(CASES)) {
		const cases = Array.from({ length: TREES }, () => {
			const { kept, dropped } = made(engine.parse('fn a() {}\nfn b() {}\n'));
			const view = new WeakRef(dropped);
			return { kept, alive: () => view.deref() !== undefined };
		});
		counted[nodeStorage][name] = await stillAlive(cases);
		if (cases.some(({ kept }) => kept === undefined)) throw new Error(`${name} kept nothing`);
	}
	const updated = (keep: boolean): ReturnType<typeof replacedRead>[] => Array.from({ length: TREES }, () => replacedRead(engine.parse('fn a() {}\nfn b() {}\n'), keep));
	const kept = updated(true);
	replaced[nodeStorage] = await stillAlive(kept);
	if (kept.some((made) => made.kept === undefined)) throw new Error('an updated root was not kept');
	released[nodeStorage] = await stillAlive(updated(false));
	const unparsed = Array.from({ length: TREES }, () => changedError(engine.parse(UNPARSED)));
	errors[nodeStorage] = await stillAlive(unparsed);
	if (unparsed.some((made) => made.kept === undefined)) throw new Error('a changed ERROR root was not kept');
	const changed = (keep: boolean): ReturnType<typeof editedRead>[] => Array.from({ length: TREES }, () => editedRead(engine.parse('fn a() {}\nfn b() {}\n'), keep));
	for (const [counts, copies] of [[edited, changed(false)], [unreleased, changed(true)]] as const) {
		counts[nodeStorage] = await stillAlive(copies);
		if (copies.some((copy) => copy.kept === undefined)) throw new Error('a changed copy was not kept');
	}
	{
		using _scope = engine.scope();
		const built = (): any => engine.build.functionItem({ name: engine.build.identifier('f'), parameters: engine.build.parameters(), body: engine.build.block() });
		const holders: unknown[] = [];
		const starts = Array.from({ length: 2 * TREES }, (_, n) => {
			const root = built();
			const start = new WeakRef(root.$link);
			rename(root, 'z');
			if (n % 2 === 0) root[Symbol.dispose]();
			else holders.push(engine.build.block({ statements: [root as rust.FunctionItem.Bound] }));
			return { alive: () => start.deref() !== undefined };
		});
		for (let n = 0; n < UNRELATED; n++) built()[Symbol.dispose]();
		noted[nodeStorage] = await stillAlive(starts);
		if (holders.length !== TREES) throw new Error('the placed roots were not kept');
	}
}
console.log(JSON.stringify({ trees: TREES, counted, replaced, released, errors, edited, unreleased, noted }));
