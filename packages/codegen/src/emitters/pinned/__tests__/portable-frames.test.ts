import { describe, expect, it } from 'vitest';
import type { PortableCallShape, PortableSlotStep } from '@semmetree/model/portable-table';
import { Frame, buildText, containerSteps, descend, leavesOut, place, writeFlat, writeFrame, type FrameCode, type Given, type Part } from '../portable-frames.ts';

const SHAPES: Readonly<Record<string, PortableCallShape>> = {
	arm: 'config',
	holder: 'config',
	'holder.pub': 'config',
	'holder.pub.scope': 'forwarded',
	'holder.pub.as': 'config',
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
	config: (entries) => (entries.length === 0 ? '{}' : `{ ${entries.map((entry) => ('spread' in entry ? `...${entry.spread}` : `${entry[0]}: ${entry[1]}`)).join(', ')} }`),
	list: (...items) => `[${given(items)}]`,
	fixed: (value) => `${value} as const`,
	filled: (key, items) => `filled(${key}, ${items})`,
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
		expect(writeFrame(code, arm)).toBe('arm({ visibility: holder.pub({}) })');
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
		put(seated, [{ key: 'group', seated: 'spread' }, { key: 'items' }], { items: [{ spread: 'xs' }] });
		expect(writeFrame(code, seated)).toBe('arm({ group: [...xs] })');
	});

	it('writes what a frame holds as one config, for an arm that is given as its input', () => {
		const arm = new Frame<string, string>(undefined);
		place(arm, 'left', { value: 'l' });
		place(arm, 'right', { value: 'r', presence: { absent: 'r === undefined' } });
		expect(writeFlat(code, arm)).toBe('{ left: l, right: (r === undefined ? undefined : r) }');
	});

	it('gives a step whose kind has no builder its value as it is', () => {
		const arm = armOf();
		put(arm, [{ key: 'at' }, { key: 'inner' }], { value: 'x' });
		expect(writeFrame(code, arm)).toBe('arm({ at: x })');
	});
});

