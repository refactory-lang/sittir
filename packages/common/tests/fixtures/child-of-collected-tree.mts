// Run with `node --expose-gc --import tsx`: prints one JSON line reporting, for
// a built, an edited and a parsed tree of object storage, what a child kept
// from it does once the tree's root is dropped and a collection has run. The
// control keeps the root, so its data stays, which shows that the count tells
// the two apart. Within the run that made the tree the first `$update` through
// the child goes through, and the second is refused, because the first replaced
// what the child shows. A child process, because a collection can only be forced under
// `--expose-gc`.
import rust from '../../../rust/src/index.ts';
import { dataOf } from '../../src/handle.ts';
import { updateDraft } from '../../src/with-draft.ts';

if (typeof globalThis.gc !== 'function') throw new Error('run with --expose-gc');
const collect = globalThis.gc;

/* eslint-disable @typescript-eslint/no-explicit-any */
const TREES = 4;
const ROUNDS = 12;
const SOURCE = 'fn a() {\n    one;\n    two;\n}\n';
const engine: any = await rust.createEngine({ nodeStorage: 'object' });
const { build } = engine;

const statement = (name: string): any => build.expressionStatement.terminated(build.identifier(name));
const edited = (): any => engine.parse(SOURCE).statements()[0].$with.name(build.identifier('b'));
const trees: Readonly<Record<string, () => { readonly root: any; readonly child: any }>> = {
	built: () => {
		const root = build.functionItem({ name: build.identifier('a'), parameters: build.parameters(), body: build.block({ statements: [statement('one'), statement('two')] }) });
		return { root, child: root.body() };
	},
	edited: () => {
		const root = edited();
		return { root, child: root.body() };
	},
	parsed: () => {
		const root = engine.parse(SOURCE);
		return { root, child: root.statements()[0].body() };
	}
};

const change = (child: any): void => updateDraft(child, (draft: any, builders: any) => void draft.statements.push(builders.expressionStatement.terminated(builders.identifier('three'))));
const refusal = (child: any): string => {
	try {
		change(child);
		return 'updated';
	} catch (error) {
		return (error as Error).message;
	}
};
const flat = (node: unknown): string => String(node).replace(/\s+/g, ' ').trim();
const tick = (): Promise<unknown> => new Promise((resolve) => setTimeout(resolve, 5));

async function alive(data: readonly WeakRef<object>[]): Promise<number> {
	let left = data.length;
	for (let round = 0; round < ROUNDS && left > 0; round++) {
		await tick();
		collect();
		await tick();
		left = data.filter((each) => each.deref() !== undefined).length;
	}
	return left;
}

const report: Record<string, unknown> = {};
for (const [name, make] of Object.entries(trees)) {
	const kept = (keepsRoot: boolean): { readonly child: any; readonly root: any; readonly data: WeakRef<object> }[] =>
		Array.from({ length: TREES }, () => {
			const { root, child } = make();
			return { child, root: keepsRoot ? root : undefined, data: new WeakRef(dataOf(root)) };
		});
	const children = kept(false);
	const roots = kept(true);
	const left = await alive(children.map(({ data }) => data));
	const held = await alive(roots.map(({ data }) => data));
	const inOneRun = (): readonly string[] => {
		const { child } = make();
		collect();
		collect();
		return [refusal(child), refusal(child)];
	};
	report[name] = {
		left,
		held,
		reads: [...new Set(children.map(({ child }) => `${flat(child)} ${flat(child.statements()[1])}`))],
		refused: [...new Set(children.map(({ child }) => refusal(child)))],
		updated: [...new Set(roots.map(({ root, child }) => `${refusal(child)}: ${flat(root)}`))],
		inOneRun: inOneRun()
	};
}
engine.dispose();
console.log(JSON.stringify({ trees: TREES, report }));
