import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Engine } from '@semmetree/types';
import python, { type PythonAPI } from '../../python/src/index.ts';
import rust, { type RustAPI } from '../../rust/src/index.ts';
import { DraftNode, type DraftSession, type DraftData } from '../src/draft.ts';
import { currentHandle, editorOf } from '../src/engine-scope.ts';
import { Delimiter } from '../src/delimiter.ts';

const kinds = rust.kinds;
const storages = ['object', 'arena'] as const;
const OUTSIDE = 'a draft node is used outside the callback that built it';
const ENDED = 'this builder belongs to a callback that has ended';

interface Draft {
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	readonly build: any;
	readonly session: DraftSession;
	readonly slot: (value: unknown, ...path: readonly string[]) => unknown;
	readonly dataOf: (value: unknown) => DraftData;
	readonly slotsOf: (value: unknown) => Readonly<Record<string, unknown>>;
}

function draftOf(engine: { parse(source: string): object }): Draft {
	const { build, session } = editorOf(engine.parse('')).open();
	const dataOf = (value: unknown): DraftData => session.dataOf(value as DraftNode);
	const slotsOf = (value: unknown): Readonly<Record<string, unknown>> => {
		const data = dataOf(value);
		if (data.form !== 'slots') throw new Error(`a draft node of form ${data.form} holds no slots`);
		return data.slots;
	};
	return { build, session, dataOf, slotsOf, slot: (value, ...path) => path.reduce((held, key) => (Array.isArray(held) ? held[Number(key)] : slotsOf(held)[key]), value) };
}

