// A condition gives the same answer in Rust and in JavaScript. Every operator is
// asked of every slot of every node of the corpora, with the texts, counts and
// kinds the slots hold and with ones they don't: of the tree as it was read in
// both, and of an edited tree in JavaScript against its print, parsed, in Rust.
//
// After an edit a node with parts is compared by its rendered text. One of
// several lines, or with a line comment at its end, is written there without the
// indentation around it, or with the comment's line end, so those texts are not
// compared with the ones a parse of the whole print spans. C# reads `nameof(…)`
// as another form than a call of any other name, so that name is not the one
// edited.
//
// A step that compares a text in its value with one in the node is asked of each
// kind of value with the places one and two steps into it, against some of the
// node's own slots, empty ones included.
import { expect, it } from 'vitest';
import type { QueryPlan, SlotSubject } from '@semmetree/types';
import { createEngine } from '@semmetree/common';
import { allGrammars } from '@semmetree/codegen/grammars';
import { holds, planSubjects, type PlanSubjects } from '@semmetree/model/plan-holds';
import { recordItems, storedItems, storedNodeOf } from '../../common/src/query.ts';
import { storedRecordOf } from '../../common/src/record-walk.ts';
import { handleArenaOf } from '../../common/src/built-ref.ts';
import { HANDLE } from '../../common/src/handle.ts';
import { routeReadOf } from '../../common/src/record-view.ts';
import { treeOf } from '../../common/src/tree-token.ts';
import { nodeAddressOf } from '../../common/src/utils.ts';
import { languageByName } from '../src/languages.ts';
import { loadCorpusEntries } from '../src/validate/common.ts';
import { slotRowsOf } from '@semmetree/model/slot-rows';

/* eslint-disable @typescript-eslint/no-explicit-any */
const ANCHORS = [undefined, 'first', 'last', 'only', 'rest'] as const;
const PLACES = [undefined, 0, 1, -1, -2] as const;
const TEXTS_ASKED = 4;
const PLACES_COMPARED = 3;

const quoted = (text: string): string => text.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');

const typesAt = (subjects: readonly PlanSubjects[], slot: SlotSubject): readonly number[] => [...new Set(subjects.flatMap((held) => held.types!(slot)))];

/** Steps into `slot` that compare a place in its values with some of the node's slots, other ones for each place. */
function comparingPlansOf(slot: SlotSubject, subjects: readonly PlanSubjects[], slotsOf: (kind: number) => readonly SlotSubject[], own: readonly SlotSubject[]): readonly QueryPlan[] {
	const held = subjects.flatMap((subject) => subject.children!(slot).flatMap((child) => child ?? []));
	const places = typesAt(subjects, slot).slice(0, TEXTS_ASKED).flatMap((type) => slotsOf(type).flatMap((below): (readonly SlotSubject[])[] => [[below], ...typesAt(held, below).slice(0, 1).flatMap((inner) => slotsOf(inner).map((deeper) => [below, deeper]))]));
	return places.flatMap((item, i) =>
		Array.from({ length: Math.min(PLACES_COMPARED, own.length) }, (_, j): QueryPlan => ({ op: 'child', ...slot, of: { op: 'and', of: [] }, same: { item, node: [own[(i + j) % own.length]!] } }))
	);
}

