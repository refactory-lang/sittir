import { describe, expect, it } from 'vitest';
import type { QuerySubject, SlotSubject } from '@semmetree/types';
import { holds, type PlanSubjects } from '@semmetree/model/plan-holds';
import { type GrammarInput, readBindings, resolveModifiers, resolveRoutes, type ReadEntry } from '../../../../bindings/index.ts';
import { modelNode as node, modelSlot as slot } from '../../../../__tests__/helpers/slot-model.ts';
import { declaredVocabulary } from '../../../../__tests__/helpers/vocabulary.ts';
import { ownFactOf, readTestOf, tableReadEntries } from '../read-tests.ts';

const MODEL = new Map(
	[
		node('method', [slot('decorators', ['decorator'], { multiple: true }), slot('name', ['identifier'])]),
		node('decorator', [slot('path', ['identifier', 'dotted']), slot('arguments', ['args'], { required: false })]),
		node('dotted', [slot('qualifier', ['dotted', 'identifier'], { required: false }), slot('name', ['identifier'])]),
		node('args'),
		node('identifier')
	].map((n) => [n.kind, n])
);

const KINDS: Readonly<Record<string, number>> = { method: 1, decorator: 2, dotted: 3, args: 4, identifier: 5 };
const NUMBERS: Readonly<Record<string, number>> = { 'method.decorators': 0, 'method.name': 1, 'decorator.path': 0, 'decorator.arguments': 1, 'dotted.qualifier': 0, 'dotted.name': 1 };
const subjectOf = (owner: string, name: string): SlotSubject => ({ slots: { [KINDS[owner]!]: NUMBERS[`${owner}.${name}`]! } });
const typeOf = (kind: string): number | undefined => KINDS[kind];

const PRIVATE = '((method name: (identifier) @_name) @declaration.method.private (#match? @_name "^_"))';
const SETTER = '((method decorators: (decorator !arguments path: (dotted qualifier: (identifier) @_object name: (identifier) @_fact)) name: (identifier) @_name) @declaration.method.setter (#eq? @_fact "setter") (#eq? @_object @_name))';
const STATIC = '((method decorators: (decorator !arguments path: (identifier) @_fact)) @declaration.method.static (#eq? @_fact "static"))';
const OVERRIDE = '((method decorators: (decorator !arguments path: (identifier) @_fact)) @declaration.method.override (#eq? @_fact "override"))';
const FIRST = '((method . decorators: (decorator path: (identifier) @_fact)) @declaration.method.first (#eq? @_fact "first"))';

const entriesOf = async (...claims: readonly string[]): Promise<readonly ReadEntry[]> => {
	const bindings = await readBindings([...claims, '(method) @declaration.method'].join('\n'));
	const vocabulary = declaredVocabulary({ 'declaration.method': { override: true } });
	const input: GrammarInput = { grammar: 'g', bindings: resolveModifiers(bindings, vocabulary, MODEL), model: MODEL, textTokens: new Set(), layoutSlots: [], vocabulary };
	return resolveRoutes(input).readEntries.get('method')!;
};
const entryOf = async (path: string, ...claims: readonly string[]): Promise<ReadEntry> => (await entriesOf(...claims)).find((entry) => entry.vocab === path)!;
const testOf = (entry: ReadEntry) => readTestOf(entry, MODEL, subjectOf, () => undefined, typeOf);
const besidesOf = (entry: ReadEntry) => testOf({ ...entry, stated: undefined });

