// Every setter of every node of the corpus, read and built, on every grammar
// and in both storages: a draft that assigns a slot a value makes the structure
// and the text the direct setter makes from it, and refuses what it refuses.
// The values are the slot's own and those other nodes of the kind hold in it,
// so a value of another arm of a choice is among them. A built tree is released
// once it was visited, so the values it gives later nodes are read from copies
// of their holders. A draft exposes list groups structurally and reads each other slot
// as the accessor does, but for a kind id in a slot that can hold a node, which
// it reads as an object of that kind: every slot the corpus shows holding a node
// does so throughout. A list taken apart and put back one item at a time is
// the list it was, a comment set on a slot's child is the one the child's own
// `$trivia` sets, and no edit changes the node it is of. A few nodes stand for
// each slot, and for the comments a few for each kind of child too. The direct
// comment comes last: it goes on the child the node and its copy share. A list's
// trailing choice is compared where it has two items or more: where one item
// always spells its separator, the direct setter of a node read into object
// storage takes a choice against it that every builder refuses.
//
// A draft's child with a new comment is a copy printed from its slots, where
// the child the direct setter shares keeps its source: no kind prints other
// tokens from its slots than its source has.
import { afterAll, describe, expect, it, vi } from 'vitest';
import { isNode, snapshotOf } from '@sittir/common/utils';
import { FULL_PIPELINE_TIMEOUT } from '@sittir/model/timeouts';
import { structureOf } from '../../../examples/helpers.ts';

vi.mock('@sittir/common', async (original) => {
	const real = await original<typeof import('@sittir/common')>();
	const createEngine = (language: never, options: object): unknown => real.createEngine(language, { ...options, verifyStructure: 'compileTimeOnly' });
	return { ...real, createEngine };
});

const { disposeNativeEngines, loadCorpusEntries, loadNativeEngine, loadStorageKindNameFromId, useValidationNodeStorage } = await import('../src/validate/common.ts');
const { validateFactoryStorage } = await import('../src/validate/factory-storage.ts');

const EXAMPLES = 3;
const REFUSED = 'refused';
const UNRENDERED = 'does not render';

type Call = (...args: unknown[]) => unknown;
type View = { readonly $type: number; readonly $with?: Readonly<Record<string, Call>> } & Readonly<Record<string, unknown>>;

type SidedDraft = { readonly $trivia: { leading: readonly unknown[] } };
type Sided = { readonly $trivia: { leading(): readonly unknown[]; with?(sides: object): unknown }; $update(callback: (draft: SidedDraft) => void): void };

const items = (value: unknown): readonly unknown[] | undefined => (typeof value === 'object' && value !== null && Symbol.iterator in value ? [...(value as Iterable<unknown>)] : undefined);

const isListItems = (view: View, name: string): boolean => name === 'items' && Symbol.iterator in view;

function assign(draft: any, view: View, name: string, value: unknown): void {
	if (isListItems(view, name)) draft.splice(0, draft.length, ...(value as readonly unknown[]));
	else draft[name] = value;
}

function storedItems(view: View): readonly unknown[] | undefined {
	for (const name of Object.keys(view.$with ?? {})) {
		const read = view[name];
		if (typeof read !== 'function' || read.length !== 0) continue;
		const held = items(read.call(view));
		if (held !== undefined) return held;
	}
	return undefined;
}

const shape = (value: unknown, kindIds: 'as they are' | 'as objects' = 'as they are'): string => {
	const list = items(value);
	const kind = typeof value === 'object' && value !== null && '$type' in value ? `kind ${String(value.$type)}` : undefined;
	if (list?.length === 0) return 'no items';
	if (list !== undefined) {
		const structural = isNode(value) && '$with' in value ? storedItems(value as unknown as View) : undefined;
		return `${kind ?? 'array'} of ${list.length}: ${(structural ?? list).map((item) => shape(item, kindIds)).join(', ')}`;
	}
	return kind ?? (typeof value === 'number' && kindIds === 'as objects' ? `kind ${value}` : (JSON.stringify(value) ?? 'undefined'));
};

const COMMENTS: Readonly<Record<string, string>> = { rust: '/* c */', python: '# c', typescript: '/* c */', go: '/* c */', java: '/* c */', csharp: '/* c */' };

const sorted = (_: string, value: unknown): unknown =>
	value !== null && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value;
const withoutComments = (key: string, value: unknown): unknown => (key === '$trivia' ? undefined : sorted(key, value));
const unspaced = (made: string): string => made.replace(/\s+/g, '');