function plansOf(slot: SlotSubject, subjects: readonly PlanSubjects[], slotsOf: (kind: number) => readonly SlotSubject[], own: readonly SlotSubject[]): readonly QueryPlan[] {
	const texts = [...new Set(subjects.flatMap((held) => held.texts(slot)))].slice(0, TEXTS_ASKED);
	const counts = [...new Set([0, 1, ...subjects.flatMap((held) => held.count!(slot) ?? [])])];
	const types = typesAt(subjects, slot);
	const inner = types.slice(0, TEXTS_ASKED).flatMap((type): QueryPlan[] => [
		{ op: 'is', self: true, types: [type] },
		{ op: 'not', of: { op: 'is', self: true, types: [type] } },
		...slotsOf(type).flatMap((below): QueryPlan[] => [{ op: 'present', ...below }, { op: 'absent', ...below }, { op: 'count', ...below, min: 1, below: 2 }])
	]);
	const some: QueryPlan = { op: 'present', ...slot };
	const none: QueryPlan = { op: 'absent', ...slot };
	return [
		some,
		none,
		{ op: 'not', of: some },
		{ op: 'and', of: [some, none] },
		{ op: 'or', of: [some, none] },
		...counts.flatMap((min): QueryPlan[] => [{ op: 'count', ...slot, min }, { op: 'count', ...slot, min, below: min + 1 }, { op: 'count', ...slot, min: 0, below: min }]),
		...types.map((type): QueryPlan => ({ op: 'is', ...slot, types: [type] })),
		{ op: 'is', ...slot, types: [] },
		...PLACES.flatMap((at): QueryPlan[] => {
			const place = at === undefined ? slot : { ...slot, at };
			return [
				...[...texts, 'no such text', ''].map((text): QueryPlan => ({ op: 'eq', ...place, text })),
				...[...texts.map((text) => `^${quoted(text)}$`), '^\\w+$', '^$', '\\p{Lu}'].map((pattern): QueryPlan => ({ op: 'match', ...place, pattern })),
				...inner.map((of): QueryPlan => ({ op: 'child', ...place, of }))
			];
		}),
		...comparingPlansOf(slot, subjects, slotsOf, own),
		...ANCHORS.flatMap((anchor) => inner.map((of): QueryPlan => ({ op: 'child', ...slot, ...(anchor === undefined ? {} : { anchor }), of })))
	];
}

/** The slots of a node whose texts a plan compares; a place inside a value lies within the value's text. */
const comparedIn = (plan: QueryPlan, slot: SlotSubject): readonly SlotSubject[] => (plan.op === 'eq' || plan.op === 'match' ? [slot] : plan.op === 'child' && plan.same !== undefined ? [slot, ...plan.same.node] : []);

type Node = any;
const isHolder = (node: Node): boolean => typeof node === 'object' && typeof node.$query === 'function';
const holdersOf = (root: Node): readonly Node[] => [root, ...root.$query().$descendants].filter(isHolder);

type Storage = 'object' | 'arena';
const CASES = allGrammars().flatMap((grammar) => (['object', 'arena'] as const).map((nodeStorage) => [grammar, nodeStorage] as const));

async function askingOf(grammar: string, nodeStorage: Storage) {
	const engine: any = await createEngine(await languageByName(grammar), { nodeStorage });
	const { hooks } = await import(`../../${grammar}/src/api.ts`);
	const { viewNode } = await import(`../../${grammar}/src/objects/views.ts`);
	const kindNames = new Map(Object.entries(engine.kinds).map(([name, kind]) => [kind, name]));
	const slotsOf = (kind: number): readonly SlotSubject[] => slotRowsOf(hooks.slots, kind).map(([, slot]) => ({ slots: { [kind]: slot } }));
	const differing = new Map<string, string>();
	let asked = 0;
	const subjectsOf = (nodes: readonly Node[]): readonly PlanSubjects[] => nodes.map((node) => (nodeStorage === 'object' ? planSubjects([storedNodeOf(node)], storedItems({ slots: hooks.slots, view: viewNode }, node[HANDLE])) : planSubjects([storedRecordOf(node)], recordItems(hooks, handleArenaOf(node)!))));
	/** Every condition on every slot, asked in JavaScript of `here` and in Rust of `there`, the same nodes in the same order. */
	const ask = (name: string, here: readonly Node[], there: readonly Node[], textCompared: (text: string) => boolean = () => true): void => {
		const tree = treeOf(there[0])!.query!;
		const read = routeReadOf(there[0]);
		for (const [kind, places] of Map.groupBy(here.keys(), (at): number => here[at].$type)) {
			const subjects = subjectsOf(places.map((at) => here[at]));
			const addresses = places.map((at) => nodeAddressOf(there[at])!);
			const own = slotsOf(kind);
			for (const [at, slot] of own.entries()) {
				for (const plan of plansOf(slot, subjects, slotsOf, own)) {
					const native = tree.planHolds(addresses, plan, read);
					subjects.forEach((held, i) => {
						asked++;
						if (holds(plan, held) === native[i]) return;
						if (comparedIn(plan, slot).some((subject) => !held.texts(subject).every(textCompared))) return;
						const { slots: _, ...shown } = plan as any;
						const key = `${kindNames.get(kind)}.${slotRowsOf(hooks.slots, kind)[at]![0]} ${plan.op}`;
						if (!differing.has(key)) differing.set(key, `${name}: ${JSON.stringify(shown)}: Rust ${native[i]}, JavaScript holds ${JSON.stringify(held.texts(slot))}`);
					});
				}
			}
		}
	};
	return { engine, ask, subjectsOf, slots: hooks.slots, differing, askedOf: () => asked };
}