describe('a list, by how its builder takes it', () => {
	it.each([
		['list', [{ spread: 'xs' }], 'list(...xs)'],
		['spread', ['x', { spread: 'xs' }], 'spread(x, ...xs)'],
		['arm', [{ spread: 'xs' }, 'x'], 'arm({ items: [...xs, x] })'],
		['arm', [{ spread: 'xs' }], 'arm({ items: xs })'],
		['arm', ['x'], 'arm({ items: [x] })']
	] as const)('writes %s(%j)', (builder, items, written) => {
		const arm = armOf(builder);
		place(arm, 'items', { items });
		expect(writeFrame(code, arm)).toBe(written);
	});

	it('joins the items several modifiers add to one key, and refuses two modifiers that each state the value there', () => {
		const arm = armOf();
		place(arm, 'items', { items: ['x'], from: 'modifier', presence: { stated: 'a' } });
		place(arm, 'items', { items: ['y'], from: 'modifier', presence: { stated: 'b' } });
		expect(writeFrame(code, arm)).toBe('arm({ items: [...(a ? [x] as const : []), ...(b ? [y] as const : [])] })');
		const one = armOf();
		place(one, 'item', { value: 'x', from: 'modifier', presence: { stated: 'a' } });
		place(one, 'item', { value: 'y', from: 'modifier', presence: { stated: 'b' } });
		expect(() => writeFrame(code, one)).toThrow('item is filled twice');
	});

	it('writes the items several sources put into one list in the order each states, and by source where one states none', () => {
		const parts: readonly Part<string, string>[] = [
			{ items: ['final'], from: 'modifier', presence: { stated: 'f' }, order: 3 },
			{ items: ['public'], from: 'preset', order: 1 },
			{ items: [{ spread: 'marks' }], order: 0 },
			{ items: ['native'], presence: { absent: 'n' }, order: 5 }
		];
		const ordered = armOf('spread');
		for (const part of parts) place(ordered, 'items', part);
		expect(writeFrame(code, ordered)).toBe('spread(...filled(items, [...marks, public, ...(f ? [final] as const : []), ...(n ? [] : [native])]))');
		const bySource = armOf('spread');
		for (const { order: _, ...part } of parts) place(bySource, 'items', part);
		expect(writeFrame(code, bySource)).toBe('spread(public, ...(f ? [final] as const : []), ...marks, ...(n ? [] : [native]))');
	});

	it('keeps the order in which the slots come, whatever order each states', () => {
		const arm = armOf('spread');
		place(arm, 'items', { items: ['public'], from: 'preset', order: 1 });
		place(arm, 'items', { items: ['native'], order: 5 });
		place(arm, 'items', { items: [{ spread: 'marks' }], order: 0 });
		expect(writeFrame(code, arm)).toBe('spread(public, native, ...marks)');
	});

	it('writes a holder that is one item of a list as an item, and as a list of one where the builder takes the list whole', () => {
		const item: readonly PortableSlotStep[] = [{ key: 'statements', builder: 'one', many: true }, { key: 'content' }];
		const list = armOf('spread');
		put(list, item, { value: 'x' });
		expect(writeFrame(code, list)).toBe('spread(one(x))');
		const forwarded = armOf('one');
		put(forwarded, item, { value: 'x' });
		expect(writeFrame(code, forwarded)).toBe('one(one(x))');
		const arm = armOf();
		put(arm, item, { value: 'x' });
		expect(writeFrame(code, arm)).toBe('arm({ statements: [one(x)] })');
	});

	it('writes the delimiter its modifiers set, and refuses one on a builder of no list', () => {
		const list = armOf('list');
		place(list, 'items', { items: [{ spread: 'xs' }] });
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

	it('takes two lists at one key, one after the other, and refuses two values', () => {
		const arm = armOf('spread');
		place(arm, 'items', { items: [{ spread: 'xs' }] });
		place(arm, 'items', { items: [{ spread: 'ys' }] });
		expect(writeFrame(code, arm)).toBe('spread(...xs, ...ys)');
		const one = armOf();
		place(one, 'item', { value: 'x' });
		expect(() => place(one, 'item', { value: 'y' })).toThrow('item is filled twice');
	});

	it('spreads a value that holds the keys beside its own, and nothing where it may be absent', () => {
		const arm = armOf();
		place(arm, 'body', { value: 'b' });
		place(arm, 'content', { value: 'f(r)', flat: true });
		expect(writeFrame(code, arm)).toBe('arm({ body: b, ...f(r) })');
		const left = armOf();
		place(left, 'body', { value: 'b' });
		place(left, 'content', { value: 'f(r)', flat: true, presence: { absent: 'r === undefined' } });
		expect(writeFrame(code, left)).toBe('arm({ body: b, ...(r === undefined ? {} : f(r)) })');
	});

	it('is decided by the slot the others are only stated beside', () => {
		const arm = armOf();
		put(arm, [deep[0]!, { key: 'receiver' }], { value: 'r', slot: 'receiver', presence: { absent: 'r === undefined' } });
		put(arm, [deep[0]!, { key: 'rest' }], { value: 'p', slot: 'parameters', needs: [['receiver']], presence: { absent: 'p === undefined' } });
		expect(writeFrame(code, arm)).toBe('arm({ a: (r === undefined ? undefined : holder({ receiver: r, rest: (p === undefined ? undefined : p) })) })');
	});

	it('is asked of one of two slots that are only stated together', () => {
		const arm = armOf();
		put(arm, [deep[0]!, { key: 'from' }], { value: 'x', slot: 'x', needs: [['y']], presence: { absent: 'x === undefined' } });
		put(arm, [deep[0]!, { key: 'to' }], { value: 'y', slot: 'y', needs: [['x']], presence: { absent: 'y === undefined' } });
		put(arm, [deep[0]!, { key: 'by' }], { value: 'z', slot: 'z', needs: [['x', 'w']], presence: { absent: 'z === undefined' } });
		expect(writeFrame(code, arm)).toContain('arm({ a: (y === undefined && z === undefined ? undefined : holder({ from:');
	});

	it('is nothing where no slot on its way may be left out: the value says it is missing', () => {
		const arm = armOf();
		put(arm, [{ key: 'a', builder: 'holder' }, { key: 'b' }], { value: 'x', presence: absent, missing: 'missing()' });
		expect(writeFrame(code, arm)).toBe('arm({ a: holder({ b: (x === undefined ? missing() : x) }) })');
	});

	it('is the form that holds nothing, where the step names one', () => {
		const arm = armOf();
		put(arm, [{ key: 'body', builder: 'holder', empty: 'none' }, { key: 'items', builder: 'list', optional: true }, { key: 'elements' }], { items: ['x', { spread: 'xs' }], presence: absent });
		expect(writeFrame(code, arm)).toBe('arm({ body: (x === undefined ? none() : holder({ items: list(x, ...xs) })) })');
	});

	it('is a container that may be left out only for an absent list, never for an empty one, where the empty container is kept', () => {
		const arm = armOf();
		put(arm, containerSteps([{ builder: 'holder', key: 'members', optional: true }, { builder: 'spread', key: 'items' }], { key: 'body', optional: true }), {
			items: [{ spread: 'xs.map(item)' }],
			presence: { absent: 'xs === undefined' }
		});
		expect(writeFrame(code, arm)).toBe('arm({ body: (xs === undefined ? undefined : holder({ members: spread(...xs.map(item)) })) })');
	});
});

describe('the parts of one key', () => {
	it('join in one list, what the arm presets first, then its modifiers, then the slot, in whatever order they come', () => {
		const arm = armOf();
		const at: readonly PortableSlotStep[] = [{ key: 'modifiers', builder: 'spread', optional: true }, { key: 'elements' }];
		put(arm, at, { items: [{ spread: 'xs' }], presence: { absent: 'xs.length === 0' } });
		put(arm, at, { value: '119', from: 'modifier', presence: { stated: 'final' } });
		expect(writeFrame(code, arm)).toBe('arm({ modifiers: (xs.length === 0 && !final ? undefined : spread(...filled(elements, [...(final ? [119] as const : []), ...xs]))) })');
		put(arm, at, { value: '140', from: 'preset' });
		expect(writeFrame(code, arm)).toBe('arm({ modifiers: spread(140, ...(final ? [119] as const : []), ...xs) })');
	});

	it('are the slot where it is stated and the preset where it is not, when the key holds one value', () => {
		const arm = armOf();
		place(arm, 'operator', { value: '79', from: 'preset' });
		place(arm, 'operator', { value: 'o', presence: { absent: 'o === undefined' } });
		expect(writeFrame(code, arm)).toBe('arm({ operator: (o === undefined ? 79 : o) })');
	});

	it('write a text given to the slot through the builder a modifier or a preset names there, and anything else as it is', () => {
		const text = { given: 'typeof n === "string"', through: (builder: string) => `${builder}(n)` };
		const arm = armOf();
		place(arm, 'name', { value: 'f(n)', text });
		buildText(arm, 'name', { builder: 'one', stated: 'computed' });
		expect(writeFrame(code, arm)).toBe('arm({ name: (typeof n === "string" ? (computed ? one(n) : f(n)) : f(n)) })');
		const preset = armOf();
		place(preset, 'name', { value: 'f(n)', text });
		buildText(preset, 'name', { builder: 'one' });
		expect(writeFrame(code, preset)).toBe('arm({ name: (typeof n === "string" ? one(n) : f(n)) })');
	});

	it('are the empty holder a preset names where nothing fills it, and keep the holder a slot goes into', () => {
		const alone = armOf();
		buildText(alone, 'body', { builder: 'spread' });
		expect(writeFrame(code, alone)).toBe('arm({ body: spread() })');
		const filled = armOf();
		put(filled, [{ key: 'body', builder: 'spread', optional: true }, { key: 'elements', optional: true }], { items: ['x', { spread: 'xs' }], presence: { absent: 'x === undefined' } });
		buildText(filled, 'body', { builder: 'spread' });
		expect(writeFrame(code, filled)).toBe('arm({ body: (x === undefined ? spread() : spread(x, ...xs)) })');
	});
});

describe('a mount that may be left out', () => {
	const mounted: PortableSlotStep = { key: 'input', builder: 'holder.pub', optional: true, mounted: { call: 'merge', key: 'input' } };

	it('builds the holder through it where one of its slots is stated, and plainly where none is', () => {
		const arm = armOf('holder');
		place(arm, 'path', { value: 'p' });
		put(arm, [mounted, { key: 'value' }], { value: 'v', presence: { absent: 'v === undefined' } });
		expect(writeFrame(code, arm)).toBe('(v === undefined ? holder({ path: p }) : holder.pub({ path: p, value: v }))');
		put(arm, [mounted, { key: 'tokens' }], { value: 't', presence: { absent: 't === undefined' } });
		expect(writeFrame(code, arm)).toBe(
			'(v === undefined ? (t === undefined ? holder({ path: p }) : holder.pub({ path: p, value: (v === undefined ? undefined : v), tokens: t })) : holder.pub({ path: p, value: v, tokens: (t === undefined ? undefined : t) }))'
		);
	});

	it('is always entered where a preset names it, whatever its step says', () => {
		const arm = armOf('holder');
		descend(arm, [mounted], true);
		put(arm, [mounted, { key: 'value' }], { value: 'v' });
		expect(writeFrame(code, arm)).toBe('holder.pub({ value: v })');
	});

	it('is left out over a mount already entered, and that one stays', () => {
		const arm = armOf('holder');
		const pub: PortableSlotStep = { key: 'content', builder: 'holder.pub', mounted: { call: 'child', key: 'content' } };
		put(arm, [pub, { key: 'name' }], { value: 'n' });
		put(arm, [pub, { key: 'scope', builder: 'holder.pub.as', optional: true, mounted: { call: 'keyed', key: 'scope', seats: 'direct' } }, { key: 'items' }], { items: ['x', { spread: 'xs' }], presence: { absent: 'x === undefined' } });
		expect(writeFrame(code, arm)).toBe('(x === undefined ? holder.pub({ name: n }) : holder.pub.as({ name: n, scope: [x, ...xs] }))');
	});

	it('leaves out of a list the part it knows is absent, where two lists share the one place the mount fills', () => {
		const items: PortableSlotStep = { key: 'items', builder: 'holder.pub', optional: true, mounted: { call: 'child', key: 'items' } };
		const arm = new Frame<string, string>('holder');
		put(arm, [items, { key: 'elements' }], { items: ['x', { spread: 'xs' }], presence: { absent: 'noX' }, slot: 'xs' });
		put(arm, [items, { key: 'elements' }], { items: ['y', { spread: 'ys' }], presence: { absent: 'noY' }, slot: 'ys' });
		expect(writeFrame(code, arm)).toBe('(noX ? (noY ? holder({}) : holder.pub({ elements: [y, ...ys] })) : holder.pub({ elements: [x, ...xs, ...(noY ? [] : [y, ...ys])] }))');
	});

	it('is a flattened group too, which fills its keys in the holder or leaves them all out', () => {
		const arm = armOf();
		place(arm, 'body', { value: 'b' });
		const group: PortableSlotStep = { key: 'group', flatten: true, optional: true };
		put(arm, [group, { key: 'parameter' }], { value: 'p', slot: 'name', presence: { absent: 'p === undefined' } });
		put(arm, [group, { key: 'type' }], { value: 't', slot: 'type', needs: [['name']], presence: { absent: 't === undefined' } });
		expect(writeFrame(code, arm)).toBe('(p === undefined ? arm({ body: b }) : arm({ body: b, parameter: p, type: (t === undefined ? undefined : t) }))');
	});

	it('takes a deeper mount over the same key, which is left out with it', () => {
		const arm = armOf('holder');
		const outer = { call: 'keyed', key: 'exception', seats: 'forwarded' } as const;
		put(arm, [{ key: 'exception', builder: 'holder.pub', optional: true, mounted: outer }, { key: 'content', builder: 'holder.pub.as', mounted: { call: 'child', key: 'content', outer: { ...outer, seats: 'config' } } }, { key: 'value' }], {
			value: 'v',
			presence: { absent: 'v === undefined' }
		});
		expect(writeFrame(code, arm)).toBe('(v === undefined ? holder({}) : holder.pub.as({ exception: { value: v } }))');
	});
});

it('says whether an absent slot leaves anything out on its way', () => {
	expect(leavesOut([{ key: 'a' }, { key: 'b', optional: true }])).toBe(true);
	expect(leavesOut([{ key: 'a', empty: 'none' }])).toBe(true);
	expect(leavesOut([{ key: 'a' }])).toBe(false);
});