type Donor = (view: View, name: string, own: unknown) => unknown;

const itself: Donor = (_view, _name, own) => own;

const inCopy: Donor = (view, name, own) => {
	const copy = (view as any).$withEdits((draft: any) => assign(draft, view, name, own)) as unknown as View;
	expect(copy).not.toBe(view);
	const read = copy[name];
	return typeof read === 'function' ? (read as () => unknown).call(copy) : read;
};

class Edits {
	readonly differ = new Map<string, string>();
	readonly #seen = new Map<string, number>();
	readonly #render: (node: unknown) => string;
	readonly #kindName: (kind: number) => string | undefined;
	readonly #comment: string | undefined;
	readonly #donor: Donor;
	readonly #donors = new Map<string, unknown[]>();
	readonly #holdNodes = new Set<string>();
	readonly #kindIdsRead = new Map<string, Set<string>>();
	compared = 0;

	constructor(render: (node: unknown) => string, kindName: (kind: number) => string | undefined, comment: string | undefined, donor: Donor) {
		this.#comment = comment;
		this.#donor = donor;
		this.#render = render;
		this.#kindName = kindName;
	}

	visit(view: View, at: string, out: Set<object> = new Set()): void {
		if (out.has(view)) return;
		out.add(view);
		for (const [name, set] of Object.entries(view.$with ?? {})) if (typeof set === 'function') this.#compare(view, name, set, at);
		for (const name of Object.keys(view.$with ?? {})) {
			const read = view[name];
			const held = typeof read === 'function' && read.length === 0 ? (read as () => unknown).call(view) : undefined;
			for (const child of [held, ...(items(held) ?? [])]) if (isNode(child)) this.visit(child as unknown as View, at, out);
		}
	}

	#compare(view: View, name: string, set: Call, at: string): void {
		const accessor = view[name];
		if (typeof accessor === 'function' ? accessor.length !== 0 : name !== 'delimiter' || items(view)!.length < 2) return;
		const slot = `${this.#kindName(view.$type) ?? view.$type}.${name}`;
		const own = typeof accessor === 'function' ? (accessor as () => unknown).call(view) : accessor;
		const list = items(own);
		if (list === undefined ? isNode(own) : list.some((item) => isNode(item))) this.#holdNodes.add(slot);
		const isExample = this.#isExample(slot);
		if (isExample) this.#compareEdits(view, name, set, own, slot, at);
		if (isNode(own) && '$trivia' in own && (this.#isExample(`a ${this.#kindName(own.$type)}`) || isExample)) this.#compareComment(view, name, set, own, slot, at);
	}

	#isExample(of: string): boolean {
		const seen = this.#seen.get(of) ?? 0;
		this.#seen.set(of, seen + 1);
		return seen < EXAMPLES;
	}

	#compareEdits(view: View, name: string, set: Call, own: unknown, slot: string, at: string): void {
		this.compared++;
		const list = items(own);
		const before = this.#made(view);
		let read = 'nothing';
		(view as any).$withEdits((draft: any) => void (read = shape(isListItems(view, name) ? [...draft] : draft[name])));
		const [ids, objects] = [shape(own), shape(own, 'as objects')];
		if (read !== ids && read !== objects) this.#differs(`${slot} read`, at, read, ids);
		if (ids !== objects) this.#kindIdsRead.set(slot, (this.#kindIdsRead.get(slot) ?? new Set()).add(read === ids ? 'ids' : 'objects'));
		const kept = this.#assigned(view, name, set, own, slot, at);
		for (const donor of this.#donors.get(slot) ?? []) this.#assigned(view, name, set, donor, `${slot} from another node`, at);
		if (own !== undefined) this.#donors.set(slot, [...(this.#donors.get(slot) ?? []), this.#donor(view, name, own)]);
		if (list !== undefined && list.length > 0) {
			const again = this.#outcome(() =>
				(view as any).$withEdits((draft: any) => {
					const held: unknown[] = isListItems(view, name) ? draft : draft[name];
					const taken = held.splice(0);
					for (const item of taken) held.push(item);
				})
			);
			const reference = kept.startsWith(REFUSED) ? before : kept;
			if (unspaced(again) !== unspaced(reference)) this.#differs(`${slot} item by item`, at, again, reference);
		}
		if (this.#made(view) !== before) this.differ.set(`${slot} input`, at);
	}

