import { describe, expect, it } from 'vitest';
import type { PortableCallShape, PortableSlotStep } from '@sittir/types/portable-build';
import { Frame, containerSteps, descend, place, writeFrame, type FrameCode, type Given, type Part } from '../portable-frames.ts';

const SHAPES: Readonly<Record<string, PortableCallShape>> = {
	arm: 'config',
	holder: 'config',
	'holder.pub': 'config',
	'holder.pub.scope': 'forwarded',
	'holder.other': 'config',
	list: 'elements',
	spread: 'spread',
	one: 'forwarded',
	none: 'nullary',
	optioned: 'config'
};

const given = (args: readonly Given<string>[]): string => args.map((arg) => (typeof arg === 'string' ? arg : `...${arg.spread}`)).join(', ');

const code: FrameCode<string, string> = {
	shapeOf: (builder) => SHAPES[builder],
	optionsOf: (builder) => new Set(builder === 'optioned' ? ['radix'] : []),
	build: (builder, ...args) => `${builder}(${given(args)})`,
	config: (entries) => `{ ${entries.map(([key, value]) => `${key}: ${value}`).join(', ')} }`,
	list: (...items) => `[${given(items)}]`,
	choose: (condition, stated, otherwise) => `(${condition} ? ${stated} : ${otherwise})`,
	every: (conditions) => conditions.join(' && '),
	not: (condition) => `!${condition}`,
	bits: (flags, plain, delimited) => `(${flags.map(({ stated }) => stated).join(' || ')} ? ${delimited(`{ delimiter: ${flags.map(({ bits }) => bits).join(' | ')} }`)} : ${plain})`,
	absent: 'undefined'
};

const armOf = (builder = 'arm'): Frame<string, string> => new Frame(builder);

const put = (frame: Frame<string, string>, steps: readonly PortableSlotStep[], part: Part<string, string>): void => place(descend(frame, steps.slice(0, -1)), steps.at(-1)!.key, part);

describe('the tree of an arm, walked by one step after another', () => {
	it('puts two routes through one holder in the same call', () => {
		const arm = armOf();
		put(arm, [{ key: 'at', builder: 'holder' }, { key: 'left' }], { value: 'l' });
		put(arm, [{ key: 'at', builder: 'holder' }, { key: 'right' }], { value: 'r' });
		expect(writeFrame(code, arm)).toBe('arm({ at: holder({ left: l, right: r }) })');
	});

	it('refuses two routes that fill one key through different builders, or fill it twice', () => {
		const arm = armOf();
		put(arm, [{ key: 'at', builder: 'holder' }, { key: 'left' }], { value: 'l' });
		expect(() => put(arm, [{ key: 'at', builder: 'one' }, { key: 'x' }], { value: 'r' })).toThrow('at is filled through two builders');
		expect(() => put(arm, [{ key: 'at', builder: 'holder' }, { key: 'left' }], { value: 'r' })).toThrow('left is filled twice');
	});

	it('builds a holder through the deepest mount its steps enter', () => {
		const arm = armOf();
		const pub: PortableSlotStep = { key: 'content', builder: 'holder.pub', mounted: { call: 'child', key: 'content' } };
		const scope: PortableSlotStep = { key: 'scope', builder: 'holder.pub.scope', mounted: { call: 'child', key: 'scope' } };
		descend(arm, [{ key: 'visibility', builder: 'holder' }, pub]);
		expect(writeFrame(code, arm)).toBe('arm({ visibility: holder.pub({  }) })');
		put(arm, [{ key: 'visibility', builder: 'holder' }, pub, scope, { key: 'content' }], { value: '495' });
		expect(writeFrame(code, arm)).toBe('arm({ visibility: holder.pub.scope(495) })');
	});

	it('refuses two mounts of one holder that do not lie on one line', () => {
		const arm = armOf('holder');
		descend(arm, [{ key: 'content', builder: 'holder.pub', mounted: { call: 'child', key: 'content' } }]);
		expect(() => descend(arm, [{ key: 'content', builder: 'holder.other', mounted: { call: 'child', key: 'content' } }])).toThrow('holder.other and holder.pub are both mounts on one holder');
	});

	it.each([
		['keyed', 'config', 'holder.pub({ side: s, body: { a: x } })'],
		['keyedArgs', 'config', 'holder.pub({ side: s, body: [{ a: x }] })'],
		['keyedArgs', 'forwarded', 'holder.pub({ side: s, body: [x] })']
	] as const)('gives a %s mount the seated kind\'s %s input under the key', (call, seats, written) => {
		const arm = armOf('holder');
		place(arm, 'side', { value: 's' });
		put(arm, [{ key: 'body', builder: 'holder.pub', mounted: { call, key: 'body', seats } }, { key: 'a' }], { value: 'x' });
		expect(writeFrame(code, arm)).toBe(written);
	});

	it('passes a flattened step by, and gives a seated step its arguments as a list', () => {
		const flat = armOf();
		put(flat, [{ key: 'group', flatten: true }, { key: 'name' }], { value: 'n' });
		expect(writeFrame(code, flat)).toBe('arm({ name: n })');
		const seated = armOf();
		put(seated, [{ key: 'group', seated: 'spread' }, { key: 'items' }], { items: { all: 'xs' } });
		expect(writeFrame(code, seated)).toBe('arm({ group: [...xs] })');
	});

	it('gives a step whose kind has no builder its value as it is', () => {
		const arm = armOf();
		put(arm, [{ key: 'at' }, { key: 'inner' }], { value: 'x' });
		expect(writeFrame(code, arm)).toBe('arm({ at: x })');
	});
});

