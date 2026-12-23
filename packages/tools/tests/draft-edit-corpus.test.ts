// Every setter of every node of the corpus, read and built, on every grammar
// and in both storages: a draft that assigns a slot a value makes the structure
// and the text the direct setter makes from it, and refuses what it refuses.
// The values are the slot's own and those other nodes of the kind hold in it,
// so a value of another arm of a choice is among them. A draft reads each slot
// as the accessor does, but for a kind id in a slot that can hold a node, which
// it reads as an object of that kind: every slot the corpus shows holding a node
// does so throughout. A list taken apart and put back one item at a time is
// the list it was, a comment set on a slot's child is the one the child's own
// `$trivia` sets, and no edit changes the node it is of. The direct comment
// comes last: it goes on the child the node and its copy share. A list's
// trailing choice is compared where it has two items or more: where one item
// always spells its separator, the direct setter of a node read into object
// storage takes a choice against it that every builder refuses.
//
// `BROKEN_SETTERS` names the slots whose direct setter makes a node of no form
// of its kind: it clears a filled arm for an empty list of another, leaves a
// choice half filled, or puts a keyword in a wrapper that cannot hold it. A
// draft keeps the arm, refuses, or puts the keyword in the slot.
//
// `REPRINTED` names the kinds that print other tokens from their slots than
// their source has: `base_list` reads none of its types, and a body always
// prints its optional `;`. A draft's child with a new comment is a copy printed
// from its slots, where the child the direct setter shares keeps its source.
import { afterAll, describe, expect, it, vi } from 'vitest';
import { isNode, snapshotOf } from '@sittir/common/utils';
import { FULL_PIPELINE_TIMEOUT } from '@sittir/model/timeouts';
import { withDraft } from '../../common/src/with-draft.ts';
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

type Sided = { readonly $trivia: { leading(...entries: unknown[]): unknown; with(sides: object): void } };

const items = (value: unknown): readonly unknown[] | undefined => (typeof value === 'object' && value !== null && Symbol.iterator in value ? [...(value as Iterable<unknown>)] : undefined);

const shape = (value: unknown, kindIds: 'as they are' | 'as objects' = 'as they are'): string => {
	const list = items(value);
	const kind = typeof value === 'object' && value !== null && '$type' in value ? `kind ${String(value.$type)}` : undefined;
	if (list?.length === 0) return 'no items';
	if (list !== undefined) return `${kind ?? 'array'} of ${list.length}: ${list.map((item) => shape(item, kindIds)).join(', ')}`;
	return kind ?? (typeof value === 'number' && kindIds === 'as objects' ? `kind ${value}` : (JSON.stringify(value) ?? 'undefined'));
};

const BROKEN_SETTERS: Readonly<Record<string, readonly string[]>> = {
	go: ['field_declaration.names', 'field_declaration.type'],
	csharp: ['calling_convention.callingConventionArm', 'interpolated_string_expression.interpolatedRawStringContents', 'interpolated_string_expression.interpolatedVerbatimStringContents']
};

const REPRINTED: Readonly<Record<string, readonly string[]>> = { csharp: ['base_list', 'declaration_list_body_with_body'] };

const COMMENTS: Readonly<Record<string, string>> = { rust: '/* c */', python: '# c', typescript: '/* c */', go: '/* c */', java: '/* c */', csharp: '/* c */' };

const structureIn = (made: string): string => made.slice(0, made.indexOf('\n'));
const textIn = (made: string): string => made.slice(made.indexOf('\n') + 1);
const textless = (made: string): boolean => textIn(made) === '' || textIn(made).startsWith(UNRENDERED);

const sorted = (_: string, value: unknown): unknown =>
	value !== null && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value;
const unspaced = (made: string): string => made.replace(/\s+/g, '');

class Edits {
	readonly differ = new Map<string, string>();
	readonly #seen = new Map<string, number>();
	readonly broken = new Set<string>();
	readonly reprinted = new Set<string>();
	readonly #render: (node: unknown) => string;
	readonly #kindName: (kind: number) => string | undefined;
	readonly #comment: string | undefined;
	readonly #donors = new Map<string, unknown[]>();
	readonly #holdNodes = new Set<string>();
	readonly #kindIdsRead = new Map<string, Set<string>>();
	compared = 0;