	#compareComment(view: View, name: string, set: Call, own: unknown, slot: string, at: string): void {
		const comment = this.#comment;
		if (comment === undefined) return;
		const before = this.#made(view);
		const madeWithComment = (edit: () => unknown): string =>
			this.#outcome(edit, (node) => `${JSON.stringify([structureOf(snapshotOf(node as object)), (node as Record<string, () => Sided>)[name]!().$trivia.leading().map(String)], withoutComments)}\n${this.#render(node)}`);
		const sided = madeWithComment(() => (view as any).$withEdits((draft: any) => void ((draft as Record<string, SidedDraft>)[name]!.$trivia.leading = [comment])));
		if (this.#made(view) !== before) this.differ.set(`${slot} input`, at);
		const direct = madeWithComment(() => {
			const { $trivia } = own as Partial<Sided>;
			if ($trivia?.with !== undefined) return set.call(view.$with, $trivia.with({ leading: [comment] }));
			const copy = set.call(view.$with, own) as Record<string, () => Sided>;
			copy[name]!().$update((draft: any) => {
				draft.$trivia.leading = [comment];
			});
			return copy;
		});
		if (unspaced(sided) !== unspaced(direct) && !(sided.startsWith(REFUSED) && direct.startsWith(REFUSED))) this.#differs(`${slot} comment`, at, sided, direct);
	}

	readBothWays(): string[] {
		return [...this.#kindIdsRead].filter(([slot, read]) => read.size > 1 || (read.has('ids') && this.#holdNodes.has(slot))).map(([slot]) => slot);
	}

	#assigned(view: View, name: string, set: Call, value: unknown, label: string, at: string): string {
		const list = items(value);
		const whole = list === undefined || isNode(value) ? this.#outcome(() => set.call(view.$with, value)) : REFUSED;
		const direct = whole.startsWith(REFUSED) && list !== undefined ? this.#outcome(() => set.apply(view.$with, [...list])) : whole;
		const assigned = this.#outcome(() => (view as any).$withEdits((draft: any) => assign(draft, view, name, value)));
		if (assigned !== direct && !(assigned.startsWith(REFUSED) && direct.startsWith(REFUSED))) this.#differs(label, at, assigned, direct);
		return direct;
	}

	#differs(label: string, at: string, draft: string, direct: string): void {
		this.differ.set(label, `${at}\n  draft:  ${draft.slice(0, 900)}\n  direct: ${direct.slice(0, 900)}`);
	}

	#outcome(edit: () => unknown, show = (node: unknown): string => this.#made(node)): string {
		try {
			return show(edit());
		} catch (error) {
			return `${REFUSED}: ${(error as Error).message}`;
		}
	}

	#made(node: unknown): string {
		return `${JSON.stringify(structureOf(snapshotOf(node as object)), sorted)}\n${this.#render(node)}`;
	}
}

const rendering =
	(engine: { render(node: never): { toString(): string } }) =>
	(node: unknown): string => {
		try {
			return String(engine.render(node as never));
		} catch (error) {
			return `${UNRENDERED}: ${(error as Error).message}`;
		}
	};

async function editsOf(grammar: string, engine: object, donor: Donor): Promise<Edits> {
	const names = await loadStorageKindNameFromId(grammar);
	return new Edits(rendering(engine as never), (kind) => names(kind), COMMENTS[grammar], donor);
}

function expectAgreement(edits: Edits): void {
	expect(edits.compared).toBeGreaterThan(0);
	expect(Object.fromEntries(edits.differ)).toEqual({});
	expect(edits.readBothWays()).toEqual([]);
}

describe.each(['object', 'arena'] as const)('in %s storage', (storage) => {
	afterAll(disposeNativeEngines);

	describe.each(['rust', 'typescript', 'python', 'go', 'java', 'csharp', 'regex', 'scm'])('a draft edit of the %s corpus', (grammar) => {
		it(
			'of a node read from source makes what the direct setter makes',
			async () => {
				useValidationNodeStorage(storage);
				const engine = await loadNativeEngine(grammar);
				const edits = await editsOf(grammar, engine, itself);
				for (const { name, source } of await loadCorpusEntries(grammar)) edits.visit(engine.parse(source) as never, name);
				expectAgreement(edits);
			},
			FULL_PIPELINE_TIMEOUT
		);

		it(
			'of a built node makes what the direct setter makes',
			async () => {
				useValidationNodeStorage(storage);
				const engine = await loadNativeEngine(grammar);
				const edits = await editsOf(grammar, engine, inCopy);
				await validateFactoryStorage(grammar, 'native', { onBuilt: (built, at) => edits.visit(built as never, at.entry) });
				expectAgreement(edits);
			},
			FULL_PIPELINE_TIMEOUT
		);
	});
});