describe('a list, by how its builder takes it', () => {
	it.each([
		['list', { all: 'xs' }, 'list(...xs)'],
		['spread', { first: 'x', rest: 'xs' }, 'spread(x, ...xs)'],
		['arm', { before: 'xs', last: 'x' }, 'arm({ items: [...xs, x] })'],
		['arm', { all: 'xs' }, 'arm({ items: xs })']
	] as const)('writes %s(%j)', (builder, items, written) => {
		const arm = armOf(builder);
		place(arm, 'items', { items });
		expect(writeFrame(code, arm)).toBe(written);
	});

	it('writes the delimiter its modifiers set, and refuses one on a builder of no list', () => {
		const list = armOf('list');
		place(list, 'items', { items: { all: 'xs' } });
		list.delimiters.push({ stated: 'trailing', bits: 2 });
		expect(writeFrame(code, list)).toBe('(trailing ? list({ delimiter: 2 }, ...xs) : list(...xs))');
		const arm = armOf();
		arm.delimiters.push({ stated: 'trailing', bits: 2 });
		expect(() => writeFrame(code, arm)).toThrow('arm builds no list, so it takes no delimiter');
	});

	it('passes the options of a builder beside its input', () => {
		const arm = armOf('optioned');
		place(arm, 'digits', { value: 'd' });
		place(arm, 'radix', { value: 'r' });
		expect(writeFrame(code, arm)).toBe('optioned({ digits: d }, { radix: r })');
	});
});

describe('what an absent slot leaves out', () => {
	const absent = { absent: 'x === undefined' };
	const deep: readonly PortableSlotStep[] = [{ key: 'a', builder: 'holder', optional: true }, { key: 'b', builder: 'one', optional: true }, { key: 'c' }];

	it('is the first optional slot on its way, not a later one', () => {
		const arm = armOf();
		put(arm, deep, { value: 'x', presence: absent });
		expect(writeFrame(code, arm)).toBe('arm({ a: (x === undefined ? undefined : holder({ b: one(x) })) })');
	});

	it('is only its own part where another slot keeps the holder', () => {
		const arm = armOf();
		put(arm, deep, { value: 'x', presence: absent });
		put(arm, [deep[0]!, { key: 'side' }], { value: 's' });
		expect(writeFrame(code, arm)).toBe('arm({ a: holder({ b: (x === undefined ? undefined : one(x)), side: s }) })');
	});

	it('is the holder where every slot in it is absent', () => {
		const arm = armOf();
		put(arm, [deep[0]!, { key: 'left' }], { value: 'l', presence: { absent: 'l === undefined' } });
		put(arm, [deep[0]!, { key: 'right' }], { value: 'r', presence: { stated: 'flag' } });
		expect(writeFrame(code, arm)).toBe('arm({ a: (l === undefined && !flag ? undefined : holder({ left: (l === undefined ? undefined : l), right: (flag ? r : undefined) })) })');
	});

	it('is nothing where no slot on its way may be left out: the value says it is missing', () => {
		const arm = armOf();
		put(arm, [{ key: 'a', builder: 'holder' }, { key: 'b' }], { value: 'x', presence: absent, missing: 'missing()' });
		expect(writeFrame(code, arm)).toBe('arm({ a: holder({ b: (x === undefined ? missing() : x) }) })');
	});

	it('is the form that holds nothing, where the step names one', () => {
		const arm = armOf();
		put(arm, [{ key: 'body', builder: 'holder', empty: 'none' }, { key: 'items', builder: 'list', optional: true }, { key: 'elements' }], { items: { first: 'x', rest: 'xs' }, presence: absent });
		expect(writeFrame(code, arm)).toBe('arm({ body: (x === undefined ? none() : holder({ items: list(x, ...xs) })) })');
	});

	it('is a container that may be left out only for an absent list, never for an empty one, where the empty container is kept', () => {
		const arm = armOf();
		put(arm, containerSteps([{ builder: 'holder', key: 'members', optional: true }, { builder: 'spread', key: 'items' }], 'body').map((step, i) => (i === 0 ? { ...step, optional: true as const } : step)), {
			items: { all: 'xs.map(item)' },
			presence: { absent: 'xs === undefined' }
		});
		expect(writeFrame(code, arm)).toBe('arm({ body: (xs === undefined ? undefined : holder({ members: spread(...xs.map(item)) })) })');
	});
});
