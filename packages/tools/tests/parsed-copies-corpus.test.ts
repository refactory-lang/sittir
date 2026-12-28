// An edit copies the parts it keeps of a parsed node, so that no two trees
// share a record. Over every node of every grammar's corpus, in both storages,
// each part an edit of the node copied prints what the part it was made from
// does: in a source as written, in one whose lines end `\r\n`, in one cut short
// so that some of it does not parse, and once comments were written in place
// beside some of the nodes, with those that stood there kept. A comment written
// to one of the two afterwards leaves the other as it was, and the same comment
// written to both makes them print the same again and hold the same comments,
// whether it stands before the kept ones, after them, or the kept ones are
// given back alone. And an edit that copies the parts it keeps prints what the
// same edit that leaves them where they are does.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { allGrammars } from '@sittir/codegen/grammars';
import { FULL_PIPELINE_TIMEOUT } from '@sittir/model/timeouts';
import { loadCorpusEntries, loadStorageKindNameFromId } from '../src/validate/common.ts';
import { languageByName } from '../src/languages.ts';

type Read = () => unknown;
type Entries = (...entries: readonly unknown[]) => readonly unknown[];
type SidedDraft = { readonly $trivia: { leading(): readonly unknown[]; with(sides: { readonly leading: readonly unknown[] }): unknown } };
type Node = {
	readonly $type: number;
	readonly $with?: object;
	readonly $trivia?: { readonly leading?: Entries; readonly inner?: Entries };
	readonly $update: (callback: (draft: SidedDraft) => void) => void;
} & Readonly<Record<string, unknown>>;
type Edit = (node: Node, callback: (draft: Record<string, unknown>) => void) => unknown;
type Path = readonly (readonly [slot: string, item: number | undefined])[];

const copied: Edit = (node, callback) => (node.$withEdits as (callback: unknown) => unknown)(callback);
const updated: Edit = (node, callback) => node.$update(callback as never);

const EXAMPLES = 2;
const LONE_LIST = '$update: this list stands alone';
const COMMENTS: Readonly<Record<string, string>> = { csharp: '/* n */', go: '/* n */', java: '/* n */', python: '# n', rust: '/* n */', scm: '; n', typescript: '/* n */' };

const FORMS: readonly ((note: unknown, own: readonly unknown[]) => readonly unknown[])[] = [
	(note, own) => [note, ...own],
	(note, own) => [...own, note],
	(note, own) => (own.length === 0 ? [note] : own)
];

const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && typeof (value as { $type?: unknown }).$type === 'number';
const itemsOf = (value: unknown): readonly unknown[] | undefined => (typeof value === 'object' && value !== null && Symbol.iterator in value ? [...(value as Iterable<unknown>)] : undefined);
const slotsOf = (node: Node): readonly string[] => Object.keys(node.$with ?? {}).filter((name) => typeof node[name] === 'function' && (node[name] as Read).length === 0);
const heldIn = (node: Node, slot: string): unknown => (node[slot] as Read).call(node);
const refusal = (run: () => unknown): string | undefined => {
	try {
		run();
		return undefined;
	} catch (error) {
		return (error as Error).message;
	}
};

function* partsOf(node: Node): Generator<readonly [slot: string, item: number | undefined, part: Node]> {
	for (const slot of slotsOf(node)) {
		const held = heldIn(node, slot);
		if (isNode(held)) yield [slot, undefined, held];
		for (const [n, item] of (itemsOf(held) ?? []).entries()) if (isNode(item)) yield [slot, n, item];
	}
}

function* nodesOf(node: Node, path: Path = []): Generator<readonly [node: Node, path: Path]> {
	yield [node, path];
	for (const [slot, item, part] of partsOf(node)) yield* nodesOf(part, [...path, [slot, item]]);
}

const nodeAt = (root: Node, path: Path): Node =>
	path.reduce((node, [slot, item]) => {
		const held = heldIn(node, slot);
		return (item === undefined ? held : itemsOf(held)![item]) as Node;
	}, root);

const assign = (slot: string, own: unknown) => (draft: Record<string, unknown>): void => {
	draft[slot] = isNode(own) ? own : (itemsOf(own) ?? own);
};

interface Source {
	readonly how: string;
	readonly text: string;
	readonly notes: boolean;
}

const sourcesOf = (text: string): readonly Source[] => [
	{ how: 'as written', text, notes: false },
	{ how: 'with \\r\\n', text: text.replaceAll('\n', '\r\n'), notes: false },
	{ how: 'cut short', text: text.slice(0, Math.ceil((text.length * 2) / 3)), notes: false },
	{ how: 'with comments written', text, notes: true },
	{ how: 'cut short, with comments written', text: text.slice(0, Math.ceil((text.length * 2) / 3)), notes: true }
];