interface Node {
	readonly kind: string;
	readonly text?: string;
	readonly slots?: Readonly<Record<string, readonly Node[]>>;
}
const word = (text: string): Node => ({ kind: 'identifier', text });
const dotted = (...names: readonly string[]): Node => {
	const [name, ...before] = names.toReversed();
	return before.length === 0 ? word(name!) : { kind: 'dotted', text: names.join('.'), slots: { qualifier: [dotted(...before.toReversed())], name: [word(name!)] } };
};
const decorated = (name: string | undefined, ...decorators: readonly string[]): Node => ({
	kind: 'method',
	slots: {
		decorators: decorators.map((written) => {
			const [path, called] = written.split('(');
			return { kind: 'decorator', text: `@${written}`, slots: { path: [dotted(...path!.split('.'))], arguments: called === undefined ? [] : [{ kind: 'args', text: '()' }] } };
		}),
		name: name === undefined ? [] : [word(name)]
	}
});
const subjectsOf = (held: Node): PlanSubjects => {
	const at = (subject: QuerySubject): readonly Node[] | undefined => ('self' in subject ? [held] : Object.entries(held.slots ?? {}).find(([name]) => subject.slots[KINDS[held.kind]!] === NUMBERS[`${held.kind}.${name}`])?.[1]);
	return {
		texts: (subject) => (at(subject) ?? []).flatMap(({ text }) => text ?? []),
		types: (subject) => (at(subject) ?? []).map(({ kind }) => KINDS[kind]!),
		children: (subject) => (at(subject) ?? []).map(subjectsOf),
		count: (subject) => at(subject)?.length,
		empty: (subject) => at(subject)?.length === 0
	};
};
const reads = (entry: ReadEntry, held: Node): boolean => testOf(entry).every(({ via, plan }) => via.length === 0 && holds(plan, subjectsOf(held)));