	constructor(render: (node: unknown) => string, kindName: (kind: number) => string | undefined, comment: string | undefined) {
		this.#comment = comment;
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
		const seen = this.#seen.get(slot) ?? 0;
		if (seen === EXAMPLES) return;
		this.#seen.set(slot, seen + 1);
		this.compared++;
		const before = this.#made(view);
		let read = 'nothing';
		withDraft(view as never, (draft) => void (read = shape((draft as Record<string, unknown>)[name])));
		const [ids, objects] = [shape(own), shape(own, 'as objects')];
		if (read !== ids && read !== objects) this.#differs(`${slot} read`, at, read, ids);
		if (ids !== objects) this.#kindIdsRead.set(slot, (this.#kindIdsRead.get(slot) ?? new Set()).add(read === ids ? 'ids' : 'objects'));
		const kept = this.#assigned(view, name, set, own, slot, slot, at);
		for (const donor of this.#donors.get(slot) ?? []) this.#assigned(view, name, set, donor, slot, `${slot} from another node`, at);
		if (own !== undefined) this.#donors.set(slot, [...(this.#donors.get(slot) ?? []), own]);
		if (list !== undefined && list.length > 0) {
			const again = this.#outcome(() =>
				withDraft(view as never, (draft) => {
					const held = (draft as Record<string, unknown[]>)[name]!;
					const taken = held.splice(0);
					for (const item of taken) held.push(item);
				})
			);
			const reference = kept.startsWith(REFUSED) ? before : kept;
			if (unspaced(again) !== unspaced(reference)) this.#differs(`${slot} item by item`, at, again, reference);
		}
		const comment = isNode(own) && '$trivia' in own ? this.#comment : undefined;
		const sided = comment === undefined ? '' : this.#outcome(() => withDraft(view as never, (draft) => (draft as Record<string, Sided>)[name]!.$trivia.with({ leading: [comment] })));
		if (this.#made(view) !== before) this.differ.set(`${slot} input`, at);
		if (comment === undefined) return;
		const direct = this.#outcome(() => {
			const copy = set.call(view.$with, own) as Record<string, () => Sided>;
			copy[name]!().$trivia.leading(comment);
			return copy;
		});
		if (unspaced(sided) === unspaced(direct) || (sided.startsWith(REFUSED) && direct.startsWith(REFUSED))) return;
		if (structureIn(sided) === structureIn(direct)) this.reprinted.add(this.#kindName((own as View).$type)!);
		else this.#differs(`${slot} comment`, at, sided, direct);
	}

	readBothWays(): string[] {
		return [...this.#kindIdsRead].filter(([slot, read]) => read.size > 1 || (read.has('ids') && this.#holdNodes.has(slot))).map(([slot]) => slot);
	}

	#assigned(view: View, name: string, set: Call, value: unknown, slot: string, label: string, at: string): string {
		const list = items(value);
		const whole = list === undefined || isNode(value) ? this.#outcome(() => set.call(view.$with, value)) : REFUSED;
		const direct = whole.startsWith(REFUSED) && list !== undefined ? this.#outcome(() => set.apply(view.$with, [...list])) : whole;
		const assigned = this.#outcome(() => withDraft(view as never, (draft) => void Object.assign(draft as object, { [name]: value })));
		if (assigned === direct || (assigned.startsWith(REFUSED) && direct.startsWith(REFUSED))) return direct;
		if ((textless(direct) && !textless(assigned)) || assigned.includes('which no arm of its choice admits')) this.broken.add(slot);
		else this.#differs(label, at, assigned, direct);
		return direct;
	}

	#differs(label: string, at: string, draft: string, direct: string): void {
		this.differ.set(label, `${at}\n  draft:  ${draft.slice(0, 900)}\n  direct: ${direct.slice(0, 900)}`);
	}

	#outcome(edit: () => unknown): string {
		try {
			return this.#made(edit());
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

async function editsOf(grammar: string, engine: object): Promise<Edits> {
	const names = await loadStorageKindNameFromId(grammar);
	return new Edits(rendering(engine as never), (kind) => names(kind), COMMENTS[grammar]);
}

function expectAgreement(edits: Edits, grammar: string): void {
	expect(edits.compared).toBeGreaterThan(0);
	expect(Object.fromEntries(edits.differ)).toEqual({});
	expect(edits.readBothWays()).toEqual([]);
	expect([...edits.broken].filter((slot) => BROKEN_SETTERS[grammar]?.includes(slot) !== true)).toEqual([]);
	expect([...edits.reprinted].filter((kind) => REPRINTED[grammar]?.includes(kind) !== true)).toEqual([]);
}

describe.each(['object', 'arena'] as const)('in %s storage', (storage) => {
	afterAll(disposeNativeEngines);

	describe.each(['rust', 'typescript', 'python', 'go', 'java', 'csharp', 'regex', 'scm'])('a draft edit of the %s corpus', (grammar) => {
		it(
			'of a node read from source makes what the direct setter makes',
			async () => {
				useValidationNodeStorage(storage);
				const engine = await loadNativeEngine(grammar);
				const edits = await editsOf(grammar, engine);
				for (const { name, source } of await loadCorpusEntries(grammar)) edits.visit(engine.parse(source) as never, name);
				expectAgreement(edits, grammar);
				expect([...edits.broken].sort()).toEqual(BROKEN_SETTERS[grammar] ?? []);
				expect([...edits.reprinted].sort()).toEqual(REPRINTED[grammar] ?? []);
			},
			FULL_PIPELINE_TIMEOUT
		);

		it(
			'of a built node makes what the direct setter makes',
			async () => {
				useValidationNodeStorage(storage);
				const engine = await loadNativeEngine(grammar);
				const edits = await editsOf(grammar, engine);
				await validateFactoryStorage(grammar, 'native', { onBuilt: (built, at) => edits.visit(built as never, at.entry) });
				expectAgreement(edits, grammar);
			},
			FULL_PIPELINE_TIMEOUT
		);
	});
});