describe.each(storages)("a callback's builders, in %s storage", (nodeStorage) => {
	let engine: Engine<RustAPI>;
	let other: Engine<RustAPI>;
	let py: Engine<PythonAPI>;
	beforeAll(async () => {
		[engine, other, py] = await Promise.all([rust.createEngine({ nodeStorage }), rust.createEngine({ nodeStorage: nodeStorage === 'object' ? 'arena' : 'object' }), python.createEngine({ nodeStorage })]);
	});
	afterAll(() => [engine, other, py].forEach((made) => made.dispose()));

	it('stage a construction under a value that holds nothing itself', () => {
		const { build, dataOf, slotsOf } = draftOf(engine);
		const parameter = build.parameter({ name: 'count', type: 'Count' });
		expect(parameter).toBeInstanceOf(DraftNode);
		expect(Reflect.ownKeys(parameter as object)).toEqual([]);
		expect(Object.isFrozen(parameter)).toBe(true);
		expect(dataOf(parameter).kind).toBe(kinds.Parameter);
		expect(Object.isFrozen(slotsOf(parameter))).toBe(true);
	});

	it('stage every child they make: a coerced word, a default, a wrapper and the items of a list', () => {
		const { build, dataOf, slot } = draftOf(engine);
		const item = build.functionItem({ name: 'f', parameters: [build.parameter({ name: 'a', type: 'A' })] });
		expect(dataOf(slot(item, '_name'))).toEqual({ form: 'leaf', kind: kinds.Identifier, text: 'f' });
		expect(dataOf(slot(item, '_body')).kind).toBe(kinds.Block);
		expect(dataOf(slot(item, '_parameters', '_elements')).kind).toBe(kinds.ParametersElements);
		const argument = slot(build.arguments(['x']), '_elements', '_item', '0');
		expect(dataOf(slot(argument, '_expression'))).toMatchObject({ form: 'leaf', text: 'x' });
	});

	it('take a value they made as a child, any number of times, and an ordinary node as it is', () => {
		const { build, slot } = draftOf(engine);
		const word = build.identifier('x');
		const ordinary = engine.build.identifier('y');
		const call = build.arguments([word, word, ordinary]);
		const placed = [0, 1, 2].map((at) => slot(call, '_elements', '_item', String(at), '_expression'));
		expect([placed[0] === word, placed[1] === word, placed[2] === ordinary]).toEqual([true, true, true]);
	});

	it('allocate nothing in the arena and leave no engine in scope', () => {
		const { build } = draftOf(engine);
		const before = engine.diagnostics.arenaMemory?.();
		build.functionItem({ name: 'f', parameters: [build.parameter({ name: 'a', type: 'A' })], body: build.block({ statements: [build.expressionStatement.terminated('x')] }) });
		expect(engine.diagnostics.arenaMemory?.()).toEqual(before);
		expect(currentHandle()).toBeUndefined();
	});

	it("leave no engine in scope when a build is refused, and refuse what the engine's own builders refuse", () => {
		const { build } = draftOf(engine);
		for (const make of [(b: Draft['build']) => b.identifier('1x'), (b: Draft['build']) => b.arguments([{ name: 'x' }])]) {
			let refusal = '';
			try {
				make(engine.build);
			} catch (error) {
				refusal = (error as Error).message;
			}
			expect(refusal).not.toBe('');
			expect(() => make(build)).toThrow(refusal);
			expect(currentHandle()).toBeUndefined();
		}
	});

	it("keep a config's lists and items as they were when it was given", () => {
		const { build, slot } = draftOf(engine);
		const [first, second] = [build.identifier('a'), build.identifier('b')];
		const given = [first, second];
		const call = build.arguments(given);
		given.reverse();
		given.length = 1;
		const placed = (slot(call, '_elements', '_item') as readonly unknown[]).map((_, at) => slot(call, '_elements', '_item', String(at), '_expression'));
		expect([placed.length, placed[0] === first, placed[1] === second]).toEqual([2, true, true]);
	});

	it("work when taken off the callback's build", () => {
		const { build, dataOf } = draftOf(engine);
		const { identifier, block } = build;
		expect(dataOf(identifier('x'))).toEqual({ form: 'leaf', kind: kinds.Identifier, text: 'x' });
		expect(dataOf(block()).kind).toBe(kinds.Block);
	});

	it('build an ordinary node for engine.build when a getter of a config calls it', () => {
		const { build, dataOf, slot } = draftOf(engine);
		let inside: unknown;
		const parameter = build.parameter({
			get name() {
				inside = engine.build.parameter({ name: 'n', type: 'N' });
				return 'x';
			},
			type: 'T'
		});
		expect(inside).not.toBeInstanceOf(DraftNode);
		expect(String(inside)).toBe('n: N');
		expect(dataOf(slot(parameter, '_name'))).toEqual({ form: 'leaf', kind: kinds.Identifier, text: 'x' });
		expect(dataOf(slot(parameter, '_type'))).toMatchObject({ text: 'T' });
	});

	it('build an ordinary comment for engine.trivia when a getter of a config calls it', () => {
		const { build } = draftOf(engine);
		let inside: unknown;
		build.parameter({
			get name() {
				inside = engine.trivia.comment!('// c');
				return 'x';
			},
			type: 'T'
		});
		expect(inside).not.toBeInstanceOf(DraftNode);
		expect(String(inside).trim()).toBe('// c');
	});

	it('build an ordinary node for engine.build when the iterator of a list they spread calls it', () => {
		const { build, dataOf, slot } = draftOf(engine);
		const made: unknown[] = [];
		const given = [build.parameter({ name: 'a', type: 'A' })];
		Object.defineProperty(given, Symbol.iterator, {
			value: function* (this: readonly unknown[]) {
				made.push(engine.build.parameter({ name: 'n', type: 'N' }));
				yield this[0];
			}
		});
		const item = build.functionItem({ name: 'f', parameters: given });
		expect(made.map((node) => [node instanceof DraftNode, String(node)])).toEqual([[false, 'n: N']]);
		expect(slot(item, '_parameters', '_elements', '_item', '0', '_content')).toBe(given[0]);
		expect(dataOf(slot(item, '_body')).kind).toBe(kinds.Block);
	});

	it("set an ordinary node's slot through its own engine while a config is read", () => {
		const { build } = draftOf(engine);
		const ordinary = engine.build.parameter({ name: 'n', type: 'N' });
		let renamed: unknown;
		build.parameter({
			get name() {
				renamed = ordinary.$with.name(engine.build.identifier('m'));
				return 'x';
			},
			type: 'T'
		});
		expect(renamed).not.toBeInstanceOf(DraftNode);
		expect(String(renamed)).toBe('m: N');
	});

	it("are refused by the engine's own builders, setters, render and query", () => {
		const { build } = draftOf(engine);
		const word: ReturnType<typeof engine.build.identifier> = build.identifier('x');
		const parameter = build.parameter({ name: 'a', type: 'A' });
		const ordinary = engine.build.parameter({ name: 'n', type: 'N' });
		expect(() => engine.build.parameter({ name: word, type: 'T' })).toThrow(OUTSIDE);
		expect(() => engine.build.parameters(parameter)).toThrow(OUTSIDE);
		expect(() => ordinary.$with.name(word)).toThrow(OUTSIDE);
		expect(() => engine.render(parameter)).toThrow(OUTSIDE);
		expect(() => engine.query(parameter)).toThrow(OUTSIDE);
	});

	it("are refused by another callback's builders", () => {
		const [one, two] = [draftOf(engine), draftOf(engine)];
		const word = one.build.identifier('x');
		expect(() => two.build.parameter({ name: word, type: 'T' })).toThrow(OUTSIDE);
		expect(() => two.dataOf(word)).toThrow(OUTSIDE);
		for (const held of [word, [word]]) expect(() => two.session.node(kinds.Block, { _unlisted: held }), 'a slot the kind has no row for').toThrow(OUTSIDE);
	});

	it('refuse an ordinary node the engine would refuse', () => {
		const { build } = draftOf(engine);
		const cases: (readonly [node: unknown, name: string])[] = [
			[py.build.block(), 'a python node'],
			[other.build.block(), "a node of the other storage's engine"]
		];
		for (const [body, label] of cases) {
			let refusal = '';
			try {
				engine.build.functionItem({ name: 'f', parameters: [], body: body as never });
			} catch (error) {
				refusal = (error as Error).message;
			}
			expect(refusal, label).not.toBe('');
			expect(() => build.functionItem({ name: 'f', parameters: [], body }), label).toThrow(refusal);
		}
	});

	it('stop working once the callback ends, whatever was kept', () => {
		const { build, session, dataOf } = draftOf(engine);
		const { identifier } = build;
		const word = build.identifier('x');
		session.end();
		expect(() => identifier('y')).toThrow(ENDED);
		expect(() => build.block()).toThrow(ENDED);
		expect(() => dataOf(word)).toThrow(OUTSIDE);
		expect(() => draftOf(engine).build.parameter({ name: word, type: 'T' })).toThrow(OUTSIDE);
	});

	it("refuse a construction's member kept past the callback: a slot, an option, and one forwarded to an ordinary node", () => {
		const { build, session, dataOf } = draftOf(engine);
		const list = engine.build.enumVariantListElements([engine.build.enumVariant({ name: 'A' })]);
		const parameter = build.parameter({ name: 'x', type: 'X' });
		const optioned = build.enumVariantListElements({ delimiter: Delimiter.Trailing }, list);
		const kept = new Map<string, () => unknown>();
		build.parameter({
			get name() {
				for (const [member, read] of [['slot', parameter.name], ['option', optioned.delimiter], ['forwarded', optioned.items]] as const) kept.set(member, read);
				return 'y';
			},
			type: 'Y'
		});
		expect(dataOf(kept.get('slot')!())).toMatchObject({ form: 'leaf', text: 'x' });
		expect(kept.get('option')!()).toBe(Delimiter.Trailing);
		expect(kept.get('forwarded')!()).toHaveLength(1);
		session.end();
		for (const [member, read] of kept) expect(read, member).toThrow(OUTSIDE);
	});

	it("set a string's quote on the start they make, as the engine's own builder does", () => {
		const { build, slot } = draftOf(py);
		const quote = { quote: "'''" } as const;
		expect(String(py.build.string({}, quote))).toBe("''''''");
		const quotes = [build.string({}), build.string({}, quote)].map((text) => slot(text, '_string_start', '_quote'));
		expect(quotes).toEqual([undefined, "'''"]);
	});

	it('stage an option set on an ordinary node with the node, and make no node for it', () => {
		const { build, dataOf, session } = draftOf(engine);
		const list = engine.build.enumVariantListElements([engine.build.enumVariant({ name: 'A' })]);
		const before = engine.diagnostics.arenaMemory?.();
		const trailing = build.enumVariantListElements({ delimiter: Delimiter.Trailing }, list);
		expect(engine.diagnostics.arenaMemory?.()).toEqual(before);
		expect(dataOf(trailing)).toEqual({ form: 'options', kind: kinds.EnumVariantListElements, node: list, options: { delimiter: Delimiter.Trailing }, calls: { delimiter: 'build.enumVariantListElements' }, given: 0 });
		const again = session.build(() => session.withOptions(trailing, { delimiter: Delimiter.None }), undefined, []);
		expect(dataOf(again)).toMatchObject({ form: 'options', options: { delimiter: Delimiter.None } });
		for (const value of [list, build.identifier('x')]) expect(() => session.withOptions(value, { nothing: 1 })).toThrow("cannot set the option 'nothing': the node has no $with setter for it");
	});

	it('hold the comments of the node an option was set on, and none of their own', () => {
		const { build, session } = draftOf(engine);
		const commented = engine.build.enumVariantListElements([engine.build.enumVariant({ name: 'A' })]).$trivia.with({ leading: ['/* c */'] });
		const trailing = build.enumVariantListElements({ delimiter: Delimiter.Trailing }, commented);
		for (const value of [commented, trailing]) expect(Object.keys(session.sidesOf(value as object) ?? {})).toEqual(['leading']);
		for (const value of [build.identifier('x'), build.parameter({ name: 'x', type: 'X' })]) expect(session.sidesOf(value as object)).toBeUndefined();
	});

	it("set an option on a value they made as the engine's own $with does", () => {
		const { build, dataOf, slotsOf } = draftOf(engine);
		const variants = build.enumVariantListElements([build.enumVariant({ name: 'A' })]);
		const trailing = build.enumVariantListElements({ delimiter: Delimiter.Trailing }, variants);
		expect(dataOf(trailing).form).toBe('slots');
		expect(slotsOf(trailing)).toEqual({ ...slotsOf(variants), _delimiter: Delimiter.Trailing });
	});
});

it("a draft builder refuses an engine that is disposed, and one no callback's build reached", async () => {
	const engine = await rust.createEngine({ nodeStorage: 'object' });
	const { build } = draftOf(engine);
	engine.dispose();
	expect(() => build.block()).toThrow('engine disposed; build with a live engine');
	const { buildBlock } = (await import('../../rust/src/draft/build.ts')) as { buildBlock: () => unknown };
	expect(() => buildBlock()).toThrow("a draft builder runs only for a callback's build");
});