describe("a path that an item of the node's own list states", () => {
	it('is tried before what the other slots look like, and the claim that tests more first, in whatever order they are written', async () => {
		const expected = ['declaration.method.setter', 'declaration.method.static', 'declaration.method.private', 'declaration.method'];
		for (const claims of [[PRIVATE, STATIC, SETTER], [SETTER, STATIC, PRIVATE], [STATIC, PRIVATE, SETTER]]) expect((await entriesOf(...claims)).map((entry) => entry.vocab)).toEqual(expected);
	});

	it('is one step into the list with every test on the item, and the two texts compared there', async () => {
		const [condition, ...others] = testOf(await entryOf('declaration.method.setter', SETTER));
		expect(others).toEqual([]);
		expect(condition).toMatchObject({
			up: 0,
			via: [],
			plan: { op: 'child', slots: { 1: 0 }, same: { item: [{ slots: { 2: 0 } }, { slots: { 3: 0 } }], node: [{ slots: { 1: 1 } }] } }
		});
		expect(JSON.stringify(condition)).toContain('"text":"setter"');
	});

	it('is tested before the other slots of its claim, so a node with nothing in the list is done with at once', async () => {
		const named = '((method decorators: (decorator path: (identifier) @_fact) name: (identifier) @_name) @declaration.method.static (#eq? @_name "f") (#eq? @_fact "static"))';
		expect(testOf(await entryOf('declaration.method.static', named)).map(({ plan }) => plan)).toMatchObject([{ op: 'child', slots: { 1: 0 } }, { op: 'eq', text: 'f' }]);
	});

	it.each([
		['its one decorator', 'a', ['a.setter'], true],
		['one of several', 'a', ['other', 'a.setter', 'x.foo'], true],
		['no one decorator, though two of them hold its parts', 'a', ['a.getter', 'x.setter'], false],
		['one with another name', 'a', ['b.setter'], false],
		['one with a longer name that ends the same', 'a', ['b.a.setter'], false],
		['one that is called', 'a', ['a.setter('], false],
		['no decorator', 'a', [], false],
		['a decorator, where the node has no name', undefined, ['a.setter'], false]
	] as const)('holds on a node by %s', async (_, name, decorators, expected) => {
		expect(reads(await entryOf('declaration.method.setter', SETTER), decorated(name, ...decorators))).toBe(expected);
	});

	it('keeps a test by a pattern and one of the shape on the same item', async () => {
		const entry = await entryOf('declaration.method.cached', '((method decorators: (decorator !arguments path: (identifier) @_fact)) @declaration.method.cached (#match? @_fact "^cache"))');
		expect([['cached'], ['cache_all', 'other('], ['cached(', 'other']].map((decorators) => reads(entry, decorated('a', ...decorators)))).toEqual([true, true, false]);
	});

	it('is refused with several tests on one item that compare no text, which could hold on different ones', async () => {
		await expect(entriesOf('(method decorators: (decorator !arguments path: (identifier))) @declaration.method.plain')).rejects.toThrow("declaration.method.plain's claim on method has 2 tests on one item of its list");
		await expect(entriesOf('(method decorators: (decorator !arguments)) @declaration.method.plain')).resolves.toBeDefined();
	});

	it('stays a test of the node where the item is named by its place', async () => {
		const entry = await entryOf('declaration.method.first', FIRST);
		expect(entry.stated).toBeUndefined();
	});

	it('is a fact of the slot that holds the list, with no container, and the read table keeps its entry', async () => {
		const entry = await entryOf('declaration.method.setter', SETTER);
		const fact = ownFactOf(entry, entry.stated!, besidesOf(entry), MODEL, subjectOf, typeOf, (_, held) => (held === 'decorators' ? 'attributes' : undefined));
		expect(fact).toMatchObject({ name: 'setter', path: 'declaration.method.setter', slot: 'attributes', items: { slots: { 1: 0 } }, spelled: { slots: { 2: 0 } }, same: { node: [{ slots: { 1: 1 } }] } });
		expect(fact).not.toHaveProperty('container');
		expect([...tableReadEntries(new Map([['method', [entry]]]), () => fact, typeOf).values()]).toEqual([[entry]]);
	});

	it('carries what its claim also tests on the node, which its item alone would not say', async () => {
		const entry = await entryOf('declaration.method.static', '((method decorators: (decorator !arguments path: (identifier) @_fact) name: (identifier) @_name) @declaration.method.static (#eq? @_fact "static") (#eq? @_name "f"))');
		const factOf = (stated: ReadEntry) => ownFactOf(stated, stated.stated!, besidesOf(stated), MODEL, subjectOf, typeOf, () => 'attributes');
		expect(factOf(entry).own).toMatchObject({ op: 'eq', text: 'f', slots: { 1: 1 } });
		expect(factOf(await entryOf('declaration.method.static', STATIC))).not.toHaveProperty('own');
	});

	it('is refused by two patterns on one list, which would speak of two items', async () => {
		const two = '((method decorators: (decorator path: (identifier) @_a) decorators: (decorator path: (identifier) @_b)) @declaration.method.both (#eq? @_a "static") (#eq? @_b "override"))';
		await expect(entriesOf(two)).rejects.toThrow("method's claim tests 2 nodes of method's slot decorators with their own tests");
	});

	it('is refused where no slot of its path holds the list', async () => {
		const entry = await entryOf('declaration.method.static', STATIC);
		expect(() => ownFactOf(entry, entry.stated!, besidesOf(entry), MODEL, subjectOf, typeOf, () => undefined)).toThrow('no slot of declaration.method.static holds its list decorators');
	});
});

describe("a modifier that an item of the node's own list states", () => {
	it('is a fact, and no entry of the read table', async () => {
		const entries = await entriesOf(OVERRIDE, STATIC);
		const fact = (entry: ReadEntry) => (entry.stated === undefined ? undefined : ownFactOf(entry, entry.stated, besidesOf(entry), MODEL, subjectOf, typeOf, () => 'attributes'));
		expect(entries.map(fact)).toMatchObject([{ name: 'override', modifier: 'override', slot: 'attributes' }, { name: 'static', path: 'declaration.method.static', slot: 'attributes' }, undefined]);
		expect([...tableReadEntries(new Map([['method', entries]]), fact, typeOf).values()].map((rows) => rows.map((entry) => [entry.vocab, entry.claim.modifier]))).toEqual([[['declaration.method.static', undefined], ['declaration.method', undefined]]]);
	});
});