it.each(CASES)('%s, %s storage: Rust and JavaScript answer every condition on every slot alike', async (grammar, nodeStorage) => {
	const { ask, differing, askedOf, ...asking } = await askingOf(grammar, nodeStorage);
	using engine = asking.engine;
	for (const { name, source } of loadCorpusEntries(grammar)) {
		const root = engine.parse(source);
		if (!isHolder(root)) continue;
		const nodes = holdersOf(root);
		ask(name, nodes, nodes);
	}
	expect([...differing].slice(0, 20)).toEqual([]);
	expect(askedOf()).toBeGreaterThan(0);
}, 120_000);

it.each(CASES)('%s, %s storage: an edited tree answers every condition as its print does once parsed', async (grammar, nodeStorage) => {
	const { ask, differing, askedOf, ...asking } = await askingOf(grammar, nodeStorage);
	using engine = asking.engine;
	const apart: string[] = [];
	for (const { name, source } of loadCorpusEntries(grammar)) {
		const root = engine.parse(source);
		if (!isHolder(root) || root.$errors.length > 0) continue;
		const names = [...root.$query().$descendants].filter((hit: Node) => typeof hit === 'object' && !isHolder(hit) && typeof hit.$update === 'function' && /^[a-z]+$/.test(hit.$text()) && hit.$text() !== 'nameof');
		const leaf = names[names.length >> 1];
		if (leaf === undefined) continue;
		try {
			leaf.$update((draft: Node) => void (draft.text = `${leaf.$text()}x`));
		} catch {
			continue;
		}
		const parsed = engine.parse(root.$render().toString());
		if (parsed.$errors.length > 0) continue;
		const [here, there] = [holdersOf(root), holdersOf(parsed)];
		const at = here.findIndex((node, i) => node.$type !== there[i]?.$type);
		if (at >= 0 || here.length !== there.length) apart.push(`${name}: ${here.length} nodes for ${there.length}, first apart at ${at}`);
		else ask(name, here, there, (text) => !text.includes('\n'));
	}
	expect(apart.slice(0, 20)).toEqual([]);
	expect([...differing].slice(0, 20)).toEqual([]);
	expect(askedOf()).toBeGreaterThan(0);
}, 120_000);

it.each(['object', 'arena'] as const)('a class and its decorators, %s storage: one decorator holds every test of a step, and its text is compared with the name', async (nodeStorage) => {
	const { engine: opened, subjectsOf, slots } = await askingOf('typescript', nodeStorage);
	using engine = opened;
	const slotOf = (kind: number, accessor: string): SlotSubject => ({ slots: { [kind]: slotRowsOf(slots, kind).find(([name]) => name === accessor)![1] } });
	const { ClassDeclaration, Decorator, QualifiedIdentifier } = engine.kinds;
	const inPath = (of: QueryPlan): QueryPlan => ({ op: 'child', ...slotOf(Decorator, 'expression'), of });
	const setter: QueryPlan = {
		op: 'child',
		...slotOf(ClassDeclaration, 'attributes'),
		of: inPath({ op: 'eq', ...slotOf(QualifiedIdentifier, 'name'), text: 'setter' }),
		same: { item: [slotOf(Decorator, 'expression'), slotOf(QualifiedIdentifier, 'qualifier')], node: [slotOf(ClassDeclaration, 'name')] }
	};
	const written = ['@b', '@b.setter', '@c.setter', '@b.other', '@a.b.setter', '@b.setter()'];
	const lists = [[], ...written.map((one) => [one]), ...written.flatMap((one) => written.map((two) => [one, two])), ['@a', '@b.other', '@b.setter', '@c.setter']];
	const root = engine.parse(lists.map((decorators) => `${[...decorators, 'class b {}'].join(' ')}\n`).join(''));
	const classes = holdersOf(root).filter((node) => node.$type === ClassDeclaration);
	const expected = lists.map((decorators) => decorators.includes('@b.setter'));
	const native = treeOf(root)!.query!.planHolds(classes.map((node) => nodeAddressOf(node)!), setter, routeReadOf(root));
	const answers = subjectsOf(classes).map((held) => holds(setter, held));
	expect({ native, answers }).toEqual({ native: expected, answers: expected });
});