describe.each(allGrammars())('the %s corpus', (grammar) => {
	it.each(['object', 'arena'] as const)(
		'has no node whose copied parts print otherwise than the parts they were made from, in %s storage',
		async (nodeStorage) => {
			using engine = await createEngine(await languageByName(grammar), { nodeStorage });
			const kindName = await loadStorageKindNameFromId(grammar);
			const comment = COMMENTS[grammar];
			const noteOf = (): unknown => (engine.parse(comment!) as unknown as Node).$trivia!.inner!()[0];
			const written = (node: Node, note: unknown, form: number): string | undefined => refusal(() => node.$update((draft) => void draft.$trivia.with({ leading: FORMS[form % FORMS.length]!(note, draft.$trivia.leading()) })));
			const shown = (node: Node): string => [String(node), ...node.$trivia!.leading!().map(String)].join('\n--\n');
			const parsed = ({ text, notes }: Source, at: number): Node | undefined => {
				let root: Node;
				try {
					root = engine.parse(text) as unknown as Node;
				} catch {
					return undefined;
				}
				if (!notes || comment === undefined) return root;
				const note = noteOf();
				for (const [n, [, path]] of [...nodesOf(root)].entries()) if (n % 5 === at % 5) written(nodeAt(root, path), note, n);
				return root;
			};
			const differ = new Map<string, string>();
			const seen = new Map<string, number>();
			const counts = { parts: 0, edits: 0, written: 0 };
			const compareWritten = (tree: Node, path: Path, slot: string, label: string): void => {
				if (comment === undefined) return;
				const node = nodeAt(tree, path);
				const copy = copied(node, assign(slot, heldIn(node, slot))) as Node;
				const partAt = (holder: Node, at: number): Node => [...partsOf(holder)][at]![2];
				const note = noteOf();
				for (const at of [...partsOf(node)].keys()) {
					const part = (): Node => partAt(nodeAt(tree, path), at);
					const before = String(copy);
					const form = counts.written;
					if (written(part(), note, form) !== undefined) continue;
					counts.written++;
					const after = String(copy);
					if (after !== before) differ.set(`copy after a comment on its original, ${label}`, `${JSON.stringify(after)}, was ${JSON.stringify(before)}`);
					const refused = written(partAt(copy, at), note, form);
					if (refused?.startsWith(LONE_LIST) === true) continue;
					const [one, two] = [refused ?? shown(partAt(copy, at)), shown(part())];
					if (one !== two) differ.set(`copy given the comment of its original, ${label}`, `${JSON.stringify(one)}, not ${JSON.stringify(two)}`);
				}
			};
			for (const [n, entry] of loadCorpusEntries(grammar).entries()) {
				for (const source of sourcesOf(entry.source)) {
					const root = parsed(source, n);
					if (root === undefined) continue;
					for (const [node, path] of nodesOf(root)) {
						let compared = false;
						for (const slot of slotsOf(node)) {
							const own = heldIn(node, slot);
							if (own === undefined) continue;
							const label = `${kindName(node.$type) ?? node.$type}.${slot} ${source.how}`;
							const example = seen.get(label) ?? 0;
							seen.set(label, example + 1);
							if (compared && example >= EXAMPLES) continue;
							let copy: Node | undefined;
							const refused = refusal(() => (copy = copied(node, assign(slot, own)) as Node));
							if (example < EXAMPLES) {
								const tree = parsed(source, n)!;
								const other = nodeAt(tree, path);
								const kept = refusal(() => updated(other, assign(slot, heldIn(other, slot))));
								const [one, two] = [refused ?? String(copy), kept ?? String(nodeAt(tree, path))];
								counts.edits++;
								if (one !== two) differ.set(`edit of ${label}`, `${entry.name}: ${JSON.stringify(one)}, in place ${JSON.stringify(two)}`);
							}
							if (copy === undefined) continue;
							compared = true;
							if (example < EXAMPLES) compareWritten(parsed(source, n)!, path, slot, label);
							const made = [...partsOf(copy)];
							for (const [at, [name, , part]] of [...partsOf(node)].entries()) {
								counts.parts++;
								const [want, got] = [String(part), String(made[at]?.[2])];
								if (got !== want) differ.set(`${kindName(part.$type) ?? part.$type} in ${name} after ${label}`, `${entry.name}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);
							}
						}
					}
				}
			}
			expect(counts.parts).toBeGreaterThan(0);
			expect(counts.edits).toBeGreaterThan(0);
			expect(counts.written > 0).toBe(comment !== undefined);
			expect(Object.fromEntries(differ)).toEqual({});
		},
		FULL_PIPELINE_TIMEOUT
	);
});
